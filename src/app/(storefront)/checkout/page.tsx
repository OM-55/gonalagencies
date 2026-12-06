import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireCustomerSession } from "@/lib/auth/customer";
import { getCustomerAccountData } from "@/lib/account/server";
import { validateCustomerCartForCheckout } from "@/lib/checkout/server";
import { listCheckoutPaymentOptions } from "@/lib/payments/registry";
import { CheckoutClient } from "@/components/storefront/checkout/checkout-client";

export const metadata: Metadata = {
  title: "Checkout",
  description:
    "Confirm your delivery address, payment method, and server-verified appliance order summary.",
  robots: { index: false, follow: false },
};

export default async function CheckoutPage() {
  const session = await requireCustomerSession("/checkout");
  const [account, validation] = await Promise.all([
    getCustomerAccountData(session),
    validateCustomerCartForCheckout(session.userId),
  ]);
  const paymentOptions = listCheckoutPaymentOptions();

  return (
    <div className="mx-auto max-w-[1360px] space-y-6 px-4 py-8 sm:py-10 lg:px-6">
      <div className="space-y-2 border-b border-line pb-5">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs text-ink-secondary"
        >
          <Link href="/" className="hover:text-brand-primary">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <Link href="/cart" className="hover:text-brand-primary">
            Cart
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="font-semibold text-ink-primary">Checkout</span>
        </nav>

        <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
          Secure Order Placement
        </p>
        <h1 className="font-display text-3xl font-bold text-ink-primary">
          Checkout
        </h1>
      </div>

      <CheckoutClient
        customerName={account.profile.fullName}
        customerPhone={account.profile.phone}
        initialAddresses={account.addresses}
        initialValidation={validation}
        paymentOptions={paymentOptions}
      />
    </div>
  );
}
