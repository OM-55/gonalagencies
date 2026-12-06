import "server-only";

import { CashOnDeliveryAdapter } from "./adapters/cod";
import { DirectUpiAdapter } from "./adapters/upi-direct";
import type {
  PaymentOptionPublic,
  PaymentProviderAdapter,
  PaymentProviderId,
} from "./types";

const ADAPTERS: readonly PaymentProviderAdapter[] = [
  new CashOnDeliveryAdapter(),
  new DirectUpiAdapter(),
];

export function listCheckoutPaymentOptions(): PaymentOptionPublic[] {
  return ADAPTERS.map((adapter) => adapter.getPublicOption());
}

export function getPaymentAdapter(
  providerId: string
): PaymentProviderAdapter | null {
  return (
    ADAPTERS.find((adapter) => adapter.id === (providerId as PaymentProviderId)) ??
    null
  );
}

export function getEnabledPaymentAdapter(
  providerId: string
): PaymentProviderAdapter | null {
  const adapter = getPaymentAdapter(providerId);
  if (!adapter || !adapter.isEnabled()) return null;
  return adapter;
}
