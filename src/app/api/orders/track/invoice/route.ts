import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { normalizeIndianMobile } from "@/lib/checkout/guest-security";
import { getVerifiedInvoiceByOrderAndPhone } from "@/lib/billing/server";
import { generateInvoicePdfBuffer } from "@/lib/billing/pdf-generator";
import { enforceApiRateLimit } from "@/lib/security/rate-limit";

export const maxDuration = 30;

const guestInvoiceSchema = z.object({
  orderNumber: z.string().trim().min(6).max(40),
  phone: z
    .string()
    .trim()
    .refine((v) => normalizeIndianMobile(v) !== null, "Invalid mobile number."),
  invoiceId: z.string().uuid().optional(),
});

/**
 * POST /api/orders/track/invoice
 * Verifies BOTH Order Number AND 10-digit Mobile Number (constant-time) before
 * returning the issued PDF invoice for a guest or customer order.
 * Returns uniform 404 on any mismatch to prevent order/invoice enumeration.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceApiRateLimit(request, {
    scope: "api:orders:track-invoice",
    maxRequests: 15,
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
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const parsed = guestInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  }

  const invoice = await getVerifiedInvoiceByOrderAndPhone({
    orderNumber: parsed.data.orderNumber,
    phone: parsed.data.phone,
    invoiceId: parsed.data.invoiceId,
  });

  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  }

  const pdfBuffer = generateInvoicePdfBuffer(invoice);
  const safeNum = (invoice.invoiceNumber ?? invoice.id.slice(0, 8)).replace(
    /[^A-Za-z0-9_-]/g,
    "-"
  );

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Gonal-${safeNum}.pdf"`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
