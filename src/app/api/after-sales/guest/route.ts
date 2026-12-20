import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import {
  normalizeIndianMobile,
  verifyPhoneMatchConstantTime,
} from "@/lib/checkout/guest-security";
import {
  createReturnRequestServer,
  createServiceRequestServer,
  createWarrantyClaimServer,
} from "@/lib/after-sales/server";
import { enforceApiRateLimit } from "@/lib/security/rate-limit";

const baseAuth = {
  orderNumber: z.string().trim().min(6).max(40),
  phone: z
    .string()
    .trim()
    .refine((v) => normalizeIndianMobile(v) !== null, "Enter valid 10-digit mobile."),
};

const guestAfterSalesSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("return"),
    ...baseAuth,
    orderItemId: z.string().uuid(),
    requestType: z.enum(["return", "replacement"]),
    quantity: z.coerce.number().int().min(1).max(20),
    reasonCode: z.enum([
      "damaged_in_transit",
      "defective_not_working",
      "wrong_item_delivered",
      "missing_parts",
      "other",
    ]),
    description: z.string().trim().min(8).max(1000),
    evidencePaths: z.array(z.string().max(200)).max(4).optional().default([]),
  }),
  z.object({
    action: z.literal("warranty_claim"),
    ...baseAuth,
    warrantyRecordId: z.string().uuid(),
    issueDescription: z.string().trim().min(10).max(1000),
    evidencePaths: z.array(z.string().max(200)).max(4).optional().default([]),
  }),
  z.object({
    action: z.literal("service"),
    ...baseAuth,
    orderItemId: z.string().uuid(),
    requestType: z.enum(["installation", "demo", "service"]),
    preferredDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a preferred date."),
    preferredSlot: z.string().trim().min(2).max(60),
    issueDescription: z.string().trim().max(600).optional().default(""),
  }),
]);

/**
 * POST /api/after-sales/guest
 * Allows verified guest (or registered) customers on `/track-order` to submit
 * Return/Replacement, Warranty Claim, or Installation/Service requests after
 * constant-time Order Number + 10-digit Mobile verification.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceApiRateLimit(request, {
    scope: "api:after-sales:guest",
    maxRequests: 12,
    windowSeconds: 900,
  });
  if (limited) return limited;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Service unavailable." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const parsed = guestAfterSalesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Please check the form fields." },
      { status: 400 }
    );
  }

  const service = createSupabaseServiceClient();
  const { data: order } = await service
    .from("orders")
    .select("id, user_id, customer_phone")
    .ilike("order_number", parsed.data.orderNumber)
    .maybeSingle();

  if (!order || !verifyPhoneMatchConstantTime(parsed.data.phone, order.customer_phone)) {
    return NextResponse.json(
      { error: "Order verification failed. Check your Order Number and Mobile Number." },
      { status: 404 }
    );
  }

  if (parsed.data.action === "return") {
    const safePaths = parsed.data.evidencePaths.filter((p) =>
      p.startsWith(`${order.id}/`)
    );
    const res = await createReturnRequestServer({
      orderId: order.id,
      orderItemId: parsed.data.orderItemId,
      userId: order.user_id,
      requestType: parsed.data.requestType,
      quantity: parsed.data.quantity,
      reasonCode: parsed.data.reasonCode,
      description: parsed.data.description,
      evidencePaths: safePaths,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true, referenceNumber: res.returnNumber });
  }

  if (parsed.data.action === "warranty_claim") {
    // Ensure warranty record belongs to this verified order
    const { data: wr } = await service
      .from("warranty_records")
      .select("id")
      .eq("id", parsed.data.warrantyRecordId)
      .eq("order_id", order.id)
      .maybeSingle();
    if (!wr) {
      return NextResponse.json({ error: "Warranty record not found for this order." }, { status: 404 });
    }
    const safePaths = parsed.data.evidencePaths.filter((p) =>
      p.startsWith(`${order.id}/`)
    );
    const res = await createWarrantyClaimServer({
      warrantyRecordId: wr.id,
      userId: order.user_id,
      issueDescription: parsed.data.issueDescription,
      evidencePaths: safePaths,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true, referenceNumber: res.claimNumber });
  }

  const res = await createServiceRequestServer({
    orderId: order.id,
    orderItemId: parsed.data.orderItemId,
    userId: order.user_id,
    requestType: parsed.data.requestType,
    preferredDate: parsed.data.preferredDate,
    preferredSlot: parsed.data.preferredSlot,
    issueDescription: parsed.data.issueDescription,
  });
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, referenceNumber: res.requestNumber });
}
