"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  assertAdminActionRole,
  recordAuditLog,
} from "@/lib/auth/admin";
import {
  ALL_ORDER_STATUSES,
  STAFF_ALLOWED_ORDER_STATUSES,
  type OrderStatus,
} from "@/lib/orders/constants";
import { getPaymentAdapter } from "@/lib/payments/registry";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface AdminOrderActionResult {
  error: string | null;
  success: string | null;
}

const updateStatusSchema = z.object({
  orderId: z.string().uuid("Invalid order ID."),
  nextStatus: z.enum(ALL_ORDER_STATUSES as [OrderStatus, ...OrderStatus[]]),
  note: z
    .string()
    .trim()
    .max(500, "Note must be 500 characters or fewer.")
    .optional(),
  restockOnCancel: z.boolean().default(false),
});

const verifyPaymentSchema = z.object({
  orderId: z.string().uuid("Invalid order ID."),
  providerReference: z
    .string()
    .trim()
    .max(80, "Reference must be 80 characters or fewer.")
    .optional(),
  note: z
    .string()
    .trim()
    .max(300, "Note must be 300 characters or fewer.")
    .optional(),
});

/**
 * Updates an order's fulfillment status atomically and logs `order_status_history` + `audit_logs`.
 * - `owner` / `manager`: allowed all status transitions + optional restock on cancellation.
 * - `staff`: restricted strictly to fulfillment transitions (never cancel/refund/restock).
 */
export async function updateAdminOrderStatusAction(
  _prev: AdminOrderActionResult,
  formData: FormData
): Promise<AdminOrderActionResult> {
  let session;
  try {
    session = await assertAdminActionRole(["owner", "manager", "staff"]);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Unauthorized.",
      success: null,
    };
  }

  const parsed = updateStatusSchema.safeParse({
    orderId: formData.get("orderId"),
    nextStatus: formData.get("nextStatus"),
    note: formData.get("note") ?? "",
    restockOnCancel: formData.get("restockOnCancel") === "on",
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid status update.",
      success: null,
    };
  }

  const isOwnerOrManager = session.roles.some(
    (role) => role === "owner" || role === "manager"
  );

  if (
    !isOwnerOrManager &&
    !STAFF_ALLOWED_ORDER_STATUSES.includes(parsed.data.nextStatus)
  ) {
    return {
      error:
        "Showroom staff can only update delivery fulfillment statuses. Ask a store manager or owner for cancellations or refunds.",
      success: null,
    };
  }

  const restockOnCancel =
    isOwnerOrManager &&
    parsed.data.nextStatus === "cancelled" &&
    parsed.data.restockOnCancel;

  const serviceClient = createSupabaseServiceClient();
  const { data: rpcResult, error: rpcError } = await serviceClient.rpc(
    "update_order_status_atomic",
    {
      p_order_id: parsed.data.orderId,
      p_next_status: parsed.data.nextStatus,
      p_actor_id: session.userId,
      p_note: parsed.data.note || null,
      p_restock_on_cancel: restockOnCancel,
    }
  );

  if (rpcError) {
    return {
      error: rpcError.message.replace(/^ORDER_NOT_FOUND:\s*/i, ""),
      success: null,
    };
  }

  const res = rpcResult as {
    from_status?: string;
    to_status?: string;
    changed?: boolean;
  } | null;

  await recordAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "order.status_updated",
    entityType: "order",
    entityId: parsed.data.orderId,
    beforeData: { order_status: res?.from_status ?? null },
    afterData: {
      order_status: parsed.data.nextStatus,
      note: parsed.data.note || null,
      restockOnCancel,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${parsed.data.orderId}`);
  revalidatePath("/account/orders");
  revalidatePath("/products");

  return {
    error: null,
    success: res?.changed
      ? `Order status updated to "${parsed.data.nextStatus.replaceAll("_", " ")}".`
      : "Order is already in that status.",
  };
}

/**
 * Marks a COD or showroom-verified UPI order as `paid` after authorized Owner/Manager verification.
 * Never accessible to customers or staff-only accounts.
 */
export async function verifyOrderPaymentAction(
  _prev: AdminOrderActionResult,
  formData: FormData
): Promise<AdminOrderActionResult> {
  let session;
  try {
    session = await assertAdminActionRole(["owner", "manager"]);
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Only store owners and managers can verify payments.",
      success: null,
    };
  }

  const parsed = verifyPaymentSchema.safeParse({
    orderId: formData.get("orderId"),
    providerReference: formData.get("providerReference") ?? "",
    note: formData.get("note") ?? "",
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid payment details.",
      success: null,
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: order, error: orderErr } = await supabase
    .from("orders")
    .select("id, order_number, total_amount, payment_method, payment_status, order_status")
    .eq("id", parsed.data.orderId)
    .maybeSingle();

  if (orderErr || !order) {
    return { error: "Order not found.", success: null };
  }

  if (order.payment_status === "paid") {
    return { error: null, success: "Payment is already verified as Paid." };
  }

  const serviceClient = createSupabaseServiceClient();
  const { data: paymentRow } = await serviceClient
    .from("payments")
    .select("id, provider")
    .eq("order_id", order.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const providerId =
    paymentRow?.provider ?? (order.payment_method === "cod" ? "cod" : "upi_manual");
  const adapter = getPaymentAdapter(providerId);

  let verifiedReference =
    parsed.data.providerReference?.trim() || `MANUAL-${order.order_number}`;
  let verificationPayload: Record<string, unknown> = {
    verifiedByAdminId: session.userId,
    note: parsed.data.note || null,
  };

  if (adapter) {
    const check = await adapter.verifyPayment({
      orderId: order.id,
      orderNumber: order.order_number,
      expectedAmountInr: Number(order.total_amount),
      providerReference: parsed.data.providerReference,
      verifiedByAdminId: session.userId,
    });

    if (!check.verified) {
      return {
        error: check.reason ?? "Payment verification requirements not met.",
        success: null,
      };
    }

    if (check.providerPaymentId) {
      verifiedReference = check.providerPaymentId;
    }
    if (check.rawPayload) {
      verificationPayload = {
        ...check.rawPayload,
        note: parsed.data.note || null,
      };
    }
  }

  const nowIso = new Date().toISOString();

  const { error: updateOrderErr } = await serviceClient
    .from("orders")
    .update({ payment_status: "paid" })
    .eq("id", order.id);

  if (updateOrderErr) {
    return {
      error: updateOrderErr.message || "Failed to update payment status.",
      success: null,
    };
  }

  if (paymentRow?.id) {
    await serviceClient
      .from("payments")
      .update({
        status: "captured",
        provider_payment_id: verifiedReference,
        verified_at: nowIso,
        raw_payload: verificationPayload,
      })
      .eq("id", paymentRow.id);
  } else {
    await serviceClient.from("payments").insert({
      order_id: order.id,
      provider: providerId,
      provider_payment_id: verifiedReference,
      amount: Number(order.total_amount),
      currency: "INR",
      status: "captured",
      verified_at: nowIso,
      raw_payload: verificationPayload,
    });
  }

  await supabase.from("order_status_history").insert({
    order_id: order.id,
    from_status: order.order_status,
    to_status: order.order_status,
    note: `Payment verified as Paid (Ref: ${verifiedReference})${parsed.data.note ? ` — ${parsed.data.note}` : ""}`,
    actor_id: session.userId,
  });

  await recordAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "order.payment_verified",
    entityType: "order",
    entityId: order.id,
    beforeData: { payment_status: order.payment_status },
    afterData: {
      payment_status: "paid",
      provider: providerId,
      provider_payment_id: verifiedReference,
    },
  });

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${order.id}`);
  revalidatePath("/account/orders");

  return {
    error: null,
    success: `Payment verified and marked Paid (Ref: ${verifiedReference}).`,
  };
}
