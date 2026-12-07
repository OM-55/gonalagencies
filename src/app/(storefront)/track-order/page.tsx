import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { TrackOrderClient } from "@/components/storefront/orders/track-order-client";

export const metadata: Metadata = {
  title: "Track Your Order",
  description:
    "Securely check your Gonal guest or customer appliance order status using your Order Number and Mobile Number.",
  robots: { index: false, follow: false },
};

export default async function TrackOrderPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const params = await searchParams;
  const initialOrderNumber = params.order?.trim().toUpperCase() ?? "";

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:py-12 lg:px-6">
      <div className="space-y-2 border-b border-line pb-5">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs text-ink-secondary"
        >
          <Link href="/" className="hover:text-brand-primary">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="font-semibold text-ink-primary">Track Order</span>
        </nav>

        <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
          Secure Guest &amp; Customer Tracking
        </p>
        <h1 className="font-display text-3xl font-bold text-ink-primary">
          Track Your Order
        </h1>
        <p className="max-w-2xl text-sm text-ink-secondary">
          Enter your Gonal Order Number and the 10-digit mobile number used at
          checkout to view live delivery updates, payment status, and itemized
          receipt details — no account sign-in needed.
        </p>
      </div>

      <TrackOrderClient initialOrderNumber={initialOrderNumber} />
    </div>
  );
}
