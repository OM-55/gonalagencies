import { NextResponse, type NextRequest } from "next/server";
import { getPaymentAdapter } from "@/lib/payments/registry";

/**
 * Provider-independent webhook entry point for future signed PSP Bank / UPI
 * or Payment Gateway settlement notifications.
 *
 * Security:
 * - Always reads raw request body and verifies cryptographic signature BEFORE
 *   processing any order state change.
 * - Rejects unconfigured/offline providers cleanly (501) and invalid signatures (401).
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider } = await context.params;
  const adapter = getPaymentAdapter(provider);

  if (!adapter || !adapter.isEnabled()) {
    return NextResponse.json(
      { error: `Payment provider "${provider}" is not active.` },
      { status: 501 }
    );
  }

  const rawBody = await request.text();
  const signatureValid = await adapter.verifyWebhookSignature(
    rawBody,
    request.headers
  );

  if (!signatureValid) {
    return NextResponse.json(
      { error: "Invalid or unsupported payment webhook signature." },
      { status: 401 }
    );
  }

  return NextResponse.json({ received: true });
}
