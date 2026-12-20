import "server-only";

import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { emitAdminAlert } from "@/lib/notifications/service";
import { logSystemError } from "@/lib/ops/error-logger";
import {
  getGuestTokenForOrderFromCookie,
  verifyGuestTrackingTokenHash,
  verifyPhoneMatchConstantTime,
} from "@/lib/checkout/guest-security";
import { getAdminSession } from "@/lib/auth/admin";
import { getCustomerSession } from "@/lib/auth/customer";
import {
  DEFAULT_BILLING_SETTINGS,
  getIndianFinancialYearIST,
  type BillingSequenceRecord,
  type BillingSettingsRecord,
  type InvoiceBuyerSnapshot,
  type InvoiceLineItemSnapshot,
  type InvoicePartySnapshot,
  type InvoiceRecord,
} from "./types";
import { computeCreditNoteTotals, computeOrderInvoiceTotals } from "./gst";

interface RawBillingSettingsRow {
  tax_regime?: string | null;
  gst_registration_confirmed?: boolean | null;
  legal_name?: string | null;
  trade_name?: string | null;
  gstin?: string | null;
  registered_address?: string | null;
  state_name?: string | null;
  state_code?: string | null;
  prices_include_gst?: boolean | null;
  default_gst_rate?: number | string | null;
  invoice_prefix?: string | null;
  credit_note_prefix?: string | null;
  auto_generate_on_delivery?: boolean | null;
  delivery_sac_code?: string | null;
  delivery_gst_mode?: string | null;
  delivery_gst_rate?: number | string | null;
  invoice_footer_notes?: string | null;
  bank_details_text?: string | null;
  authorized_signatory_name?: string | null;
  default_return_window_days?: number | null;
  warranty_start_policy?: string | null;
  updated_at?: string | null;
}

interface RawInvoiceRow {
  id: string;
  invoice_number: string | null;
  doc_type: InvoiceRecord["docType"];
  financial_year: string;
  sequence_number: number | null;
  order_id: string | null;
  order_number_snapshot: string | null;
  in_store_sale_id: string | null;
  parent_invoice_id: string | null;
  user_id: string | null;
  status: "issued" | "failed";
  failure_reason: string | null;
  tax_regime_snapshot: InvoiceRecord["taxRegimeSnapshot"];
  prices_include_gst_snapshot: boolean;
  seller_snapshot: InvoicePartySnapshot | null;
  buyer_snapshot: InvoiceBuyerSnapshot | null;
  place_of_supply_state: string | null;
  place_of_supply_code: string | null;
  is_interstate: boolean;
  taxable_subtotal: number | string;
  discount_total: number | string;
  cgst_total: number | string;
  sgst_total: number | string;
  igst_total: number | string;
  tax_total: number | string;
  delivery_sac_code: string | null;
  delivery_gst_rate: number | string;
  delivery_taxable: number | string;
  delivery_cgst: number | string;
  delivery_sgst: number | string;
  delivery_igst: number | string;
  delivery_total: number | string;
  round_off: number | string;
  grand_total: number | string;
  line_items_snapshot: InvoiceLineItemSnapshot[] | null;
  credit_note_reason: string | null;
  notes: string | null;
  issued_at: string | null;
  issued_by: string | null;
  created_at: string;
}

function mapBillingSettings(row: RawBillingSettingsRow | null): BillingSettingsRecord {
  if (!row) return { ...DEFAULT_BILLING_SETTINGS };
  return {
    taxRegime:
      row.tax_regime === "gst_regular" || row.tax_regime === "gst_composition"
        ? row.tax_regime
        : "unregistered_retail",
    gstRegistrationConfirmed: Boolean(row.gst_registration_confirmed),
    legalName: row.legal_name?.trim() || DEFAULT_BILLING_SETTINGS.legalName,
    tradeName: row.trade_name?.trim() || DEFAULT_BILLING_SETTINGS.tradeName,
    gstin: row.gstin?.trim() || null,
    registeredAddress: row.registered_address?.trim() || null,
    stateName: row.state_name?.trim() || "Maharashtra",
    stateCode: row.state_code?.trim() || "27",
    pricesIncludeGst: row.prices_include_gst ?? true,
    defaultGstRate: Number(row.default_gst_rate ?? 0),
    invoicePrefix: row.invoice_prefix?.trim() || "GNL",
    creditNotePrefix: row.credit_note_prefix?.trim() || "CN",
    autoGenerateOnDelivery: Boolean(row.auto_generate_on_delivery),
    deliverySacCode: row.delivery_sac_code?.trim() || "996812",
    deliveryGstMode:
      row.delivery_gst_mode === "fixed_rate" ||
      row.delivery_gst_mode === "highest_item_rate"
        ? row.delivery_gst_mode
        : "exempt",
    deliveryGstRate: Number(row.delivery_gst_rate ?? 0),
    invoiceFooterNotes: row.invoice_footer_notes ?? null,
    bankDetailsText: row.bank_details_text ?? null,
    authorizedSignatoryName: row.authorized_signatory_name ?? null,
    defaultReturnWindowDays:
      row.default_return_window_days !== null &&
      row.default_return_window_days !== undefined
        ? Number(row.default_return_window_days)
        : 7,
    warrantyStartPolicy:
      row.warranty_start_policy === "delivery_date" ||
      row.warranty_start_policy === "invoice_date" ||
      row.warranty_start_policy === "order_date"
        ? row.warranty_start_policy
        : "invoice_then_delivery",
    updatedAt: row.updated_at ?? undefined,
  };
}

function mapInvoiceRow(
  row: RawInvoiceRow,
  parentNumberById?: Map<string, string>
): InvoiceRecord {
  return {
    id: row.id,
    invoiceNumber: row.invoice_number,
    docType: row.doc_type,
    financialYear: row.financial_year,
    sequenceNumber: row.sequence_number,
    orderId: row.order_id,
    orderNumberSnapshot: row.order_number_snapshot,
    inStoreSaleId: row.in_store_sale_id,
    parentInvoiceId: row.parent_invoice_id,
    parentInvoiceNumber: row.parent_invoice_id
      ? (parentNumberById?.get(row.parent_invoice_id) ?? null)
      : null,
    userId: row.user_id,
    status: row.status,
    failureReason: row.failure_reason,
    taxRegimeSnapshot: row.tax_regime_snapshot,
    pricesIncludeGstSnapshot: Boolean(row.prices_include_gst_snapshot),
    sellerSnapshot: row.seller_snapshot ?? { name: "Gonal" },
    buyerSnapshot: row.buyer_snapshot ?? {
      name: "Customer",
      phone: "",
      billingAddress: {},
      shippingAddress: {},
      fulfillmentType: "delivery",
      paymentMethod: "cod",
      paymentStatus: "unpaid",
    },
    placeOfSupplyState: row.place_of_supply_state,
    placeOfSupplyCode: row.place_of_supply_code,
    isInterstate: Boolean(row.is_interstate),
    taxableSubtotal: Number(row.taxable_subtotal ?? 0),
    discountTotal: Number(row.discount_total ?? 0),
    cgstTotal: Number(row.cgst_total ?? 0),
    sgstTotal: Number(row.sgst_total ?? 0),
    igstTotal: Number(row.igst_total ?? 0),
    taxTotal: Number(row.tax_total ?? 0),
    deliverySacCode: row.delivery_sac_code,
    deliveryGstRate: Number(row.delivery_gst_rate ?? 0),
    deliveryTaxable: Number(row.delivery_taxable ?? 0),
    deliveryCgst: Number(row.delivery_cgst ?? 0),
    deliverySgst: Number(row.delivery_sgst ?? 0),
    deliveryIgst: Number(row.delivery_igst ?? 0),
    deliveryTotal: Number(row.delivery_total ?? 0),
    roundOff: Number(row.round_off ?? 0),
    grandTotal: Number(row.grand_total ?? 0),
    lineItems: Array.isArray(row.line_items_snapshot)
      ? row.line_items_snapshot
      : [],
    creditNoteReason: row.credit_note_reason,
    notes: row.notes,
    issuedAt: row.issued_at,
    issuedBy: row.issued_by,
    createdAt: row.created_at,
  };
}

export async function getBillingSettings(): Promise<BillingSettingsRecord> {
  if (!isSupabaseConfigured()) return { ...DEFAULT_BILLING_SETTINGS };
  try {
    const service = createSupabaseServiceClient();
    const { data, error } = await service
      .from("billing_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      // Gracefully return defaults if migration hasn't been applied yet
      return { ...DEFAULT_BILLING_SETTINGS };
    }
    return mapBillingSettings(data as RawBillingSettingsRow | null);
  } catch {
    return { ...DEFAULT_BILLING_SETTINGS };
  }
}

export async function getCurrentFySequences(): Promise<BillingSequenceRecord[]> {
  const fy = getIndianFinancialYearIST();
  const defaults: BillingSequenceRecord[] = [
    { docType: "invoice", financialYear: fy, lastNumber: 0, nextNumber: 1 },
    { docType: "credit_note", financialYear: fy, lastNumber: 0, nextNumber: 1 },
  ];
  if (!isSupabaseConfigured()) return defaults;
  try {
    const service = createSupabaseServiceClient();
    const { data, error } = await service
      .from("billing_sequences")
      .select("doc_type, financial_year, last_number")
      .eq("financial_year", fy);

    if (error || !data) return defaults;

    return defaults.map((def) => {
      const match = data.find((r) => r.doc_type === def.docType);
      const last = Number(match?.last_number ?? 0);
      return {
        docType: def.docType,
        financialYear: fy,
        lastNumber: last,
        nextNumber: last + 1,
      };
    });
  } catch {
    return defaults;
  }
}

export async function getInvoicesForOrder(
  orderId: string
): Promise<InvoiceRecord[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const service = createSupabaseServiceClient();
    const { data, error } = await service
      .from("invoices")
      .select("*")
      .eq("order_id", orderId)
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    const rows = data as RawInvoiceRow[];
    const parentNumberById = new Map<string, string>();
    for (const r of rows) {
      if (r.invoice_number) parentNumberById.set(r.id, r.invoice_number);
    }
    return rows.map((r) => mapInvoiceRow(r, parentNumberById));
  } catch {
    return [];
  }
}

export async function getIssuedInvoicesMapForOrders(
  orderIds: string[]
): Promise<Map<string, { id: string; invoiceNumber: string; docType: InvoiceRecord["docType"] }>> {
  const out = new Map<
    string,
    { id: string; invoiceNumber: string; docType: InvoiceRecord["docType"] }
  >();
  if (!isSupabaseConfigured() || orderIds.length === 0) return out;
  try {
    const service = createSupabaseServiceClient();
    const { data, error } = await service
      .from("invoices")
      .select("id, order_id, invoice_number, doc_type")
      .in("order_id", orderIds)
      .eq("status", "issued")
      .neq("doc_type", "credit_note");

    if (error || !data) return out;
    for (const row of data) {
      if (row.order_id && row.invoice_number) {
        out.set(row.order_id, {
          id: row.id,
          invoiceNumber: row.invoice_number,
          docType: row.doc_type as InvoiceRecord["docType"],
        });
      }
    }
    return out;
  } catch {
    return out;
  }
}

export async function listAdminInvoices(params?: {
  status?: "all" | "issued" | "failed";
  docType?: string;
  query?: string;
  limit?: number;
}): Promise<{
  invoices: InvoiceRecord[];
  counts: { issued: number; creditNotes: number; failed: number };
}> {
  if (!isSupabaseConfigured()) {
    return { invoices: [], counts: { issued: 0, creditNotes: 0, failed: 0 } };
  }
  try {
    const service = createSupabaseServiceClient();
    let q = service
      .from("invoices")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(params?.limit ?? 100);

    if (params?.status === "issued" || params?.status === "failed") {
      q = q.eq("status", params.status);
    }
    if (params?.docType && params.docType !== "all") {
      q = q.eq("doc_type", params.docType);
    }

    const [{ data, error }, { data: allMeta }] = await Promise.all([
      q,
      service.from("invoices").select("status, doc_type"),
    ]);

    if (error) {
      return { invoices: [], counts: { issued: 0, creditNotes: 0, failed: 0 } };
    }

    const counts = { issued: 0, creditNotes: 0, failed: 0 };
    for (const row of allMeta ?? []) {
      if (row.status === "failed") counts.failed += 1;
      else if (row.doc_type === "credit_note") counts.creditNotes += 1;
      else counts.issued += 1;
    }

    const rows = (data ?? []) as RawInvoiceRow[];
    const parentNumberById = new Map<string, string>();
    for (const r of rows) {
      if (r.invoice_number) parentNumberById.set(r.id, r.invoice_number);
    }

    let mapped = rows.map((r) => mapInvoiceRow(r, parentNumberById));

    const search = params?.query?.trim().toLowerCase();
    if (search) {
      mapped = mapped.filter(
        (inv) =>
          (inv.invoiceNumber ?? "").toLowerCase().includes(search) ||
          (inv.orderNumberSnapshot ?? "").toLowerCase().includes(search) ||
          (inv.buyerSnapshot.name ?? "").toLowerCase().includes(search) ||
          (inv.buyerSnapshot.phone ?? "").toLowerCase().includes(search)
      );
    }

    return { invoices: mapped, counts };
  } catch {
    return { invoices: [], counts: { issued: 0, creditNotes: 0, failed: 0 } };
  }
}

/**
 * Generates (or returns idempotently) an immutable sequential invoice for an online order.
 * If validation/config fails, logs a `failed` attempt row (consuming 0 sequence numbers)
 * and emits an in-app `admin.invoice_failed` alert so the owner can retry cleanly.
 */
export async function generateOrderInvoice(params: {
  orderId: string;
  actorId: string | null;
  notes?: string | null;
}): Promise<
  | {
      ok: true;
      invoiceId: string;
      invoiceNumber: string;
      docType: string;
      alreadyExisted: boolean;
    }
  | { ok: false; error: string }
> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const service = createSupabaseServiceClient();
  const fy = getIndianFinancialYearIST();
  const settings = await getBillingSettings();

  const recordFailure = async (reason: string, orderNumber?: string) => {
    try {
      await service.rpc("record_invoice_failure_atomic", {
        p_order_id: params.orderId,
        p_financial_year: fy,
        p_tax_regime: settings.taxRegime,
        p_failure_reason: reason,
        p_actor_id: params.actorId,
      });
      await logSystemError({
        severity: "error",
        source: "billing",
        route: "billing.generateInvoiceForOrder",
        message: reason,
        context: { orderId: params.orderId, orderNumber: orderNumber ?? null },
      });
      await emitAdminAlert({
        alertType: "admin.invoice_failed",
        idempotencyKey: `adm:inv_fail:${params.orderId}:${Date.now()}`,
        severity: "warning",
        title: `Invoice Generation Failed${orderNumber ? `: ${orderNumber}` : ""}`,
        message: reason,
        entityType: "order",
        entityId: params.orderId,
        actionHref: `/admin/orders/${params.orderId}`,
      });
    } catch {
      // Never throw from failure logger
    }
  };

  const [{ data: order, error: orderErr }, { data: storeRow }] = await Promise.all([
    service
      .from("orders")
      .select(
        `id, order_number, user_id, customer_name, customer_phone, customer_email,
         customer_gstin, shipping_address_snapshot, billing_address_snapshot,
         subtotal, discount_amount, delivery_fee, total_amount,
         payment_method, payment_status, order_status, fulfillment_type,
         order_items(id, product_id, product_title_snapshot, sku_snapshot,
           hsn_code_snapshot, gst_rate_snapshot, unit_price, quantity, line_total)`
      )
      .eq("id", params.orderId)
      .maybeSingle(),
    service
      .from("store_settings")
      .select("store_name, contact_phone, contact_email, showroom_address")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  if (orderErr || !order) {
    return { ok: false, error: "Order not found." };
  }

  if (order.order_status === "cancelled") {
    return {
      ok: false,
      error: "Cannot generate a new invoice for a cancelled order.",
    };
  }

  const rawItems = (order.order_items ?? []) as {
    id: string;
    product_id: string | null;
    product_title_snapshot: string;
    sku_snapshot: string;
    hsn_code_snapshot?: string | null;
    gst_rate_snapshot?: number | string | null;
    unit_price: number | string;
    quantity: number;
    line_total: number | string;
  }[];

  // Fetch live product HSN / GST rate fallback for items that don't have a snapshot yet
  const productIds = rawItems
    .map((i) => i.product_id)
    .filter((id): id is string => Boolean(id));

  const productTaxMap = new Map<
    string,
    { hsn_code: string | null; gst_rate: number | null }
  >();
  if (productIds.length > 0) {
    const { data: prodRows } = await service
      .from("products")
      .select("id, hsn_code, gst_rate")
      .in("id", productIds);

    for (const p of prodRows ?? []) {
      productTaxMap.set(p.id, {
        hsn_code: p.hsn_code ?? null,
        gst_rate:
          p.gst_rate !== null && p.gst_rate !== undefined
            ? Number(p.gst_rate)
            : null,
      });
    }
  }

  const shippingAddr = (order.shipping_address_snapshot ?? {}) as Record<
    string,
    string | null | undefined
  >;
  const billingAddr = (order.billing_address_snapshot ??
    shippingAddr) as Record<string, string | null | undefined>;

  let computed;
  try {
    computed = computeOrderInvoiceTotals({
      settings,
      items: rawItems.map((item) => {
        const liveTax = item.product_id ? productTaxMap.get(item.product_id) : undefined;
        return {
          orderItemId: item.id,
          productId: item.product_id,
          title: item.product_title_snapshot,
          sku: item.sku_snapshot,
          hsnCode: item.hsn_code_snapshot ?? liveTax?.hsn_code ?? null,
          gstRate:
            item.gst_rate_snapshot !== null && item.gst_rate_snapshot !== undefined
              ? Number(item.gst_rate_snapshot)
              : liveTax?.gst_rate ?? null,
          quantity: item.quantity,
          unitPrice: Number(item.unit_price),
          lineTotal: Number(item.line_total),
        };
      }),
      discountAmount: Number(order.discount_amount ?? 0),
      deliveryFee: Number(order.delivery_fee ?? 0),
      orderTotalAmount: Number(order.total_amount ?? 0),
      fulfillmentType:
        order.fulfillment_type === "store_pickup" ? "store_pickup" : "delivery",
      buyerState: shippingAddr.state ?? billingAddr.state ?? null,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to compute invoice totals.";
    await recordFailure(msg, order.order_number);
    return { ok: false, error: msg };
  }

  const sellerSnapshot: InvoicePartySnapshot = {
    name: settings.legalName || storeRow?.store_name || "Gonal",
    tradeName: settings.tradeName || storeRow?.store_name || "Gonal",
    gstin: settings.taxRegime === "unregistered_retail" ? null : settings.gstin,
    address: settings.registeredAddress || storeRow?.showroom_address || null,
    state: settings.stateName,
    stateCode: settings.stateCode,
    phone: storeRow?.contact_phone ?? null,
    email: storeRow?.contact_email ?? null,
  };

  const buyerSnapshot: InvoiceBuyerSnapshot = {
    name: order.customer_name,
    phone: order.customer_phone,
    email: order.customer_email ?? null,
    gstin: order.customer_gstin ?? null,
    billingAddress: {
      line1: billingAddr.line1 ?? null,
      line2: billingAddr.line2 ?? null,
      landmark: billingAddr.landmark ?? null,
      city: billingAddr.city ?? null,
      state: billingAddr.state ?? null,
      pincode: billingAddr.pincode ?? null,
    },
    shippingAddress: {
      recipientName: shippingAddr.recipientName ?? order.customer_name,
      phone: shippingAddr.phone ?? order.customer_phone,
      line1: shippingAddr.line1 ?? null,
      line2: shippingAddr.line2 ?? null,
      landmark: shippingAddr.landmark ?? null,
      city: shippingAddr.city ?? null,
      state: shippingAddr.state ?? null,
      pincode: shippingAddr.pincode ?? null,
    },
    fulfillmentType:
      order.fulfillment_type === "store_pickup" ? "store_pickup" : "delivery",
    paymentMethod: order.payment_method,
    paymentStatus: order.payment_status,
  };

  const combinedNotes = [params.notes?.trim(), settings.invoiceFooterNotes?.trim()]
    .filter(Boolean)
    .join(" | ");

  const { data: rpcRes, error: rpcErr } = await service.rpc("issue_invoice_atomic", {
    p_order_id: order.id,
    p_doc_type: computed.docType,
    p_financial_year: fy,
    p_prefix: settings.invoicePrefix,
    p_tax_regime: settings.taxRegime,
    p_prices_include_gst: settings.pricesIncludeGst,
    p_seller_snapshot: sellerSnapshot,
    p_buyer_snapshot: buyerSnapshot,
    p_place_of_supply_state: computed.placeOfSupplyState,
    p_place_of_supply_code: computed.placeOfSupplyCode,
    p_is_interstate: computed.isInterstate,
    p_taxable_subtotal: computed.taxableSubtotal,
    p_discount_total: computed.discountTotal,
    p_cgst_total: computed.cgstTotal,
    p_sgst_total: computed.sgstTotal,
    p_igst_total: computed.igstTotal,
    p_tax_total: computed.taxTotal,
    p_delivery_sac_code: computed.deliverySacCode,
    p_delivery_gst_rate: computed.deliveryGstRate,
    p_delivery_taxable: computed.deliveryTaxable,
    p_delivery_cgst: computed.deliveryCgst,
    p_delivery_sgst: computed.deliverySgst,
    p_delivery_igst: computed.deliveryIgst,
    p_delivery_total: computed.deliveryTotal,
    p_round_off: computed.roundOff,
    p_grand_total: computed.grandTotal,
    p_line_items_snapshot: computed.lineItems,
    p_notes: combinedNotes || null,
    p_actor_id: params.actorId,
  });

  if (rpcErr) {
    const cleanErr = rpcErr.message.replace(/^[A-Z_]+:\s*/i, "");
    await recordFailure(cleanErr, order.order_number);
    return { ok: false, error: cleanErr };
  }

  const out = rpcRes as {
    invoice_id: string;
    invoice_number: string;
    doc_type: string;
    already_existed: boolean;
  };

  // Backfill invoice number onto any already-issued warranty cards for this order
  try {
    await service
      .from("warranty_records")
      .update({ invoice_number_snapshot: out.invoice_number })
      .eq("order_id", order.id)
      .is("invoice_number_snapshot", null);
  } catch {
    // Non-fatal if warranty table isn't populated yet
  }

  return {
    ok: true,
    invoiceId: out.invoice_id,
    invoiceNumber: out.invoice_number,
    docType: out.doc_type,
    alreadyExisted: Boolean(out.already_existed),
  };
}

/**
 * Issues an immutable sequential Credit Note against an issued Invoice (Owner/Manager only).
 */
export async function issueCreditNoteForInvoice(params: {
  parentInvoiceId: string;
  creditAmount: number;
  reason: string;
  idempotencyKey?: string;
  actorId: string;
}): Promise<
  | { ok: true; invoiceId: string; invoiceNumber: string; alreadyExisted: boolean }
  | { ok: false; error: string }
> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const service = createSupabaseServiceClient();
  const [settings, { data: parentRow, error: parentErr }] = await Promise.all([
    getBillingSettings(),
    service
      .from("invoices")
      .select("*")
      .eq("id", params.parentInvoiceId)
      .maybeSingle(),
  ]);

  if (parentErr || !parentRow) {
    return { ok: false, error: "Parent invoice not found." };
  }

  const parent = mapInvoiceRow(parentRow as RawInvoiceRow);
  if (parent.status !== "issued" || parent.docType === "credit_note") {
    return {
      ok: false,
      error: "Credit Notes can only be issued against an issued invoice.",
    };
  }

  let computed;
  try {
    computed = computeCreditNoteTotals(parent, params.creditAmount, params.reason);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Invalid credit note amount.",
    };
  }

  const fy = getIndianFinancialYearIST();
  const { data: rpcRes, error: rpcErr } = await service.rpc(
    "issue_credit_note_atomic",
    {
      p_parent_invoice_id: parent.id,
      p_financial_year: fy,
      p_prefix: settings.creditNotePrefix,
      p_taxable_subtotal: computed.taxableSubtotal,
      p_cgst_total: computed.cgstTotal,
      p_sgst_total: computed.sgstTotal,
      p_igst_total: computed.igstTotal,
      p_tax_total: computed.taxTotal,
      p_delivery_taxable: computed.deliveryTaxable,
      p_delivery_cgst: computed.deliveryCgst,
      p_delivery_sgst: computed.deliverySgst,
      p_delivery_igst: computed.deliveryIgst,
      p_delivery_total: computed.deliveryTotal,
      p_round_off: computed.roundOff,
      p_grand_total: computed.grandTotal,
      p_line_items_snapshot: computed.lineItems,
      p_reason: params.reason.trim(),
      p_idempotency_key: params.idempotencyKey ?? null,
      p_actor_id: params.actorId,
    }
  );

  if (rpcErr) {
    return {
      ok: false,
      error: rpcErr.message.replace(/^[A-Z_]+:\s*/i, ""),
    };
  }

  const out = rpcRes as {
    invoice_id: string;
    invoice_number: string;
    already_existed: boolean;
  };

  return {
    ok: true,
    invoiceId: out.invoice_id,
    invoiceNumber: out.invoice_number,
    alreadyExisted: Boolean(out.already_existed),
  };
}

/**
 * Optional hook triggered in `after()` when an order reaches `delivered` or `picked_up`.
 * Strictly NO-OP unless `billing_settings.auto_generate_on_delivery === true`.
 */
export async function maybeAutoGenerateInvoiceOnDelivery(
  orderId: string,
  actorId: string | null
): Promise<void> {
  try {
    const settings = await getBillingSettings();
    if (!settings.autoGenerateOnDelivery) return;
    await generateOrderInvoice({ orderId, actorId });
  } catch (err) {
    console.error("[billing] auto-generate on delivery failed:", err);
  }
}

async function fetchInvoiceWithParentById(
  invoiceId: string
): Promise<{ invoice: InvoiceRecord; orderGuestTokenHash: string | null; orderPhone: string | null } | null> {
  if (!isSupabaseConfigured()) return null;
  const service = createSupabaseServiceClient();
  const { data: row, error } = await service
    .from("invoices")
    .select("*")
    .eq("id", invoiceId)
    .maybeSingle();

  if (error || !row) return null;

  const typed = row as RawInvoiceRow;
  const parentMap = new Map<string, string>();
  if (typed.parent_invoice_id) {
    const { data: parent } = await service
      .from("invoices")
      .select("id, invoice_number")
      .eq("id", typed.parent_invoice_id)
      .maybeSingle();
    if (parent?.invoice_number) {
      parentMap.set(parent.id, parent.invoice_number);
    }
  }

  let orderGuestTokenHash: string | null = null;
  let orderPhone: string | null = null;
  if (typed.order_id) {
    const { data: ord } = await service
      .from("orders")
      .select("guest_access_token_hash, customer_phone")
      .eq("id", typed.order_id)
      .maybeSingle();
    orderGuestTokenHash = ord?.guest_access_token_hash ?? null;
    orderPhone = ord?.customer_phone ?? null;
  }

  return {
    invoice: mapInvoiceRow(typed, parentMap),
    orderGuestTokenHash,
    orderPhone,
  };
}

/**
 * Resolves an issued invoice ONLY if the current HTTP request belongs to:
 *   1. An authenticated Admin (`owner` | `manager` | `staff`), OR
 *   2. The owning authenticated Customer (`invoice.userId === customer.userId`), OR
 *   3. A Guest holding a valid HttpOnly `gonal_guest_order_access` cookie matching
 *      the order's SHA-256 `guest_access_token_hash`.
 */
export async function getAuthorizedInvoiceForCurrentRequest(
  invoiceId: string
): Promise<InvoiceRecord | null> {
  const loaded = await fetchInvoiceWithParentById(invoiceId);
  if (!loaded || loaded.invoice.status !== "issued") return null;

  // 1. Admin check
  const admin = await getAdminSession();
  if (admin) {
    return loaded.invoice;
  }

  // 2. Registered Customer ownership check
  const customer = await getCustomerSession();
  if (customer && loaded.invoice.userId && loaded.invoice.userId === customer.userId) {
    return loaded.invoice;
  }

  // 3. Verified Guest HttpOnly cookie check
  if (loaded.invoice.orderNumberSnapshot && loaded.orderGuestTokenHash) {
    const cookieToken = await getGuestTokenForOrderFromCookie(
      loaded.invoice.orderNumberSnapshot
    );
    if (verifyGuestTrackingTokenHash(cookieToken, loaded.orderGuestTokenHash)) {
      return loaded.invoice;
    }
  }

  return null;
}

/**
 * Resolves an issued invoice for a Guest (or Customer) who verifies BOTH
 * Order Number AND 10-digit Mobile Number (constant-time match).
 */
export async function getVerifiedInvoiceByOrderAndPhone(params: {
  orderNumber: string;
  phone: string;
  invoiceId?: string;
}): Promise<InvoiceRecord | null> {
  if (!isSupabaseConfigured()) return null;
  const service = createSupabaseServiceClient();

  const { data: order } = await service
    .from("orders")
    .select("id, order_number, customer_phone")
    .ilike("order_number", params.orderNumber.trim())
    .maybeSingle();

  if (!order || !verifyPhoneMatchConstantTime(params.phone, order.customer_phone)) {
    return null;
  }

  let q = service
    .from("invoices")
    .select("*")
    .eq("order_id", order.id)
    .eq("status", "issued");

  if (params.invoiceId) {
    q = q.eq("id", params.invoiceId);
  } else {
    q = q.neq("doc_type", "credit_note");
  }

  const { data: rows } = await q.order("issued_at", { ascending: false }).limit(1);
  const row = (rows?.[0] as RawInvoiceRow | undefined) ?? null;
  if (!row) return null;

  const parentMap = new Map<string, string>();
  if (row.parent_invoice_id) {
    const { data: parent } = await service
      .from("invoices")
      .select("id, invoice_number")
      .eq("id", row.parent_invoice_id)
      .maybeSingle();
    if (parent?.invoice_number) parentMap.set(parent.id, parent.invoice_number);
  }

  return mapInvoiceRow(row, parentMap);
}

/**
 * Helper to read customer's own issued invoices under strict user RLS.
 */
export async function getCustomerOrderInvoices(
  orderId: string
): Promise<InvoiceRecord[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("invoices")
      .select("*")
      .eq("order_id", orderId)
      .eq("status", "issued")
      .order("issued_at", { ascending: false });

    if (error || !data) return [];
    const rows = data as RawInvoiceRow[];
    const parentMap = new Map<string, string>();
    for (const r of rows) {
      if (r.invoice_number) parentMap.set(r.id, r.invoice_number);
    }
    return rows.map((r) => mapInvoiceRow(r, parentMap));
  } catch {
    return [];
  }
}
