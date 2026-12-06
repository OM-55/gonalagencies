import "server-only";

import type {
  PaymentInitiationResult,
  PaymentIntentInput,
  PaymentOptionPublic,
  PaymentProviderAdapter,
  PaymentVerificationInput,
  PaymentVerificationResult,
} from "../types";

export class CashOnDeliveryAdapter implements PaymentProviderAdapter {
  readonly id = "cod" as const;
  readonly method = "cod" as const;

  isEnabled(): boolean {
    return true;
  }

  getPublicOption(): PaymentOptionPublic {
    return {
      id: this.id,
      method: this.method,
      label: "Cash on Delivery (Pay at Doorstep)",
      badge: "Recommended",
      description:
        "Pay by cash or showroom UPI QR when your appliance is delivered and inspected at your home.",
      enabled: true,
    };
  }

  async createPaymentIntent(
    input: PaymentIntentInput
  ): Promise<PaymentInitiationResult> {
    return {
      provider: this.id,
      initialPaymentStatus: "unpaid",
      requiresServerVerification: false,
      nextAction: "none",
      instructions: `Pay ₹${input.amountInr.toLocaleString("en-IN")} on delivery for order ${input.orderNumber}.`,
    };
  }

  /**
   * COD orders are only marked captured/paid when an authorized showroom
   * owner/manager explicitly records payment collection in the Admin Panel.
   */
  async verifyPayment(
    input: PaymentVerificationInput
  ): Promise<PaymentVerificationResult> {
    if (!input.verifiedByAdminId) {
      return {
        verified: false,
        status: "pending",
        reason:
          "Cash on Delivery payment can only be marked paid by authorized showroom staff after collection.",
      };
    }

    return {
      verified: true,
      status: "captured",
      providerPaymentId:
        input.providerReference?.trim() || `COD-${input.orderNumber}`,
      rawPayload: {
        verifiedByAdminId: input.verifiedByAdminId,
        expectedAmountInr: input.expectedAmountInr,
      },
    };
  }

  async verifyWebhookSignature(): Promise<boolean> {
    return false;
  }
}
