import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getCustomerSession } from "@/lib/auth/customer";
import { getCustomerAccountData } from "@/lib/account/server";
import { validateCustomerCartForCheckout } from "@/lib/checkout/server";
import { listCheckoutPaymentOptions } from "@/lib/payments/registry";
import { CheckoutClient } from "@/components/storefront/checkout/checkout-client";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = {
  title: "Checkout",
  description:
    "Complete your appliance order as a guest or signed-in customer with server-verified pricing and stock.",
  robots: { index: false, follow: false },
};

export default async function CheckoutPage() {
  const session = await getCustomerSession();
  const paymentOptions = listCheckoutPaymentOptions();

  if (session) {
    const account = await getCustomerAccountData(session);
    const defaultAddr =
      account.addresses.find((a) => a.isDefault) ?? account.addresses[0] ?? null;
    const validation = await validateCustomerCartForCheckout(session.userId, {
      fulfillmentType: "delivery",
      pincode: defaultAddr?.pincode ?? null,
    });

    return (
      <div className="mx-auto max-w-[1360px] space-y-6 px-3.5 py-5 sm:px-4 sm:py-9 lg:px-6">
        <div className="space-y-2 border-b border-line pb-5">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs text-ink-secondary"
          >
            <Link href="/" className="hover:text-brand-primary">
              Home
            </Link>
            <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
            <Link href="/cart" className="hover:text-brand-primary">
              Cart
            </Link>
            <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
            <span className="font-semibold text-ink-primary">Checkout</span>
          </nav>

          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-primary">
            <span className="inline-block h-[2px] w-5 rounded-full bg-brand-accent" />
            <span>Secure Order Placement</span>
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-extrabold tracking-[-0.025em] text-ink-primary sm:text-3xl">
              Checkout
            </h1>
            <Badge variant="success">Signed-In Account</Badge>
          </div>
        </div>

        <CheckoutClient
          isGuest={false}
          customerName={account.profile.fullName}
          customerPhone={account.profile.phone}
          initialWhatsappOptIn={account.profile.whatsappOptIn}
          initialEmailOptIn={account.profile.emailOptIn}
          initialAddresses={account.addresses}
          initialValidation={validation}
          paymentOptions={paymentOptions}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1360px] space-y-6 px-3.5 py-5 sm:px-4 sm:py-9 lg:px-6">
      <div className="space-y-2 border-b border-line pb-5">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs text-ink-secondary"
        >
          <Link href="/" className="hover:text-brand-primary">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
          <Link href="/cart" className="hover:text-brand-primary">
            Cart
          </Link>
          <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
          <span className="font-semibold text-ink-primary">Checkout</span>
        </nav>

        <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-primary">
          <span className="inline-block h-[2px] w-5 rounded-full bg-brand-accent" />
          <span>Fast Guest Checkout</span>
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-extrabold tracking-[-0.025em] text-ink-primary sm:text-3xl">
            Checkout
          </h1>
          <Badge variant="primary">Guest Checkout · No Login Required</Badge>
        </div>
      </div>

      <CheckoutClient
        isGuest={true}
        customerName={null}
        customerPhone={null}
        initialAddresses={[]}
        initialValidation={null}
        paymentOptions={paymentOptions}
      />
    </div>
  );
}
