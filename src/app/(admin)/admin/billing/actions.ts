"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertAdminActionRole, recordAuditLog } from "@/lib/auth/admin";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import {
  generateOrderInvoice,
  issueCreditNoteForInvoice,
} from "@/lib/billing/server";
import {
  getIndianFinancialYearIST,
  INDIAN_STATE_CODES,
  isValidIndianGstin,
} from "@/lib/billing/types";

export interface BillingActionResult {
  error: string | null;
  success: string | null;
  invoiceId?: string | null;
  invoiceNumber?: string | null;
}

const billingSettingsSchema = z.object({
  taxRegime: z.enum(["unregistered_retail", "gst_regular", "gst_composition"]),
  gstRegistrationConfirmed: z.boolean(),
  legalName: z.string().trim().min(2, "Legal business name is required.").max(140),
  tradeName: z.string().trim().min(2, "Trade / Store name is required.").max(140),
  gstin: z.string().trim().max(20).optional().default(""),
  registeredAddress: z.string().trim().max(400).optional().default(""),
  stateCode: z.string().trim().regex(/^[0-9]{2}$/, "Select a valid Indian state."),
  pricesIncludeGst: z.boolean(),
  defaultGstRate: z.coerce.number().min(0).max(100),
  invoicePrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,12}$/, "Invoice prefix must be 2–12 letters, numbers, or hyphens."),
  creditNotePrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,12}$/, "Credit Note prefix must be 2–12 letters, numbers, or hyphens."),
  autoGenerateOnDelivery: z.boolean(),
  deliverySacCode: z.string().trim().max(16).optional().default("996812"),
  deliveryGstMode: z.enum(["exempt", "fixed_rate", "highest_item_rate"]),
  deliveryGstRate: z.coerce.number().min(0).max(100),
  invoiceFooterNotes: z.string().trim().max(500).optional().default(""),
  bankDetailsText: z.string().trim().max(500).optional().default(""),
  authorizedSignatoryName: z.string().trim().max(120).optional().default(""),
  defaultReturnWindowDays: z.coerce.number().int().min(0).max(365).default(7),
  warrantyStartPolicy: z
    .enum(["invoice_then_delivery", "delivery_date", "invoice_date", "order_date"])
    .default("invoice_then_delivery"),
});

export async function saveBillingSettingsAction(
  _prev: BillingActionResult,
  formData: FormData
): Promise<BillingActionResult> {
  let session;
  try {
    session = await assertAdminActionRole(["owner", "manager"]);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Owner or Manager access required.",
      success: null,
    };
  }

  const parsed = billingSettingsSchema.safeParse({
    taxRegime: formData.get("taxRegime"),
    gstRegistrationConfirmed: formData.get("gstRegistrationConfirmed") === "on",
    legalName: formData.get("legalName"),
    tradeName: formData.get("tradeName"),
    gstin: formData.get("gstin") ?? "",
    registeredAddress: formData.get("registeredAddress") ?? "",
    stateCode: formData.get("stateCode"),
    pricesIncludeGst: formData.get("pricesIncludeGst") === "on",
    defaultGstRate: formData.get("defaultGstRate") ?? 0,
    invoicePrefix: formData.get("invoicePrefix") ?? "GNL",
    creditNotePrefix: formData.get("creditNotePrefix") ?? "CN",
    autoGenerateOnDelivery: formData.get("autoGenerateOnDelivery") === "on",
    deliverySacCode: formData.get("deliverySacCode") ?? "996812",
    deliveryGstMode: formData.get("deliveryGstMode") ?? "exempt",
    deliveryGstRate: formData.get("deliveryGstRate") ?? 0,
    invoiceFooterNotes: formData.get("invoiceFooterNotes") ?? "",
    bankDetailsText: formData.get("bankDetailsText") ?? "",
    authorizedSignatoryName: formData.get("authorizedSignatoryName") ?? "",
    defaultReturnWindowDays: formData.get("defaultReturnWindowDays") ?? 7,
    warrantyStartPolicy:
      formData.get("warrantyStartPolicy") ?? "invoice_then_delivery",
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check billing settings fields.",
      success: null,
    };
  }

  const d = parsed.data;
  const cleanGstin = d.gstin ? d.gstin.toUpperCase() : null;

  if (d.taxRegime !== "unregistered_retail") {
    if (!d.gstRegistrationConfirmed) {
      return {
        error:
          "Please tick the GST registration confirmation box before enabling Regular GST or Composition GST billing.",
        success: null,
      };
    }
    if (!cleanGstin || !isValidIndianGstin(cleanGstin)) {
      return {
        error:
          "Enter a valid 15-character Indian GSTIN (e.g. 27ABCDE1234F1Z5) before enabling GST billing.",
        success: null,
      };
    }
    if (!cleanGstin.startsWith(d.stateCode)) {
      return {
        error: `GSTIN prefix (${cleanGstin.slice(0, 2)}) must match the selected State Code (${d.stateCode}).`,
        success: null,
      };
    }
  } else if (cleanGstin && !isValidIndianGstin(cleanGstin)) {
    return {
      error: "Provided GSTIN does not match the 15-character Indian GSTIN format.",
      success: null,
    };
  }

  const stateEntry = INDIAN_STATE_CODES.find((s) => s.code === d.stateCode);
  const stateName = stateEntry?.name ?? "Maharashtra";

  const service = createSupabaseServiceClient();
  const { error } = await service
    .from("billing_settings")
    .update({
      tax_regime: d.taxRegime,
      gst_registration_confirmed:
        d.taxRegime === "unregistered_retail"
          ? d.gstRegistrationConfirmed
          : true,
      legal_name: d.legalName,
      trade_name: d.tradeName,
      gstin: cleanGstin,
      registered_address: d.registeredAddress || null,
      state_name: stateName,
      state_code: d.stateCode,
      prices_include_gst: d.pricesIncludeGst,
      default_gst_rate: d.defaultGstRate,
      invoice_prefix: d.invoicePrefix,
      credit_note_prefix: d.creditNotePrefix,
      auto_generate_on_delivery: d.autoGenerateOnDelivery,
      delivery_sac_code: d.deliverySacCode || "996812",
      delivery_gst_mode: d.deliveryGstMode,
      delivery_gst_rate: d.deliveryGstRate,
      invoice_footer_notes: d.invoiceFooterNotes || null,
      bank_details_text: d.bankDetailsText || null,
      authorized_signatory_name: d.authorizedSignatoryName || null,
      default_return_window_days: d.defaultReturnWindowDays,
      warranty_start_policy: d.warrantyStartPolicy,
    })
    .eq("id", 1);

  if (error) {
    return { error: `Could not save billing settings: ${error.message}`, success: null };
  }

  await recordAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "billing.settings_updated",
    entityType: "billing_settings",
    entityId: "1",
    afterData: {
      tax_regime: d.taxRegime,
      gst_registration_confirmed: d.gstRegistrationConfirmed,
      state_code: d.stateCode,
      prices_include_gst: d.pricesIncludeGst,
      auto_generate_on_delivery: d.autoGenerateOnDelivery,
      invoice_prefix: d.invoicePrefix,
    },
  });

  revalidatePath("/admin/billing");
  revalidatePath("/admin/orders");

  return {
    error: null,
    success: "Billing & tax settings saved.",
  };
}

const sequenceFloorSchema = z.object({
  docType: z.enum(["invoice", "credit_note"]),
  nextNumber: z.coerce.number().int().min(1).max(999999),
});

export async function updateBillingSequenceFloorAction(
  _prev: BillingActionResult,
  formData: FormData
): Promise<BillingActionResult> {
  let session;
  try {
    session = await assertAdminActionRole(["owner", "manager"]);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Owner or Manager access required.",
      success: null,
    };
  }

  const parsed = sequenceFloorSchema.safeParse({
    docType: formData.get("docType"),
    nextNumber: formData.get("nextNumber"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Enter a valid starting number.",
      success: null,
    };
  }

  const fy = getIndianFinancialYearIST();
  const service = createSupabaseServiceClient();
  const { error } = await service.rpc("set_billing_sequence_floor_atomic", {
    p_doc_type: parsed.data.docType,
    p_financial_year: fy,
    p_next_number: parsed.data.nextNumber,
  });

  if (error) {
    return {
      error: error.message.replace(/^[A-Z_]+:\s*/i, ""),
      success: null,
    };
  }

  await recordAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "billing.sequence_floor_updated",
    entityType: "billing_sequences",
    entityId: `${parsed.data.docType}:${fy}`,
    afterData: { next_number: parsed.data.nextNumber },
  });

  revalidatePath("/admin/billing");
  return {
    error: null,
    success: `Next ${parsed.data.docType === "invoice" ? "Invoice" : "Credit Note"} number for FY ${fy} set to #${String(parsed.data.nextNumber).padStart(4, "0")}.`,
  };
}

const generateInvoiceSchema = z.object({
  orderId: z.string().uuid("Invalid order ID."),
  notes: z.string().trim().max(300).optional().default(""),
});

export async function generateOrderInvoiceAction(
  _prev: BillingActionResult,
  formData: FormData
): Promise<BillingActionResult> {
  let session;
  try {
    session = await assertAdminActionRole(["owner", "manager", "staff"]);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Admin login required.",
      success: null,
    };
  }

  const parsed = generateInvoiceSchema.safeParse({
    orderId: formData.get("orderId"),
    notes: formData.get("notes") ?? "",
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid order ID.",
      success: null,
    };
  }

  const res = await generateOrderInvoice({
    orderId: parsed.data.orderId,
    actorId: session.userId,
    notes: parsed.data.notes || null,
  });

  if (!res.ok) {
    revalidatePath("/admin/billing");
    revalidatePath(`/admin/orders/${parsed.data.orderId}`);
    return { error: res.error, success: null };
  }

  if (!res.alreadyExisted) {
    await recordAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      action: "billing.invoice_issued",
      entityType: "invoice",
      entityId: res.invoiceId,
      afterData: {
        invoice_number: res.invoiceNumber,
        doc_type: res.docType,
        order_id: parsed.data.orderId,
      },
    });
  }

  revalidatePath("/admin/billing");
  revalidatePath(`/admin/orders/${parsed.data.orderId}`);
  revalidatePath("/admin/orders");
  revalidatePath("/account/orders");

  return {
    error: null,
    success: res.alreadyExisted
      ? `Invoice ${res.invoiceNumber} was already issued for this order.`
      : `Issued ${res.invoiceNumber} successfully.`,
    invoiceId: res.invoiceId,
    invoiceNumber: res.invoiceNumber,
  };
}

const creditNoteSchema = z.object({
  parentInvoiceId: z.string().uuid("Invalid parent invoice ID."),
  orderId: z.string().uuid().optional().or(z.literal("")),
  creditAmount: z.coerce.number().positive("Credit amount must be greater than ₹0."),
  reason: z.string().trim().min(3, "Enter a reason for this Credit Note.").max(300),
  idempotencyKey: z.string().trim().max(120).optional().default(""),
});

export async function issueCreditNoteAction(
  _prev: BillingActionResult,
  formData: FormData
): Promise<BillingActionResult> {
  let session;
  try {
    session = await assertAdminActionRole(["owner", "manager"]);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Only Owners and Managers can issue Credit Notes.",
      success: null,
    };
  }

  const parsed = creditNoteSchema.safeParse({
    parentInvoiceId: formData.get("parentInvoiceId"),
    orderId: formData.get("orderId") ?? "",
    creditAmount: formData.get("creditAmount"),
    reason: formData.get("reason"),
    idempotencyKey: formData.get("idempotencyKey") ?? "",
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check Credit Note fields.",
      success: null,
    };
  }

  const res = await issueCreditNoteForInvoice({
    parentInvoiceId: parsed.data.parentInvoiceId,
    creditAmount: parsed.data.creditAmount,
    reason: parsed.data.reason,
    idempotencyKey: parsed.data.idempotencyKey || undefined,
    actorId: session.userId,
  });

  if (!res.ok) {
    return { error: res.error, success: null };
  }

  if (!res.alreadyExisted) {
    await recordAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      action: "billing.credit_note_issued",
      entityType: "invoice",
      entityId: res.invoiceId,
      afterData: {
        credit_note_number: res.invoiceNumber,
        parent_invoice_id: parsed.data.parentInvoiceId,
        amount: parsed.data.creditAmount,
        reason: parsed.data.reason,
      },
    });
  }

  revalidatePath("/admin/billing");
  if (parsed.data.orderId) {
    revalidatePath(`/admin/orders/${parsed.data.orderId}`);
  }
  revalidatePath("/account/orders");

  return {
    error: null,
    success: res.alreadyExisted
      ? `Credit Note ${res.invoiceNumber} was already issued.`
      : `Issued Credit Note ${res.invoiceNumber} successfully.`,
    invoiceId: res.invoiceId,
    invoiceNumber: res.invoiceNumber,
  };
}
