import "server-only";

import type {
  PaymentInitiationResult,
  PaymentIntentInput,
  PaymentOptionPublic,
  PaymentProviderAdapter,
  PaymentVerificationInput,
  PaymentVerificationResult,
} from "../types";

/**
 * Modular Direct UPI adapter (without Razorpay).
 *
 * Security & NPCI compliance:
 * - Disabled by default until explicitly approved and configured via server env
 *   (`GONAL_ENABLE_DIRECT_UPI=true` + `GONAL_UPI_VPA`).
 * - Generates an amount-locked standard `upi://pay` Intent URI tied to the
 *   server-computed total and unique order number.
 * - NEVER marks an order `paid` from frontend callbacks; settlement stays
 *   `pending` until either a Direct PSP Bank S2S status/webhook verification
 *   succeeds or an authorized Owner/Manager confirms the UTR against the bank account.
 */
export class DirectUpiAdapter implements PaymentProviderAdapter {
  readonly id = "upi_manual" as const;
  readonly method = "upi" as const;

  private getMerchantVpa(): string | null {
    const vpa = process.env.GONAL_UPI_VPA?.trim();
    if (!vpa || !/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(vpa)) {
      return null;
    }
    return vpa;
  }

  private getMerchantPayeeName(): string {
    return process.env.GONAL_UPI_PAYEE_NAME?.trim() || "Gonal Agencies";
  }

  isEnabled(): boolean {
    return (
      process.env.GONAL_ENABLE_DIRECT_UPI === "true" &&
      this.getMerchantVpa() !== null
    );
  }

  getPublicOption(): PaymentOptionPublic {
    const enabled = this.isEnabled();
    return {
      id: this.id,
      method: this.method,
      label: "Direct UPI (QR / UPI App)",
      badge: enabled ? "Zero Gateway Fee" : "Coming Soon",
      description: enabled
        ? "Pay directly via any UPI app (PhonePe, GPay, Paytm, BHIM). Order is confirmed after server/bank payment verification."
        : "Direct UPI (PSP Bank / Showroom-Verified QR) is architecturally ready and awaiting merchant VPA / PSP activation approval.",
      enabled,
      disabledReason: enabled
        ? undefined
        : "Online UPI activation pending owner approval. Use Cash on Delivery for now.",
    };
  }

  async createPaymentIntent(
    input: PaymentIntentInput
  ): Promise<PaymentInitiationResult> {
    const vpa = this.getMerchantVpa();
    if (!this.isEnabled() || !vpa) {
      throw new Error("Direct UPI payment option is not enabled.");
    }

    const params = new URLSearchParams({
      pa: vpa,
      pn: this.getMerchantPayeeName(),
      am: input.amountInr.toFixed(2),
      cu: "INR",
      tr: input.orderNumber,
      tn: `Gonal Order ${input.orderNumber}`,
    });

    return {
      provider: this.id,
      initialPaymentStatus: "pending",
      requiresServerVerification: true,
      nextAction: "upi_intent_pending_verification",
      upiIntentUri: `upi://pay?${params.toString()}`,
      instructions:
        "Complete UPI payment using the amount-locked QR/link. Your order stays pending payment verification until confirmed server-side.",
    };
  }

  /**
   * Direct UPI without a bank PSP webhook cannot be verified by frontend claims.
   * Only an authorized Owner/Manager (after checking bank settlement/UTR) or a
   * future signed PSP bank S2S adapter may mark it captured.
   */
  async verifyPayment(
    input: PaymentVerificationInput
  ): Promise<PaymentVerificationResult> {
    if (!input.verifiedByAdminId) {
      return {
        verified: false,
        status: "pending",
        reason:
          "Direct UPI payments require trusted server-side bank/PSP verification or authorized showroom UTR reconciliation.",
      };
    }

    const utr = input.providerReference?.trim();
    if (!utr || utr.length < 6 || utr.length > 64) {
      return {
        verified: false,
        status: "pending",
        reason: "Enter a valid UPI UTR / transaction reference number.",
      };
    }

    return {
      verified: true,
      status: "captured",
      providerPaymentId: utr,
      rawPayload: {
        verifiedByAdminId: input.verifiedByAdminId,
        utr,
        expectedAmountInr: input.expectedAmountInr,
      },
    };
  }

  async verifyWebhookSignature(): Promise<boolean> {
    // Plain UPI Intent has no trusted webhook; PSP bank adapters override this
    // with cryptographic HMAC / RSA signature verification.
    return false;
  }
}
