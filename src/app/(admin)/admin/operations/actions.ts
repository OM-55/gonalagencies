"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { assertAdminActionRole, recordAuditLog } from "@/lib/auth/admin";
import { CATALOG_CACHE_TAGS } from "@/lib/catalog/server";
import { emitAdminAlert } from "@/lib/notifications/service";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import {
  ensureOrderWarrantiesCreated,
  runWarrantyExpiryReminders,
} from "@/lib/after-sales/server";
import { addMonthsToIsoDate } from "@/lib/after-sales/types";

export interface OperationsActionResult {
  error: string | null;
  success: string | null;
}

const updateReturnStatusSchema = z.object({
  returnId: z.string().uuid(),
  status: z.enum([
    "requested",
    "under_review",
    "info_requested",
    "approved",
    "rejected",
    "pickup_pending",
    "received",
    "resolved",
  ]),
  customerVisibleNote: z.string().trim().max(500).optional().default(""),
  adminNotes: z.string().trim().max(500).optional().default(""),
});

export async function updateReturnRequestStatusAction(
  _prev: OperationsActionResult,
  formData: FormData
): Promise<OperationsActionResult> {
  let session;
  try {
    session = await assertAdminActionRole(["owner", "manager", "staff"]);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unauthorized.", success: null };
  }

  const parsed = updateReturnStatusSchema.safeParse({
    returnId: formData.get("returnId"),
    status: formData.get("status"),
    customerVisibleNote: formData.get("customerVisibleNote") ?? "",
    adminNotes: formData.get("adminNotes") ?? "",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid return update.", success: null };
  }

  const isOwnerOrManager = session.roles.some(
    (r) => r === "owner" || r === "manager"
  );
  // Staff can update operational intake statuses (under_review, pickup_pending, received),
  // while final approval, rejection, or resolution stays with owner/manager.
  if (
    !isOwnerOrManager &&
    (parsed.data.status === "approved" ||
      parsed.data.status === "rejected" ||
      parsed.data.status === "resolved")
  ) {
    return {
      error: "Only Store Owners and Managers can approve, reject, or resolve return requests.",
      success: null,
    };
  }

  const service = createSupabaseServiceClient();
  const { data: prev } = await service
    .from("return_requests")
    .select("id, return_number, order_id, status")
    .eq("id", parsed.data.returnId)
    .maybeSingle();

  if (!prev) return { error: "Return request not found.", success: null };

  const { error } = await service
    .from("return_requests")
    .update({
      status: parsed.data.status,
      customer_visible_note: parsed.data.customerVisibleNote || null,
      admin_notes: parsed.data.adminNotes || null,
      processed_by: session.userId,
    })
    .eq("id", parsed.data.returnId);

  if (error) return { error: error.message, success: null };

  // Keep order_status aligned when return is marked received/resolved or rejected
  if (parsed.data.status === "received" || parsed.data.status === "resolved") {
    await service
      .from("orders")
      .update({ order_status: "returned" })
      .eq("id", prev.order_id)
      .in("order_status", ["delivered", "return_requested"]);
  } else if (parsed.data.status === "rejected") {
    const { count: remainingActive } = await service
      .from("return_requests")
      .select("id", { count: "exact", head: true })
      .eq("order_id", prev.order_id)
      .neq("status", "rejected");

    if ((remainingActive ?? 0) === 0) {
      await service
        .from("orders")
        .update({ order_status: "delivered" })
        .eq("id", prev.order_id)
        .eq("order_status", "return_requested");
    }
  }

  await recordAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "return.status_updated",
    entityType: "return_request",
    entityId: prev.id,
    beforeData: { status: prev.status },
    afterData: {
      status: parsed.data.status,
      customer_visible_note: parsed.data.customerVisibleNote || null,
    },
  });

  revalidatePath("/admin/operations");
  revalidatePath(`/admin/orders/${prev.order_id}`);
  revalidatePath("/account/orders");
  revalidatePath("/account/after-sales");

  return {
    error: null,
    success: `${prev.return_number} updated to "${parsed.data.status.replace(/_/g, " ")}".`,
  };
}

const processReturnStockSchema = z.object({
  returnId: z.string().uuid(),
  stockAction: z.enum(["restocked", "damaged_no_restock", "replacement_dispatched"]),
  condition: z.enum(["resellable", "damaged_defective", "wrong_item"]),
  note: z.string().trim().max(300).optional().default(""),
});

export async function processReturnInventoryAction(
  _prev: OperationsActionResult,
  formData: FormData
): Promise<OperationsActionResult> {
  let session;
  try {
    session = await assertAdminActionRole(["owner", "manager"]);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Only Owners and Managers can process return stock.",
      success: null,
    };
  }

  const parsed = processReturnStockSchema.safeParse({
    returnId: formData.get("returnId"),
    stockAction: formData.get("stockAction"),
    condition: formData.get("condition"),
    note: formData.get("note") ?? "",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid stock action.", success: null };
  }

  const service = createSupabaseServiceClient();
  const { data, error } = await service.rpc("process_return_inventory_atomic", {
    p_return_request_id: parsed.data.returnId,
    p_action: parsed.data.stockAction,
    p_condition: parsed.data.condition,
    p_actor_id: session.userId,
    p_note: parsed.data.note || null,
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
    action: "return.inventory_processed",
    entityType: "return_request",
    entityId: parsed.data.returnId,
    afterData: data,
  });

  revalidateTag(CATALOG_CACHE_TAGS.products);
  revalidatePath("/admin/operations");
  revalidatePath("/admin/inventory");
  revalidatePath("/admin/orders");

  const res = data as { delta?: number; stock_action?: string } | null;
  return {
    error: null,
    success: `Inventory updated (${res?.stock_action?.replace(/_/g, " ") ?? "done"}, delta: ${res?.delta ?? 0}).`,
  };
}

const manualRefundSchema = z.object({
  returnId: z.string().uuid(),
  refundStatus: z.enum([
    "not_applicable",
    "pending",
    "initiated",
    "completed",
    "rejected",
  ]),
  refundAmount: z.coerce.number().min(0),
  refundMode: z
    .enum(["", "cash_showroom", "upi_manual", "bank_transfer", "store_credit"])
    .optional()
    .default(""),
  refundReference: z.string().trim().max(120).optional().default(""),
});

export async function recordManualRefundAction(
  _prev: OperationsActionResult,
  formData: FormData
): Promise<OperationsActionResult> {
  let session;
  try {
    session = await assertAdminActionRole(["owner", "manager"]);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Only Owners and Managers can track refunds.",
      success: null,
    };
  }

  const parsed = manualRefundSchema.safeParse({
    returnId: formData.get("returnId"),
    refundStatus: formData.get("refundStatus"),
    refundAmount: formData.get("refundAmount") ?? 0,
    refundMode: formData.get("refundMode") ?? "",
    refundReference: formData.get("refundReference") ?? "",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid refund fields.", success: null };
  }

  const service = createSupabaseServiceClient();
  const { data, error } = await service.rpc("record_manual_refund_atomic", {
    p_return_request_id: parsed.data.returnId,
    p_refund_status: parsed.data.refundStatus,
    p_refund_amount: parsed.data.refundAmount,
    p_refund_mode: parsed.data.refundMode || null,
    p_refund_reference: parsed.data.refundReference || null,
    p_actor_id: session.userId,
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
    action: "return.manual_refund_recorded",
    entityType: "return_request",
    entityId: parsed.data.returnId,
    afterData: data,
  });

  revalidatePath("/admin/operations");
  revalidatePath("/admin/orders");
  revalidatePath("/account/orders");
  revalidatePath("/account/after-sales");

  return {
    error: null,
    success: `Manual refund tracking saved (${parsed.data.refundStatus.replace(/_/g, " ")}).`,
  };
}

const updateWarrantyRecordSchema = z.object({
  warrantyId: z.string().uuid(),
  serialNumber: z.string().trim().max(120).optional().default(""),
  startDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid start date required."),
  durationMonths: z.coerce.number().int().min(0).max(240),
  warrantyProvider: z.string().trim().max(120).optional().default(""),
  termsSnapshot: z.string().trim().max(500).optional().default(""),
});

export async function updateWarrantyRecordAction(
  _prev: OperationsActionResult,
  formData: FormData
): Promise<OperationsActionResult> {
  let session;
  try {
    session = await assertAdminActionRole(["owner", "manager", "staff"]);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unauthorized.", success: null };
  }

  const parsed = updateWarrantyRecordSchema.safeParse({
    warrantyId: formData.get("warrantyId"),
    serialNumber: formData.get("serialNumber") ?? "",
    startDate: formData.get("startDate"),
    durationMonths: formData.get("durationMonths") ?? 0,
    warrantyProvider: formData.get("warrantyProvider") ?? "",
    termsSnapshot: formData.get("termsSnapshot") ?? "",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid warranty record fields.", success: null };
  }

  const endDate =
    parsed.data.durationMonths > 0
      ? addMonthsToIsoDate(parsed.data.startDate, parsed.data.durationMonths)
      : null;

  const service = createSupabaseServiceClient();
  const { error } = await service
    .from("warranty_records")
    .update({
      serial_number: parsed.data.serialNumber || null,
      start_date: parsed.data.startDate,
      duration_months: parsed.data.durationMonths,
      end_date: endDate,
      start_date_source: "manual_override",
      warranty_provider: parsed.data.warrantyProvider || null,
      terms_snapshot: parsed.data.termsSnapshot || null,
    })
    .eq("id", parsed.data.warrantyId);

  if (error) return { error: error.message, success: null };

  await recordAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "warranty.record_updated",
    entityType: "warranty_record",
    entityId: parsed.data.warrantyId,
    afterData: {
      serial_number: parsed.data.serialNumber || null,
      start_date: parsed.data.startDate,
      end_date: endDate,
      duration_months: parsed.data.durationMonths,
    },
  });

  revalidatePath("/admin/operations");
  revalidatePath("/account/after-sales");
  return { error: null, success: "Warranty record updated." };
}

const updateWarrantyClaimSchema = z.object({
  claimId: z.string().uuid(),
  status: z.enum([
    "submitted",
    "under_review",
    "brand_service_logged",
    "in_repair",
    "resolved",
    "rejected",
  ]),
  brandServiceRef: z.string().trim().max(120).optional().default(""),
  adminNotes: z.string().trim().max(500).optional().default(""),
  resolutionNote: z.string().trim().max(500).optional().default(""),
});

export async function updateWarrantyClaimAction(
  _prev: OperationsActionResult,
  formData: FormData
): Promise<OperationsActionResult> {
  let session;
  try {
    session = await assertAdminActionRole(["owner", "manager", "staff"]);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unauthorized.", success: null };
  }

  const parsed = updateWarrantyClaimSchema.safeParse({
    claimId: formData.get("claimId"),
    status: formData.get("status"),
    brandServiceRef: formData.get("brandServiceRef") ?? "",
    adminNotes: formData.get("adminNotes") ?? "",
    resolutionNote: formData.get("resolutionNote") ?? "",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid warranty claim fields.", success: null };
  }

  const service = createSupabaseServiceClient();
  const { error } = await service
    .from("warranty_claims")
    .update({
      status: parsed.data.status,
      brand_service_ref: parsed.data.brandServiceRef || null,
      admin_notes: parsed.data.adminNotes || null,
      resolution_note: parsed.data.resolutionNote || null,
      handled_by: session.userId,
    })
    .eq("id", parsed.data.claimId);

  if (error) return { error: error.message, success: null };

  await recordAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "warranty.claim_updated",
    entityType: "warranty_claim",
    entityId: parsed.data.claimId,
    afterData: {
      status: parsed.data.status,
      brand_service_ref: parsed.data.brandServiceRef || null,
    },
  });

  revalidatePath("/admin/operations");
  revalidatePath("/account/after-sales");
  return { error: null, success: "Warranty claim updated." };
}

export async function triggerWarrantyExpiryRemindersAction(): Promise<OperationsActionResult> {
  try {
    await assertAdminActionRole(["owner", "manager"]);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unauthorized.", success: null };
  }
  const res = await runWarrantyExpiryReminders();
  revalidatePath("/admin/operations");
  revalidatePath("/admin/notifications");
  return {
    error: null,
    success:
      res.checked === 0
        ? "No warranties expiring within the next 30 days need a reminder."
        : `Dispatched ${res.sent} warranty expiry reminder(s) via M10 Notification Center.`,
  };
}

export async function generateOrderWarrantiesAction(
  orderId: string
): Promise<OperationsActionResult> {
  try {
    await assertAdminActionRole(["owner", "manager", "staff"]);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unauthorized.", success: null };
  }
  const count = await ensureOrderWarrantiesCreated(orderId);
  revalidatePath("/admin/operations");
  revalidatePath(`/admin/orders/${orderId}`);
  return {
    error: null,
    success: `Synced ${count} warranty record(s) for this order.`,
  };
}

const updateServiceRequestSchema = z.object({
  serviceId: z.string().uuid(),
  status: z.enum([
    "requested",
    "scheduled",
    "assigned",
    "in_progress",
    "completed",
    "cancelled",
  ]),
  assignedTechnicianName: z.string().trim().max(120).optional().default(""),
  assignedTechnicianPhone: z.string().trim().max(30).optional().default(""),
  preferredDate: z.string().trim().max(20).optional().default(""),
  preferredSlot: z.string().trim().max(60).optional().default(""),
  serviceFee: z.coerce.number().min(0).max(50000),
  feeStatus: z.enum(["free", "pending", "collected", "waived"]),
  serviceNotes: z.string().trim().max(500).optional().default(""),
  completionNotes: z.string().trim().max(500).optional().default(""),
});

export async function updateServiceRequestAction(
  _prev: OperationsActionResult,
  formData: FormData
): Promise<OperationsActionResult> {
  let session;
  try {
    session = await assertAdminActionRole(["owner", "manager", "staff"]);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unauthorized.", success: null };
  }

  const parsed = updateServiceRequestSchema.safeParse({
    serviceId: formData.get("serviceId"),
    status: formData.get("status"),
    assignedTechnicianName: formData.get("assignedTechnicianName") ?? "",
    assignedTechnicianPhone: formData.get("assignedTechnicianPhone") ?? "",
    preferredDate: formData.get("preferredDate") ?? "",
    preferredSlot: formData.get("preferredSlot") ?? "",
    serviceFee: formData.get("serviceFee") ?? 0,
    feeStatus: formData.get("feeStatus") ?? "free",
    serviceNotes: formData.get("serviceNotes") ?? "",
    completionNotes: formData.get("completionNotes") ?? "",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid service update.", success: null };
  }

  const service = createSupabaseServiceClient();
  const { error } = await service
    .from("service_requests")
    .update({
      status: parsed.data.status,
      assigned_technician_name: parsed.data.assignedTechnicianName || null,
      assigned_technician_phone: parsed.data.assignedTechnicianPhone || null,
      preferred_date: parsed.data.preferredDate || null,
      preferred_slot: parsed.data.preferredSlot || null,
      service_fee: parsed.data.serviceFee,
      fee_status: parsed.data.serviceFee === 0 ? "free" : parsed.data.feeStatus,
      service_notes: parsed.data.serviceNotes || null,
      completion_notes: parsed.data.completionNotes || null,
      completed_at:
        parsed.data.status === "completed" ? new Date().toISOString() : null,
      handled_by: session.userId,
    })
    .eq("id", parsed.data.serviceId);

  if (error) return { error: error.message, success: null };

  await recordAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "service.request_updated",
    entityType: "service_request",
    entityId: parsed.data.serviceId,
    afterData: {
      status: parsed.data.status,
      technician: parsed.data.assignedTechnicianName || null,
      fee: parsed.data.serviceFee,
      fee_status: parsed.data.feeStatus,
    },
  });

  revalidatePath("/admin/operations");
  revalidatePath("/account/after-sales");
  return { error: null, success: "Installation / service request updated." };
}

const updateTicketSchema = z.object({
  ticketId: z.string().uuid(),
  status: z.enum([
    "open",
    "in_progress",
    "awaiting_customer",
    "escalated",
    "resolved",
    "closed",
  ]),
  priority: z.enum(["low", "normal", "high", "urgent"]),
  assignedTo: z.string().uuid().optional().or(z.literal("")),
});

export async function updateSupportTicketAction(
  _prev: OperationsActionResult,
  formData: FormData
): Promise<OperationsActionResult> {
  let session;
  try {
    session = await assertAdminActionRole(["owner", "manager", "staff"]);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unauthorized.", success: null };
  }

  const parsed = updateTicketSchema.safeParse({
    ticketId: formData.get("ticketId"),
    status: formData.get("status"),
    priority: formData.get("priority"),
    assignedTo: formData.get("assignedTo") ?? "",
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid ticket update.",
      success: null,
    };
  }

  const isOwnerOrManager = session.roles.some(
    (r) => r === "owner" || r === "manager"
  );
  if (!isOwnerOrManager && parsed.data.status === "closed") {
    return {
      error: "Only Store Owners and Managers can close tickets permanently.",
      success: null,
    };
  }

  const service = createSupabaseServiceClient();
  const { data: prev } = await service
    .from("support_tickets")
    .select("id, ticket_number, status, priority, subject")
    .eq("id", parsed.data.ticketId)
    .maybeSingle();

  if (!prev) return { error: "Support ticket not found.", success: null };

  let assignedName: string | null = null;
  const assignedToId = parsed.data.assignedTo || null;
  if (assignedToId) {
    const { data: prof } = await service
      .from("profiles")
      .select("full_name, email")
      .eq("id", assignedToId)
      .maybeSingle();
    assignedName = prof?.full_name?.trim() || prof?.email || null;
  }

  const nowIso = new Date().toISOString();
  const { error } = await service
    .from("support_tickets")
    .update({
      status: parsed.data.status,
      priority: parsed.data.priority,
      assigned_to: assignedToId,
      assigned_to_name: assignedName,
      escalated_at: parsed.data.status === "escalated" ? nowIso : undefined,
      resolved_at: parsed.data.status === "resolved" ? nowIso : undefined,
      closed_at: parsed.data.status === "closed" ? nowIso : undefined,
    })
    .eq("id", prev.id);

  if (error) return { error: error.message, success: null };

  if (parsed.data.status === "escalated" && prev.status !== "escalated") {
    await emitAdminAlert({
      alertType: "admin.ticket_escalated",
      idempotencyKey: `adm:tkt_esc:${prev.id}:${Date.now()}`,
      severity: "critical",
      title: `Escalated Ticket: ${prev.ticket_number}`,
      message: `${prev.subject} — escalated by ${session.email}`,
      entityType: "support_ticket",
      entityId: prev.id,
      actionHref: "/admin/operations?tab=tickets",
    });
  }

  await recordAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "support.ticket_updated",
    entityType: "support_ticket",
    entityId: prev.id,
    beforeData: { status: prev.status, priority: prev.priority },
    afterData: {
      status: parsed.data.status,
      priority: parsed.data.priority,
      assigned_to: assignedToId,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/admin/operations");
  revalidatePath("/account/support");

  return {
    error: null,
    success: `Ticket ${prev.ticket_number} updated (${parsed.data.status.replace(/_/g, " ")}).`,
  };
}

const adminReplySchema = z.object({
  ticketId: z.string().uuid(),
  body: z.string().trim().min(2, "Enter a message.").max(2000),
  isInternalNote: z.boolean().default(false),
});

export async function replySupportTicketAction(
  _prev: OperationsActionResult,
  formData: FormData
): Promise<OperationsActionResult> {
  let session;
  try {
    session = await assertAdminActionRole(["owner", "manager", "staff"]);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unauthorized.", success: null };
  }

  const parsed = adminReplySchema.safeParse({
    ticketId: formData.get("ticketId"),
    body: formData.get("body"),
    isInternalNote: formData.get("isInternalNote") === "on",
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Enter a reply message.",
      success: null,
    };
  }

  const service = createSupabaseServiceClient();
  const { data: ticket } = await service
    .from("support_tickets")
    .select("id, ticket_number, status")
    .eq("id", parsed.data.ticketId)
    .maybeSingle();

  if (!ticket) return { error: "Support ticket not found.", success: null };

  const { error: msgErr } = await service
    .from("support_ticket_messages")
    .insert({
      ticket_id: ticket.id,
      sender_role: "admin",
      sender_id: session.userId,
      sender_name: session.fullName || session.email,
      body: parsed.data.body,
      is_internal_note: parsed.data.isInternalNote,
    });

  if (msgErr) return { error: msgErr.message, success: null };

  if (!parsed.data.isInternalNote) {
    await service
      .from("support_tickets")
      .update({
        status: ticket.status === "open" ? "in_progress" : ticket.status,
        last_message_at: new Date().toISOString(),
      })
      .eq("id", ticket.id);
  }

  await recordAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: parsed.data.isInternalNote
      ? "support.internal_note_added"
      : "support.reply_posted",
    entityType: "support_ticket",
    entityId: ticket.id,
    afterData: { is_internal_note: parsed.data.isInternalNote },
  });

  revalidatePath("/admin/operations");
  revalidatePath("/account/support");

  return {
    error: null,
    success: parsed.data.isInternalNote
      ? `Internal staff note saved on ${ticket.ticket_number}.`
      : `Reply sent to customer on ${ticket.ticket_number}.`,
  };
}
