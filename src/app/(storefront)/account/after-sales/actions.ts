"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/customer";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import {
  createReturnRequestServer,
  createServiceRequestServer,
  createWarrantyClaimServer,
} from "@/lib/after-sales/server";

export interface CustomerAfterSalesActionResult {
  error: string | null;
  success: string | null;
}

const returnSchema = z.object({
  orderId: z.string().uuid(),
  orderNumber: z.string().trim().min(4),
  orderItemId: z.string().uuid("Select an appliance item."),
  requestType: z.enum(["return", "replacement"]),
  quantity: z.coerce.number().int().min(1).max(20),
  reasonCode: z.enum([
    "damaged_in_transit",
    "defective_not_working",
    "wrong_item_delivered",
    "missing_parts",
    "other",
  ]),
  description: z
    .string()
    .trim()
    .min(8, "Please describe the issue in at least 8 characters.")
    .max(1000),
  evidencePathsJson: z.string().optional().default("[]"),
});

export async function submitCustomerReturnAction(
  _prev: CustomerAfterSalesActionResult,
  formData: FormData
): Promise<CustomerAfterSalesActionResult> {
  const session = await getCustomerSession();
  if (!session) {
    return { error: "Please sign in to submit a return or replacement request.", success: null };
  }

  const parsed = returnSchema.safeParse({
    orderId: formData.get("orderId"),
    orderNumber: formData.get("orderNumber"),
    orderItemId: formData.get("orderItemId"),
    requestType: formData.get("requestType"),
    quantity: formData.get("quantity"),
    reasonCode: formData.get("reasonCode"),
    description: formData.get("description"),
    evidencePathsJson: formData.get("evidencePathsJson") ?? "[]",
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check your request details.",
      success: null,
    };
  }

  // Strictly verify ownership of order
  const service = createSupabaseServiceClient();
  const { data: order } = await service
    .from("orders")
    .select("id, user_id")
    .eq("id", parsed.data.orderId)
    .maybeSingle();

  if (!order || order.user_id !== session.userId) {
    return { error: "Order not found in your account.", success: null };
  }

  let evidencePaths: string[] = [];
  try {
    const raw = JSON.parse(parsed.data.evidencePathsJson) as unknown;
    if (Array.isArray(raw)) {
      evidencePaths = raw
        .filter((p): p is string => typeof p === "string" && p.startsWith(`${order.id}/`))
        .slice(0, 4);
    }
  } catch {
    evidencePaths = [];
  }

  const res = await createReturnRequestServer({
    orderId: order.id,
    orderItemId: parsed.data.orderItemId,
    userId: session.userId,
    requestType: parsed.data.requestType,
    quantity: parsed.data.quantity,
    reasonCode: parsed.data.reasonCode,
    description: parsed.data.description,
    evidencePaths,
  });

  if (!res.ok) return { error: res.error, success: null };

  revalidatePath(`/account/orders/${parsed.data.orderNumber}`);
  revalidatePath("/account/after-sales");
  revalidatePath("/admin/operations");
  return {
    error: null,
    success: `Submitted request ${res.returnNumber}. Our Sakoli showroom team will review it shortly.`,
  };
}

const warrantyClaimSchema = z.object({
  warrantyRecordId: z.string().uuid(),
  orderNumber: z.string().trim().optional().default(""),
  issueDescription: z
    .string()
    .trim()
    .min(10, "Describe the appliance issue in at least 10 characters.")
    .max(1000),
  evidencePathsJson: z.string().optional().default("[]"),
});

export async function submitCustomerWarrantyClaimAction(
  _prev: CustomerAfterSalesActionResult,
  formData: FormData
): Promise<CustomerAfterSalesActionResult> {
  const session = await getCustomerSession();
  if (!session) {
    return { error: "Please sign in to submit a warranty claim.", success: null };
  }

  const parsed = warrantyClaimSchema.safeParse({
    warrantyRecordId: formData.get("warrantyRecordId"),
    orderNumber: formData.get("orderNumber") ?? "",
    issueDescription: formData.get("issueDescription"),
    evidencePathsJson: formData.get("evidencePathsJson") ?? "[]",
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check warranty claim details.",
      success: null,
    };
  }

  const service = createSupabaseServiceClient();
  const { data: wr } = await service
    .from("warranty_records")
    .select("id, order_id, user_id")
    .eq("id", parsed.data.warrantyRecordId)
    .maybeSingle();

  if (!wr || wr.user_id !== session.userId) {
    return { error: "Warranty record not found in your account.", success: null };
  }

  let evidencePaths: string[] = [];
  try {
    const raw = JSON.parse(parsed.data.evidencePathsJson) as unknown;
    if (Array.isArray(raw)) {
      evidencePaths = raw
        .filter((p): p is string => typeof p === "string" && p.startsWith(`${wr.order_id}/`))
        .slice(0, 4);
    }
  } catch {
    evidencePaths = [];
  }

  const res = await createWarrantyClaimServer({
    warrantyRecordId: wr.id,
    userId: session.userId,
    issueDescription: parsed.data.issueDescription,
    evidencePaths,
  });

  if (!res.ok) return { error: res.error, success: null };

  if (parsed.data.orderNumber) {
    revalidatePath(`/account/orders/${parsed.data.orderNumber}`);
  }
  revalidatePath("/account/after-sales");
  revalidatePath("/admin/operations");
  return {
    error: null,
    success: `Warranty claim ${res.claimNumber} submitted. Track updates here anytime.`,
  };
}

const serviceSchema = z.object({
  orderId: z.string().uuid(),
  orderNumber: z.string().trim().min(4),
  orderItemId: z.string().uuid("Select an appliance item."),
  requestType: z.enum(["installation", "demo", "service"]),
  preferredDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a preferred date."),
  preferredSlot: z.string().trim().min(2).max(60),
  contactPhone: z.string().trim().max(20).optional().default(""),
  issueDescription: z.string().trim().max(600).optional().default(""),
});

export async function submitCustomerServiceRequestAction(
  _prev: CustomerAfterSalesActionResult,
  formData: FormData
): Promise<CustomerAfterSalesActionResult> {
  const session = await getCustomerSession();
  if (!session) {
    return { error: "Please sign in to request installation or service.", success: null };
  }

  const parsed = serviceSchema.safeParse({
    orderId: formData.get("orderId"),
    orderNumber: formData.get("orderNumber"),
    orderItemId: formData.get("orderItemId"),
    requestType: formData.get("requestType"),
    preferredDate: formData.get("preferredDate"),
    preferredSlot: formData.get("preferredSlot"),
    contactPhone: formData.get("contactPhone") ?? "",
    issueDescription: formData.get("issueDescription") ?? "",
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check installation request details.",
      success: null,
    };
  }

  const service = createSupabaseServiceClient();
  const { data: order } = await service
    .from("orders")
    .select("id, user_id")
    .eq("id", parsed.data.orderId)
    .maybeSingle();

  if (!order || order.user_id !== session.userId) {
    return { error: "Order not found in your account.", success: null };
  }

  const res = await createServiceRequestServer({
    orderId: order.id,
    orderItemId: parsed.data.orderItemId,
    userId: session.userId,
    requestType: parsed.data.requestType,
    preferredDate: parsed.data.preferredDate,
    preferredSlot: parsed.data.preferredSlot,
    contactPhone: parsed.data.contactPhone || null,
    issueDescription: parsed.data.issueDescription || null,
  });

  if (!res.ok) return { error: res.error, success: null };

  revalidatePath(`/account/orders/${parsed.data.orderNumber}`);
  revalidatePath("/account/after-sales");
  revalidatePath("/admin/operations");
  return {
    error: null,
    success: `Request ${res.requestNumber} booked! Our showroom team will confirm your technician slot.`,
  };
}
