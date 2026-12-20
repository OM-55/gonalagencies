"use server";

import { after } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { CATALOG_CACHE_TAGS } from "@/lib/catalog/server";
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
import { maybeAutoGenerateInvoiceOnDelivery } from "@/lib/billing/server";
import { ensureOrderWarrantiesCreated } from "@/lib/after-sales/server";
import {
  dispatchCustomerOrderNotification,
  emitAdminAlert,
  mapDeliveryStatusToCustomerEvent,
  mapOrderStatusToCustomerEvent,
} from "@/lib/notifications/service";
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

  revalidateTag(CATALOG_CACHE_TAGS.products);
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/notifications");
  revalidatePath(`/admin/orders/${parsed.data.orderId}`);
  revalidatePath("/account/orders");
  revalidatePath("/products");

  if (res?.changed) {
    const orderId = parsed.data.orderId;
    const nextStatus = parsed.data.nextStatus;
    const statusNote = parsed.data.note || null;
    const actorEmail = session.email;
    after(async () => {
      const { data: orderMeta } = await serviceClient
        .from("orders")
        .select("order_number, fulfillment_type")
        .eq("id", orderId)
        .maybeSingle();

      const fulfillmentType =
        orderMeta?.fulfillment_type === "store_pickup"
          ? "store_pickup"
          : "delivery";
      const customerEvent = mapOrderStatusToCustomerEvent(
        nextStatus,
        fulfillmentType
      );

      const tasks: Promise<void>[] = [];
      if (customerEvent) {
        tasks.push(
          dispatchCustomerOrderNotification({
            orderId,
            eventKey: customerEvent,
            statusNote,
          })
        );
      }
      if (nextStatus === "cancelled") {
        tasks.push(
          emitAdminAlert({
            alertType: "admin.order_cancelled",
            idempotencyKey: `adm:cancelled:${orderId}`,
            severity: "warning",
            title: `Order Cancelled: ${orderMeta?.order_number ?? orderId.slice(0, 8)}`,
            message: `Marked cancelled by ${actorEmail}${statusNote ? ` — ${statusNote}` : ""}.`,
            entityType: "order",
            entityId: orderId,
            actionHref: `/admin/orders/${orderId}`,
          })
        );
      }
      if (nextStatus === "delivered") {
        tasks.push(
          maybeAutoGenerateInvoiceOnDelivery(orderId, session.userId).then(() =>
            ensureOrderWarrantiesCreated(orderId).then(() => undefined)
          )
        );
      }
      await Promise.all(tasks);
    });
  }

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

  const { data: paymentRow } = await supabase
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

  const serviceClient = createSupabaseServiceClient();
  const { error: rpcErr } = await serviceClient.rpc(
    "verify_order_payment_atomic",
    {
      p_order_id: order.id,
      p_provider: providerId,
      p_provider_payment_id: verifiedReference,
      p_actor_id: session.userId,
      p_note: parsed.data.note || null,
      p_raw_payload: verificationPayload,
    }
  );

  if (rpcErr) {
    return {
      error:
        rpcErr.message.replace(/^ORDER_NOT_FOUND:\s*/i, "") ||
        "Failed to verify payment.",
      success: null,
    };
  }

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

const updateDeliverySchema = z.object({
  orderId: z.string().uuid("Invalid order ID."),
  deliveryStatus: z.enum([
    "pending_dispatch",
    "assigned",
    "dispatched",
    "out_for_delivery",
    "delivered",
    "failed_attempt",
    "returned_to_store",
    "awaiting_pickup_prep",
    "ready_for_pickup",
    "picked_up",
  ]),
  assignedToName: z.string().trim().max(100).optional(),
  assignedToPhone: z.string().trim().max(24).optional(),
  dispatchMode: z
    .enum(["", "porter", "showroom_vehicle", "local_courier", "customer_pickup"])
    .optional(),
  trackingReference: z.string().trim().max(100).optional(),
  scheduledDate: z
    .string()
    .trim()
    .regex(/^$|^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format.")
    .optional(),
  scheduledSlot: z.string().trim().max(80).optional(),
  failureReason: z.string().trim().max(300).optional(),
  internalNotes: z.string().trim().max(500).optional(),
});

/**
 * Updates operational delivery / Sakoli showroom pickup details atomically.
 * Accessible to `owner`, `manager`, and `staff`.
 * Never modifies `payment_status` or leaks `internal_notes` to customers.
 */
export async function updateOrderDeliveryAction(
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

  const parsed = updateDeliverySchema.safeParse({
    orderId: formData.get("orderId"),
    deliveryStatus: formData.get("deliveryStatus"),
    assignedToName: formData.get("assignedToName") ?? "",
    assignedToPhone: formData.get("assignedToPhone") ?? "",
    dispatchMode: formData.get("dispatchMode") ?? "",
    trackingReference: formData.get("trackingReference") ?? "",
    scheduledDate: formData.get("scheduledDate") ?? "",
    scheduledSlot: formData.get("scheduledSlot") ?? "",
    failureReason: formData.get("failureReason") ?? "",
    internalNotes: formData.get("internalNotes") ?? "",
  });

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ?? "Invalid delivery update fields.",
      success: null,
    };
  }

  const serviceClient = createSupabaseServiceClient();
  const { error: rpcErr } = await serviceClient.rpc(
    "update_order_delivery_atomic",
    {
      p_order_id: parsed.data.orderId,
      p_delivery_status: parsed.data.deliveryStatus,
      p_actor_id: session.userId,
      p_assigned_to_name: parsed.data.assignedToName || null,
      p_assigned_to_phone: parsed.data.assignedToPhone || null,
      p_dispatch_mode: parsed.data.dispatchMode || null,
      p_tracking_reference: parsed.data.trackingReference || null,
      p_scheduled_date: parsed.data.scheduledDate || null,
      p_scheduled_slot: parsed.data.scheduledSlot || null,
      p_failure_reason: parsed.data.failureReason || null,
      p_internal_notes: parsed.data.internalNotes || null,
    }
  );

  if (rpcErr) {
    return {
      error: rpcErr.message.replace(
        /^(ORDER_NOT_FOUND|ORDER_TERMINAL):\s*/i,
        ""
      ),
      success: null,
    };
  }

  await recordAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "order.delivery_updated",
    entityType: "order",
    entityId: parsed.data.orderId,
    afterData: {
      delivery_status: parsed.data.deliveryStatus,
      assigned_to_name: parsed.data.assignedToName || null,
      dispatch_mode: parsed.data.dispatchMode || null,
      tracking_reference: parsed.data.trackingReference || null,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/notifications");
  revalidatePath(`/admin/orders/${parsed.data.orderId}`);
  revalidatePath("/account/orders");

  const orderId = parsed.data.orderId;
  const deliveryStatus = parsed.data.deliveryStatus;
  const failureReason = parsed.data.failureReason || null;
  after(async () => {
    const customerEvent = mapDeliveryStatusToCustomerEvent(deliveryStatus);
    const tasks: Promise<void>[] = [];

    if (customerEvent) {
      tasks.push(
        dispatchCustomerOrderNotification({
          orderId,
          eventKey: customerEvent,
          statusNote: failureReason,
        })
      );
    }

    if (deliveryStatus === "failed_attempt") {
      const { data: orderMeta } = await serviceClient
        .from("orders")
        .select("order_number")
        .eq("id", orderId)
        .maybeSingle();
      const todayKey = new Date().toISOString().slice(0, 10);
      tasks.push(
        emitAdminAlert({
          alertType: "admin.delivery_failed",
          idempotencyKey: `adm:del_fail:${orderId}:${todayKey}`,
          severity: "critical",
          title: `Delivery Failed: ${orderMeta?.order_number ?? orderId.slice(0, 8)}`,
          message:
            failureReason ||
            "Delivery attempt marked failed. Follow up with the customer or Porter driver.",
          entityType: "order",
          entityId: orderId,
          actionHref: `/admin/orders/${orderId}`,
        })
      );
    }

    if (deliveryStatus === "delivered" || deliveryStatus === "picked_up") {
      tasks.push(
        maybeAutoGenerateInvoiceOnDelivery(orderId, session.userId).then(() =>
          ensureOrderWarrantiesCreated(orderId).then(() => undefined)
        )
      );
    }

    await Promise.all(tasks);
  });

  return {
    error: null,
    success: "Delivery & dispatch details saved.",
  };
}

const overrideDeliveryFeeSchema = z.object({
  orderId: z.string().uuid("Invalid order ID."),
  newDeliveryFee: z.coerce
    .number()
    .min(0, "Delivery charge cannot be negative.")
    .max(100000, "Delivery charge is too high."),
  note: z
    .string()
    .trim()
    .min(3, "Enter a short reason or Porter quote reference.")
    .max(300),
});

/**
 * Owner/Manager-only Custom Order Delivery Charge (Porter quotation override).
 * Replaces `orders.delivery_fee` cleanly (never stacks) and recomputes `total_amount`.
 */
export async function overrideOrderDeliveryFeeAction(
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
          : "Only store owners and managers can override delivery charges.",
      success: null,
    };
  }

  const parsed = overrideDeliveryFeeSchema.safeParse({
    orderId: formData.get("orderId"),
    newDeliveryFee: formData.get("newDeliveryFee"),
    note: formData.get("note") ?? "",
  });

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ?? "Enter a valid delivery charge.",
      success: null,
    };
  }

  const serviceClient = createSupabaseServiceClient();
  const { data: rpcData, error: rpcErr } = await serviceClient.rpc(
    "override_order_delivery_fee_atomic",
    {
      p_order_id: parsed.data.orderId,
      p_new_delivery_fee: parsed.data.newDeliveryFee,
      p_actor_id: session.userId,
      p_note: parsed.data.note,
    }
  );

  if (rpcErr) {
    return {
      error: rpcErr.message.replace(
        /^(ORDER_NOT_FOUND|PICKUP_ORDER|ORDER_ALREADY_PAID|ORDER_TERMINAL):\s*/i,
        ""
      ),
      success: null,
    };
  }

  const res = rpcData as {
    old_delivery_fee?: number;
    new_delivery_fee?: number;
    new_total_amount?: number;
  } | null;

  await recordAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "order.delivery_fee_overridden",
    entityType: "order",
    entityId: parsed.data.orderId,
    beforeData: { delivery_fee: res?.old_delivery_fee ?? null },
    afterData: {
      delivery_fee: res?.new_delivery_fee ?? parsed.data.newDeliveryFee,
      total_amount: res?.new_total_amount ?? null,
      note: parsed.data.note,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${parsed.data.orderId}`);
  revalidatePath("/account/orders");

  return {
    error: null,
    success: `Custom delivery charge updated to ₹${parsed.data.newDeliveryFee} and order total recalculated.`,
  };
}
