export type PaymentMethodCode = "cod" | "upi";

export type PaymentProviderId = "cod" | "upi_manual" | "upi_psp";

export interface PaymentOptionPublic {
  id: PaymentProviderId;
  method: PaymentMethodCode;
  label: string;
  badge: string;
  description: string;
  enabled: boolean;
  disabledReason?: string;
}

export interface PaymentIntentInput {
  orderId: string;
  orderNumber: string;
  amountInr: number;
  customerName: string;
  customerPhone: string;
}

export interface PaymentInitiationResult {
  provider: PaymentProviderId;
  initialPaymentStatus: "unpaid" | "pending";
  requiresServerVerification: boolean;
  nextAction: "none" | "upi_intent_pending_verification";
  upiIntentUri?: string;
  instructions: string;
}

export interface PaymentVerificationInput {
  orderId: string;
  orderNumber: string;
  expectedAmountInr: number;
  providerReference?: string;
  verifiedByAdminId?: string;
}

export interface PaymentVerificationResult {
  verified: boolean;
  status: "captured" | "pending" | "failed";
  providerPaymentId?: string;
  reason?: string;
  rawPayload?: Record<string, unknown>;
}

/**
 * Provider-independent payment adapter contract.
 * Security rule: No adapter may mark an order paid from unverified client input.
 */
export interface PaymentProviderAdapter {
  readonly id: PaymentProviderId;
  readonly method: PaymentMethodCode;
  isEnabled(): boolean;
  getPublicOption(): PaymentOptionPublic;
  createPaymentIntent(
    input: PaymentIntentInput
  ): Promise<PaymentInitiationResult>;
  verifyPayment(
    input: PaymentVerificationInput
  ): Promise<PaymentVerificationResult>;
  verifyWebhookSignature(rawBody: string, headers: Headers): Promise<boolean>;
}
