import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getCustomerSession } from "@/lib/auth/customer";
import { normalizeIndianMobile } from "@/lib/checkout/guest-security";
import { createSupportTicketServer } from "@/lib/support/server";
import { enforceApiRateLimit } from "@/lib/security/rate-limit";

const createTicketSchema = z.object({
  customerName: z.string().trim().min(2, "Enter your name.").max(120),
  customerPhone: z
    .string()
    .trim()
    .refine(
      (v) => normalizeIndianMobile(v) !== null,
      "Enter a valid 10-digit Indian mobile number."
    ),
  customerEmail: z
    .string()
    .trim()
    .email("Enter a valid email address.")
    .optional()
    .or(z.literal("")),
  orderNumber: z.string().trim().max(40).optional().default(""),
  category: z.enum([
    "order_issue",
    "delivery_issue",
    "product_issue",
    "warranty",
    "installation",
    "return_replacement",
    "payment",
    "other",
  ]),
  subject: z
    .string()
    .trim()
    .min(4, "Enter a short subject (at least 4 characters).")
    .max(160),
  message: z
    .string()
    .trim()
    .min(10, "Describe your issue in at least 10 characters.")
    .max(2000),
});

/**
 * POST /api/support/tickets
 * Creates a support ticket for either a signed-in Customer or a Guest.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceApiRateLimit(request, {
    scope: "api:support:tickets",
    maxRequests: 10,
    windowSeconds: 900,
  });
  if (limited) return limited;

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Support system is temporarily unavailable." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = createTicketSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Please check your details." },
      { status: 400 }
    );
  }

  const customer = await getCustomerSession();

  const res = await createSupportTicketServer({
    userId: customer?.userId ?? null,
    customerName: parsed.data.customerName,
    customerPhone: parsed.data.customerPhone,
    customerEmail: parsed.data.customerEmail || customer?.email || null,
    orderNumber: parsed.data.orderNumber || null,
    category: parsed.data.category,
    subject: parsed.data.subject,
    message: parsed.data.message,
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 400 });
  }

  return NextResponse.json(
    { ok: true, ticketNumber: res.ticketNumber },
    { status: 201 }
  );
}
