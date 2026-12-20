import "server-only";

import crypto from "node:crypto";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getBillingSettings } from "@/lib/billing/server";
import {
  dispatchCustomerOrderNotification,
  emitAdminAlert,
} from "@/lib/notifications/service";
import {
  addMonthsToIsoDate,
  evaluateReturnWindow,
  type InstallationMode,
  type ReturnReasonCode,
  type ReturnRequestRecord,
  type ReturnRequestType,
  type ServiceRequestRecord,
  type ServiceRequestType,
  type WarrantyClaimRecord,
  type WarrantyRecord,
  type WarrantyType,
} from "./types";

function todayIsoIST(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function generateRefCode(prefix: string): string {
  const datePart = todayIsoIST().replace(/-/g, "");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

function mapReturnRow(r: Record<string, unknown>): ReturnRequestRecord {
  return {
    id: String(r.id),
    returnNumber: String(r.return_number),
    orderId: String(r.order_id),
    orderNumberSnapshot: String(r.order_number_snapshot ?? ""),
    orderItemId: String(r.order_item_id),
    productId: (r.product_id as string | null) ?? null,
    productTitleSnapshot: String(r.product_title_snapshot ?? ""),
    skuSnapshot: String(r.sku_snapshot ?? ""),
    userId: (r.user_id as string | null) ?? null,
    customerName: String(r.customer_name ?? ""),
    customerPhone: String(r.customer_phone ?? ""),
    customerEmail: (r.customer_email as string | null) ?? null,
    requestType: (r.request_type as ReturnRequestType) ?? "return",
    quantity: Number(r.quantity ?? 1),
    reasonCode: (r.reason_code as ReturnReasonCode) ?? "other",
    description: String(r.description ?? ""),
    evidencePaths: Array.isArray(r.evidence_paths)
      ? (r.evidence_paths as string[])
      : [],
    status: r.status as ReturnRequestRecord["status"],
    customerVisibleNote: (r.customer_visible_note as string | null) ?? null,
    adminNotes: (r.admin_notes as string | null) ?? null,
    inspectionCondition:
      (r.inspection_condition as ReturnRequestRecord["inspectionCondition"]) ??
      null,
    stockAction:
      (r.stock_action as ReturnRequestRecord["stockAction"]) ?? "none",
    stockProcessedAt: (r.stock_processed_at as string | null) ?? null,
    refundStatus:
      (r.refund_status as ReturnRequestRecord["refundStatus"]) ??
      "not_applicable",
    refundAmount: Number(r.refund_amount ?? 0),
    refundMode: (r.refund_mode as ReturnRequestRecord["refundMode"]) ?? null,
    refundReference: (r.refund_reference as string | null) ?? null,
    refundCompletedAt: (r.refund_completed_at as string | null) ?? null,
    creditNoteId: (r.credit_note_id as string | null) ?? null,
    processedBy: (r.processed_by as string | null) ?? null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function mapWarrantyRow(r: Record<string, unknown>): WarrantyRecord {
  return {
    id: String(r.id),
    warrantyNumber: String(r.warranty_number),
    orderId: String(r.order_id),
    orderNumberSnapshot: String(r.order_number_snapshot ?? ""),
    orderItemId: String(r.order_item_id),
    productId: (r.product_id as string | null) ?? null,
    userId: (r.user_id as string | null) ?? null,
    customerName: String(r.customer_name ?? ""),
    customerPhone: String(r.customer_phone ?? ""),
    customerEmail: (r.customer_email as string | null) ?? null,
    productTitleSnapshot: String(r.product_title_snapshot ?? ""),
    skuSnapshot: String(r.sku_snapshot ?? ""),
    quantity: Number(r.quantity ?? 1),
    invoiceNumberSnapshot: (r.invoice_number_snapshot as string | null) ?? null,
    serialNumber: (r.serial_number as string | null) ?? null,
    warrantyType: (r.warranty_type as WarrantyType) ?? "manufacturer",
    warrantyProvider: (r.warranty_provider as string | null) ?? null,
    durationMonths: Number(r.duration_months ?? 0),
    startDate: String(r.start_date),
    endDate: (r.end_date as string | null) ?? null,
    startDateSource:
      (r.start_date_source as WarrantyRecord["startDateSource"]) ??
      "delivery_date",
    termsSnapshot: (r.terms_snapshot as string | null) ?? null,
    expiryReminderSentAt: (r.expiry_reminder_sent_at as string | null) ?? null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function mapWarrantyClaimRow(
  r: Record<string, unknown>,
  warrantyMap?: Map<string, { warrantyNumber: string; productTitle: string; orderNumber: string }>
): WarrantyClaimRecord {
  const wrId = String(r.warranty_record_id);
  const meta = warrantyMap?.get(wrId);
  return {
    id: String(r.id),
    claimNumber: String(r.claim_number),
    warrantyRecordId: wrId,
    warrantyNumber: meta?.warrantyNumber ?? null,
    productTitleSnapshot: meta?.productTitle ?? null,
    orderNumberSnapshot: meta?.orderNumber ?? null,
    orderId: String(r.order_id),
    userId: (r.user_id as string | null) ?? null,
    customerName: String(r.customer_name ?? ""),
    customerPhone: String(r.customer_phone ?? ""),
    issueDescription: String(r.issue_description ?? ""),
    evidencePaths: Array.isArray(r.evidence_paths)
      ? (r.evidence_paths as string[])
      : [],
    status: r.status as WarrantyClaimRecord["status"],
    brandServiceRef: (r.brand_service_ref as string | null) ?? null,
    adminNotes: (r.admin_notes as string | null) ?? null,
    resolutionNote: (r.resolution_note as string | null) ?? null,
    handledBy: (r.handled_by as string | null) ?? null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function mapServiceRow(r: Record<string, unknown>): ServiceRequestRecord {
  const addr = (r.service_address_snapshot ?? {}) as ServiceRequestRecord["serviceAddressSnapshot"];
  return {
    id: String(r.id),
    requestNumber: String(r.request_number),
    requestType: (r.request_type as ServiceRequestType) ?? "installation",
    orderId: String(r.order_id),
    orderNumberSnapshot: String(r.order_number_snapshot ?? ""),
    orderItemId: (r.order_item_id as string | null) ?? null,
    productId: (r.product_id as string | null) ?? null,
    productTitleSnapshot: String(r.product_title_snapshot ?? ""),
    userId: (r.user_id as string | null) ?? null,
    customerName: String(r.customer_name ?? ""),
    customerPhone: String(r.customer_phone ?? ""),
    customerEmail: (r.customer_email as string | null) ?? null,
    serviceAddressSnapshot: addr,
    preferredDate: (r.preferred_date as string | null) ?? null,
    preferredSlot: (r.preferred_slot as string | null) ?? null,
    issueDescription: (r.issue_description as string | null) ?? null,
    installationModeSnapshot: String(r.installation_mode_snapshot ?? "optional"),
    serviceFee: Number(r.service_fee ?? 0),
    feeStatus: (r.fee_status as ServiceRequestRecord["feeStatus"]) ?? "free",
    assignedTechnicianName: (r.assigned_technician_name as string | null) ?? null,
    assignedTechnicianPhone: (r.assigned_technician_phone as string | null) ?? null,
    status: r.status as ServiceRequestRecord["status"],
    serviceNotes: (r.service_notes as string | null) ?? null,
    completionNotes: (r.completion_notes as string | null) ?? null,
    completedAt: (r.completed_at as string | null) ?? null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

/**
 * Ensures warranty_records exist for every line item on a delivered / picked-up order.
 * Idempotent via `unique (order_item_id)` — safe to invoke repeatedly.
 */
export async function ensureOrderWarrantiesCreated(orderId: string): Promise<number> {
  if (!isSupabaseConfigured()) return 0;
  try {
    const service = createSupabaseServiceClient();
    const [settings, { data: order }, { data: delivery }, { data: invRow }] =
      await Promise.all([
        getBillingSettings(),
        service
          .from("orders")
          .select(
            `id, order_number, user_id, customer_name, customer_phone, customer_email,
             order_status, created_at,
             order_items(id, product_id, product_title_snapshot, sku_snapshot, quantity)`
          )
          .eq("id", orderId)
          .maybeSingle(),
        service
          .from("order_deliveries")
          .select("delivered_at, delivery_status")
          .eq("order_id", orderId)
          .maybeSingle(),
        service
          .from("invoices")
          .select("invoice_number, issued_at")
          .eq("order_id", orderId)
          .eq("status", "issued")
          .neq("doc_type", "credit_note")
          .order("issued_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

    if (!order || order.order_status === "cancelled") return 0;

    const items = (order.order_items ?? []) as {
      id: string;
      product_id: string | null;
      product_title_snapshot: string;
      sku_snapshot: string;
      quantity: number;
    }[];
    if (items.length === 0) return 0;

    const productIds = items
      .map((i) => i.product_id)
      .filter((id): id is string => Boolean(id));

    const prodMap = new Map<
      string,
      {
        warranty_duration_months: number | null;
        warranty_type: WarrantyType;
        warranty_provider: string | null;
        warranty_summary: string | null;
        brand_name_snapshot: string | null;
      }
    >();

    if (productIds.length > 0) {
      const { data: prods } = await service
        .from("products")
        .select(
          "id, warranty_duration_months, warranty_type, warranty_provider, warranty_summary, brand_name_snapshot"
        )
        .in("id", productIds);

      for (const p of prods ?? []) {
        prodMap.set(p.id, {
          warranty_duration_months:
            p.warranty_duration_months !== null &&
            p.warranty_duration_months !== undefined
              ? Number(p.warranty_duration_months)
              : null,
          warranty_type: (p.warranty_type as WarrantyType) ?? "manufacturer",
          warranty_provider: p.warranty_provider ?? null,
          warranty_summary: p.warranty_summary ?? null,
          brand_name_snapshot: p.brand_name_snapshot ?? null,
        });
      }
    }

    // Determine start date from configurable business policy
    const invoiceDateIso = invRow?.issued_at ? invRow.issued_at.slice(0, 10) : null;
    const deliveryDateIso = delivery?.delivered_at
      ? delivery.delivered_at.slice(0, 10)
      : todayIsoIST();
    const orderDateIso = order.created_at.slice(0, 10);

    let startDate = deliveryDateIso;
    let startDateSource: WarrantyRecord["startDateSource"] = "delivery_date";

    if (settings.warrantyStartPolicy === "invoice_then_delivery") {
      if (invoiceDateIso) {
        startDate = invoiceDateIso;
        startDateSource = "invoice_date";
      } else {
        startDate = deliveryDateIso;
        startDateSource = "delivery_date";
      }
    } else if (settings.warrantyStartPolicy === "invoice_date") {
      startDate = invoiceDateIso ?? deliveryDateIso;
      startDateSource = invoiceDateIso ? "invoice_date" : "delivery_date";
    } else if (settings.warrantyStartPolicy === "order_date") {
      startDate = orderDateIso;
      startDateSource = "order_date";
    }

    let createdCount = 0;
    for (const item of items) {
      const meta = item.product_id ? prodMap.get(item.product_id) : undefined;
      const wType: WarrantyType = meta?.warranty_type ?? "manufacturer";
      const months = Math.max(0, meta?.warranty_duration_months ?? 0);
      // Do not invent manufacturer duration if none is configured; still create a record
      // with end_date = null if warranty_summary exists so customer can view terms & log claims.
      const endDate =
        wType !== "none" && months > 0
          ? addMonthsToIsoDate(startDate, months)
          : null;

      const { error } = await service.from("warranty_records").upsert(
        {
          warranty_number: generateRefCode("WRN"),
          order_id: order.id,
          order_number_snapshot: order.order_number,
          order_item_id: item.id,
          product_id: item.product_id,
          user_id: order.user_id,
          customer_name: order.customer_name,
          customer_phone: order.customer_phone,
          customer_email: order.customer_email,
          product_title_snapshot: item.product_title_snapshot,
          sku_snapshot: item.sku_snapshot,
          quantity: item.quantity,
          invoice_number_snapshot: invRow?.invoice_number ?? null,
          warranty_type: wType,
          warranty_provider:
            meta?.warranty_provider ||
            (wType === "seller"
              ? "Gonal Showroom, Sakoli"
              : meta?.brand_name_snapshot || null),
          duration_months: months,
          start_date: startDate,
          end_date: endDate,
          start_date_source: startDateSource,
          terms_snapshot: meta?.warranty_summary ?? null,
        },
        { onConflict: "order_item_id", ignoreDuplicates: true }
      );

      if (!error) createdCount += 1;
    }

    return createdCount;
  } catch (err) {
    console.error("[after-sales] ensureOrderWarrantiesCreated error:", err);
    return 0;
  }
}

export async function createReturnRequestServer(params: {
  orderId: string;
  orderItemId: string;
  userId: string | null;
  requestType: ReturnRequestType;
  quantity: number;
  reasonCode: ReturnReasonCode;
  description: string;
  evidencePaths: string[];
}): Promise<
  | { ok: true; id: string; returnNumber: string }
  | { ok: false; error: string }
> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Service unavailable." };
  }

  const service = createSupabaseServiceClient();
  const [settings, { data: delivery }, { data: itemRow }] = await Promise.all([
    getBillingSettings(),
    service
      .from("order_deliveries")
      .select("delivered_at, delivery_status")
      .eq("order_id", params.orderId)
      .maybeSingle(),
    service
      .from("order_items")
      .select("id, product_id, product_title_snapshot, products(is_returnable, return_window_days)")
      .eq("id", params.orderItemId)
      .eq("order_id", params.orderId)
      .maybeSingle(),
  ]);

  if (!itemRow) {
    return { ok: false, error: "Selected order item not found." };
  }

  const prodRel = Array.isArray(itemRow.products)
    ? itemRow.products[0]
    : itemRow.products;

  // Under Indian consumer protection law, transit damage or wrong item delivered
  // may always be reviewed by the showroom even if a product is marked non-returnable;
  // for all other reasons, enforce the configured global/per-product return window.
  const isStatutoryException =
    params.reasonCode === "damaged_in_transit" ||
    params.reasonCode === "wrong_item_delivered";

  const check = evaluateReturnWindow({
    deliveredAtIso: delivery?.delivered_at ?? null,
    isReturnable: isStatutoryException ? true : Boolean(prodRel?.is_returnable ?? true),
    productWindowDays:
      prodRel?.return_window_days !== null &&
      prodRel?.return_window_days !== undefined
        ? Number(prodRel.return_window_days)
        : null,
    globalWindowDays: settings.defaultReturnWindowDays,
  });

  if (!check.eligible) {
    return {
      ok: false,
      error: check.reason ?? "This item is outside the eligible return window.",
    };
  }

  const { data, error } = await service.rpc("create_return_request_atomic", {
    p_order_id: params.orderId,
    p_order_item_id: params.orderItemId,
    p_user_id: params.userId,
    p_request_type: params.requestType,
    p_quantity: params.quantity,
    p_reason_code: params.reasonCode,
    p_description: params.description.trim(),
    p_evidence_paths: params.evidencePaths.slice(0, 4),
  });

  if (error) {
    return {
      ok: false,
      error: error.message.replace(/^[A-Z_]+:\s*/i, ""),
    };
  }

  const res = data as { id: string; return_number: string; order_number: string };

  await emitAdminAlert({
    alertType: "admin.return_requested",
    idempotencyKey: `adm:return:${res.id}`,
    severity: "warning",
    title: `New ${params.requestType === "replacement" ? "Replacement" : "Return"} Request: ${res.return_number}`,
    message: `Order ${res.order_number} · ${itemRow.product_title_snapshot} (Qty ${params.quantity})`,
    entityType: "return_request",
    entityId: res.id,
    actionHref: "/admin/operations?tab=returns",
  });

  return { ok: true, id: res.id, returnNumber: res.return_number };
}

export async function createWarrantyClaimServer(params: {
  warrantyRecordId: string;
  userId: string | null;
  issueDescription: string;
  evidencePaths: string[];
}): Promise<{ ok: true; id: string; claimNumber: string } | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Service unavailable." };
  }

  const cleanIssue = params.issueDescription.trim();
  if (cleanIssue.length < 10) {
    return {
      ok: false,
      error: "Please describe the appliance issue in at least 10 characters.",
    };
  }

  const service = createSupabaseServiceClient();
  const { data: wr, error: wrErr } = await service
    .from("warranty_records")
    .select("*")
    .eq("id", params.warrantyRecordId)
    .maybeSingle();

  if (wrErr || !wr) {
    return { ok: false, error: "Warranty record not found." };
  }

  if (wr.warranty_type === "none") {
    return { ok: false, error: "This item does not carry warranty coverage." };
  }

  const claimNumber = generateRefCode("CLM");
  const { data: inserted, error } = await service
    .from("warranty_claims")
    .insert({
      claim_number: claimNumber,
      warranty_record_id: wr.id,
      order_id: wr.order_id,
      user_id: params.userId ?? wr.user_id,
      customer_name: wr.customer_name,
      customer_phone: wr.customer_phone,
      issue_description: cleanIssue,
      evidence_paths: params.evidencePaths.slice(0, 4),
      status: "submitted",
    })
    .select("id")
    .single();

  if (error || !inserted) {
    return { ok: false, error: error?.message ?? "Could not submit warranty claim." };
  }

  await emitAdminAlert({
    alertType: "admin.warranty_claim",
    idempotencyKey: `adm:wclaim:${inserted.id}`,
    severity: "warning",
    title: `New Warranty Claim: ${claimNumber}`,
    message: `${wr.product_title_snapshot} · Order ${wr.order_number_snapshot}`,
    entityType: "warranty_claim",
    entityId: inserted.id,
    actionHref: "/admin/operations?tab=warranties",
  });

  return { ok: true, id: inserted.id, claimNumber };
}

export async function createServiceRequestServer(params: {
  orderId: string;
  orderItemId: string;
  userId: string | null;
  requestType: ServiceRequestType;
  preferredDate: string;
  preferredSlot: string;
  issueDescription?: string | null;
  contactPhone?: string | null;
  addressOverride?: {
    line1?: string;
    line2?: string;
    landmark?: string;
    city?: string;
    state?: string;
    pincode?: string;
  } | null;
}): Promise<{ ok: true; id: string; requestNumber: string } | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Service unavailable." };
  }

  const service = createSupabaseServiceClient();
  const [{ data: order }, { data: itemRow }] = await Promise.all([
    service
      .from("orders")
      .select(
        "id, order_number, user_id, customer_name, customer_phone, customer_email, order_status, shipping_address_snapshot"
      )
      .eq("id", params.orderId)
      .maybeSingle(),
    service
      .from("order_items")
      .select(
        "id, product_id, product_title_snapshot, products(installation_mode, installation_fee)"
      )
      .eq("id", params.orderItemId)
      .eq("order_id", params.orderId)
      .maybeSingle(),
  ]);

  if (!order || !itemRow) {
    return { ok: false, error: "Order or appliance item not found." };
  }

  if (order.order_status === "cancelled") {
    return {
      ok: false,
      error: "Cannot book installation or service for a cancelled order.",
    };
  }

  const prodRel = Array.isArray(itemRow.products)
    ? itemRow.products[0]
    : itemRow.products;
  const mode: InstallationMode =
    (prodRel?.installation_mode as InstallationMode) ?? "not_required";

  if (params.requestType === "installation" && mode === "not_required") {
    return {
      ok: false,
      error:
        "This appliance is marked as Plug & Play (installation not required). Choose 'Service Visit' if you need technician help.",
    };
  }

  const fee =
    prodRel?.installation_fee !== null && prodRel?.installation_fee !== undefined
      ? Math.max(0, Number(prodRel.installation_fee))
      : 0;

  const addrSnapshot =
    params.addressOverride?.line1
      ? params.addressOverride
      : ((order.shipping_address_snapshot ?? {}) as Record<string, unknown>);

  const requestNumber = generateRefCode("SRV");
  const { data: inserted, error } = await service
    .from("service_requests")
    .insert({
      request_number: requestNumber,
      request_type: params.requestType,
      order_id: order.id,
      order_number_snapshot: order.order_number,
      order_item_id: itemRow.id,
      product_id: itemRow.product_id,
      product_title_snapshot: itemRow.product_title_snapshot,
      user_id: params.userId ?? order.user_id,
      customer_name: order.customer_name,
      customer_phone: params.contactPhone?.trim() || order.customer_phone,
      customer_email: order.customer_email,
      service_address_snapshot: addrSnapshot,
      preferred_date: params.preferredDate || null,
      preferred_slot: params.preferredSlot || null,
      issue_description: params.issueDescription?.trim() || null,
      installation_mode_snapshot: mode,
      service_fee: fee,
      fee_status: fee > 0 ? "pending" : "free",
      status: "requested",
    })
    .select("id")
    .single();

  if (error || !inserted) {
    return {
      ok: false,
      error: error?.message ?? "Could not create installation/service request.",
    };
  }

  await emitAdminAlert({
    alertType: "admin.installation_requested",
    idempotencyKey: `adm:srv:${inserted.id}`,
    severity: "info",
    title: `New ${params.requestType === "installation" ? "Installation" : "Service"} Request: ${requestNumber}`,
    message: `${itemRow.product_title_snapshot} · Order ${order.order_number}${params.preferredDate ? ` · Preferred: ${params.preferredDate}` : ""}`,
    entityType: "service_request",
    entityId: inserted.id,
    actionHref: "/admin/operations?tab=installations",
  });

  return { ok: true, id: inserted.id, requestNumber };
}

/**
 * Triggers optional M10 warranty expiry reminders for warranties expiring within
 * the next 30 days (strictly idempotent via `expiry_reminder_sent_at` and respects
 * M10 Sandbox Mode ₹0 + customer opt-out preferences).
 */
export async function runWarrantyExpiryReminders(): Promise<{
  checked: number;
  sent: number;
}> {
  if (!isSupabaseConfigured()) return { checked: 0, sent: 0 };
  const service = createSupabaseServiceClient();
  const today = todayIsoIST();
  const in30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const { data: expiring } = await service
    .from("warranty_records")
    .select("id, order_id, warranty_number, product_title_snapshot, end_date")
    .is("expiry_reminder_sent_at", null)
    .not("end_date", "is", null)
    .gte("end_date", today)
    .lte("end_date", in30Days)
    .limit(50);

  const rows = expiring ?? [];
  let sent = 0;

  for (const wr of rows) {
    await dispatchCustomerOrderNotification({
      orderId: wr.order_id,
      eventKey: "customer.warranty_expiring",
      statusNote: `Warranty ${wr.warranty_number} for ${wr.product_title_snapshot} expires on ${wr.end_date}.`,
    });

    await service
      .from("warranty_records")
      .update({ expiry_reminder_sent_at: new Date().toISOString() })
      .eq("id", wr.id);
    sent += 1;
  }

  return { checked: rows.length, sent };
}

export async function getAfterSalesForOrder(orderId: string): Promise<{
  returns: ReturnRequestRecord[];
  warranties: WarrantyRecord[];
  warrantyClaims: WarrantyClaimRecord[];
  serviceRequests: ServiceRequestRecord[];
  itemPolicies: Record<
    string,
    {
      isReturnable: boolean;
      returnWindowDays: number | null;
      installationMode: InstallationMode;
      installationFee: number | null;
      warrantyDurationMonths: number | null;
      warrantyType: WarrantyType;
    }
  >;
  globalReturnWindowDays: number;
}> {
  if (!isSupabaseConfigured()) {
    return {
      returns: [],
      warranties: [],
      warrantyClaims: [],
      serviceRequests: [],
      itemPolicies: {},
      globalReturnWindowDays: 7,
    };
  }

  try {
    const service = createSupabaseServiceClient();
    const [
      settings,
      { data: retRows },
      { data: wrRows },
      { data: claimRows },
      { data: srvRows },
      { data: itemRows },
    ] = await Promise.all([
      getBillingSettings(),
      service
        .from("return_requests")
        .select("*")
        .eq("order_id", orderId)
        .order("created_at", { ascending: false }),
      service
        .from("warranty_records")
        .select("*")
        .eq("order_id", orderId)
        .order("created_at", { ascending: false }),
      service
        .from("warranty_claims")
        .select("*")
        .eq("order_id", orderId)
        .order("created_at", { ascending: false }),
      service
        .from("service_requests")
        .select("*")
        .eq("order_id", orderId)
        .order("created_at", { ascending: false }),
      service
        .from("order_items")
        .select(
          "id, products(is_returnable, return_window_days, installation_mode, installation_fee, warranty_duration_months, warranty_type)"
        )
        .eq("order_id", orderId),
    ]);

    const warranties = (wrRows ?? []).map((r) =>
      mapWarrantyRow(r as Record<string, unknown>)
    );
    const wrMap = new Map(
      warranties.map((w) => [
        w.id,
        {
          warrantyNumber: w.warrantyNumber,
          productTitle: w.productTitleSnapshot,
          orderNumber: w.orderNumberSnapshot,
        },
      ])
    );

    const itemPolicies: Record<
      string,
      {
        isReturnable: boolean;
        returnWindowDays: number | null;
        installationMode: InstallationMode;
        installationFee: number | null;
        warrantyDurationMonths: number | null;
        warrantyType: WarrantyType;
      }
    > = {};

    for (const row of itemRows ?? []) {
      const p = Array.isArray(row.products) ? row.products[0] : row.products;
      itemPolicies[row.id] = {
        isReturnable: Boolean(p?.is_returnable ?? true),
        returnWindowDays:
          p?.return_window_days !== null && p?.return_window_days !== undefined
            ? Number(p.return_window_days)
            : null,
        installationMode:
          (p?.installation_mode as InstallationMode) ?? "not_required",
        installationFee:
          p?.installation_fee !== null && p?.installation_fee !== undefined
            ? Number(p.installation_fee)
            : null,
        warrantyDurationMonths:
          p?.warranty_duration_months !== null &&
          p?.warranty_duration_months !== undefined
            ? Number(p.warranty_duration_months)
            : null,
        warrantyType: (p?.warranty_type as WarrantyType) ?? "manufacturer",
      };
    }

    return {
      returns: (retRows ?? []).map((r) =>
        mapReturnRow(r as Record<string, unknown>)
      ),
      warranties,
      warrantyClaims: (claimRows ?? []).map((r) =>
        mapWarrantyClaimRow(r as Record<string, unknown>, wrMap)
      ),
      serviceRequests: (srvRows ?? []).map((r) =>
        mapServiceRow(r as Record<string, unknown>)
      ),
      itemPolicies,
      globalReturnWindowDays: settings.defaultReturnWindowDays,
    };
  } catch {
    return {
      returns: [],
      warranties: [],
      warrantyClaims: [],
      serviceRequests: [],
      itemPolicies: {},
      globalReturnWindowDays: 7,
    };
  }
}

export async function getCustomerAfterSalesHub(userId: string): Promise<{
  returns: ReturnRequestRecord[];
  warranties: WarrantyRecord[];
  warrantyClaims: WarrantyClaimRecord[];
  serviceRequests: ServiceRequestRecord[];
}> {
  if (!isSupabaseConfigured()) {
    return { returns: [], warranties: [], warrantyClaims: [], serviceRequests: [] };
  }
  try {
    const service = createSupabaseServiceClient();
    const [{ data: retRows }, { data: wrRows }, { data: claimRows }, { data: srvRows }] =
      await Promise.all([
        service
          .from("return_requests")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(50),
        service
          .from("warranty_records")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(50),
        service
          .from("warranty_claims")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(50),
        service
          .from("service_requests")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(50),
      ]);

    const warranties = (wrRows ?? []).map((r) =>
      mapWarrantyRow(r as Record<string, unknown>)
    );
    const wrMap = new Map(
      warranties.map((w) => [
        w.id,
        {
          warrantyNumber: w.warrantyNumber,
          productTitle: w.productTitleSnapshot,
          orderNumber: w.orderNumberSnapshot,
        },
      ])
    );

    return {
      returns: (retRows ?? []).map((r) => mapReturnRow(r as Record<string, unknown>)),
      warranties,
      warrantyClaims: (claimRows ?? []).map((r) =>
        mapWarrantyClaimRow(r as Record<string, unknown>, wrMap)
      ),
      serviceRequests: (srvRows ?? []).map((r) =>
        mapServiceRow(r as Record<string, unknown>)
      ),
    };
  } catch {
    return { returns: [], warranties: [], warrantyClaims: [], serviceRequests: [] };
  }
}

export async function getAdminOperationsDashboardData(): Promise<{
  returns: ReturnRequestRecord[];
  warranties: WarrantyRecord[];
  warrantyClaims: WarrantyClaimRecord[];
  serviceRequests: ServiceRequestRecord[];
  kpis: {
    pendingReturns: number;
    openWarrantyClaims: number;
    openInstallations: number;
    failedInvoices: number;
    resolvedRecent: number;
  };
}> {
  if (!isSupabaseConfigured()) {
    return {
      returns: [],
      warranties: [],
      warrantyClaims: [],
      serviceRequests: [],
      kpis: {
        pendingReturns: 0,
        openWarrantyClaims: 0,
        openInstallations: 0,
        failedInvoices: 0,
        resolvedRecent: 0,
      },
    };
  }

  try {
    const service = createSupabaseServiceClient();
    const [
      { data: retRows },
      { data: wrRows },
      { data: claimRows },
      { data: srvRows },
      { count: failedInvCount },
    ] = await Promise.all([
      service
        .from("return_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
      service
        .from("warranty_records")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
      service
        .from("warranty_claims")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
      service
        .from("service_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
      service
        .from("invoices")
        .select("id", { count: "exact", head: true })
        .eq("status", "failed"),
    ]);

    const returns = (retRows ?? []).map((r) =>
      mapReturnRow(r as Record<string, unknown>)
    );
    const warranties = (wrRows ?? []).map((r) =>
      mapWarrantyRow(r as Record<string, unknown>)
    );
    const wrMap = new Map(
      warranties.map((w) => [
        w.id,
        {
          warrantyNumber: w.warrantyNumber,
          productTitle: w.productTitleSnapshot,
          orderNumber: w.orderNumberSnapshot,
        },
      ])
    );
    const warrantyClaims = (claimRows ?? []).map((r) =>
      mapWarrantyClaimRow(r as Record<string, unknown>, wrMap)
    );
    const serviceRequests = (srvRows ?? []).map((r) =>
      mapServiceRow(r as Record<string, unknown>)
    );

    const pendingReturns = returns.filter(
      (r) => r.status !== "resolved" && r.status !== "rejected"
    ).length;
    const openWarrantyClaims = warrantyClaims.filter(
      (c) => c.status !== "resolved" && c.status !== "rejected"
    ).length;
    const openInstallations = serviceRequests.filter(
      (s) => s.status !== "completed" && s.status !== "cancelled"
    ).length;
    const resolvedRecent =
      returns.filter((r) => r.status === "resolved").length +
      warrantyClaims.filter((c) => c.status === "resolved").length +
      serviceRequests.filter((s) => s.status === "completed").length;

    return {
      returns,
      warranties,
      warrantyClaims,
      serviceRequests,
      kpis: {
        pendingReturns,
        openWarrantyClaims,
        openInstallations,
        failedInvoices: failedInvCount ?? 0,
        resolvedRecent,
      },
    };
  } catch {
    return {
      returns: [],
      warranties: [],
      warrantyClaims: [],
      serviceRequests: [],
      kpis: {
        pendingReturns: 0,
        openWarrantyClaims: 0,
        openInstallations: 0,
        failedInvoices: 0,
        resolvedRecent: 0,
      },
    };
  }
}
