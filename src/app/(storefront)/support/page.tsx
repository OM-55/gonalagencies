import type { Metadata } from "next";
import Link from "next/link";
import {
  Clock,
  Headphones,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Truck,
  Wrench,
} from "lucide-react";
import { getPublishedStoreBrandConfig } from "@/lib/theme/server";
import { getCustomerSession } from "@/lib/auth/customer";
import { SupportCentreClient } from "@/components/storefront/support/support-centre-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Showroom & Customer Support — Sakoli",
  description:
    "Raise or track a customer support ticket, get pre-purchase advice, brand installation guidance, manufacturer warranty details, and showroom contact information for Gonal Showroom, Sakoli (near Bhandara, Maharashtra).",
  alternates: { canonical: "/support" },
};

export default async function SupportPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const [brand, customer, params] = await Promise.all([
    getPublishedStoreBrandConfig(),
    getCustomerSession(),
    searchParams,
  ]);
  const initialOrderNumber = params.order?.trim().toUpperCase() ?? "";

  return (
    <div className="mx-auto max-w-[1100px] space-y-10 px-4 py-10 lg:px-6">
      <div className="space-y-2 border-b border-line pb-6">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
          Showroom Assistance
        </p>
        <h1 className="font-display text-3xl font-bold text-ink-primary sm:text-4xl">
          {brand.storeName} Showroom &amp; Support
        </h1>
        <p className="max-w-2xl text-base text-ink-secondary">
          Clear, honest help before and after buying your home appliances.
        </p>
      </div>

      {/* Interactive Online Support Desk (Registered & Guest) */}
      <SupportCentreClient
        initialOrderNumber={initialOrderNumber}
        initialName={customer?.fullName ?? ""}
        initialEmail={customer?.email ?? ""}
      />

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="space-y-4 p-6">
          <h2 className="font-display text-lg font-bold text-ink-primary">
            Showroom Contact Details
          </h2>
          <div className="space-y-3 text-sm text-ink-secondary">
            <p className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" />
              <span>
                {brand.storeAddress ??
                  `Visit our physical ${brand.storeName} electronics showroom for live product inspection and guidance.`}
              </span>
            </p>
            {brand.contactPhone && (
              <p className="flex items-center gap-2.5 font-semibold text-ink-primary">
                <Phone className="h-4 w-4 shrink-0 text-brand-primary" />
                <a href={`tel:${brand.contactPhone}`}>{brand.contactPhone}</a>
              </p>
            )}
            {brand.contactWhatsApp && (
              <p className="flex items-center gap-2.5">
                <MessageCircle className="h-4 w-4 shrink-0 text-brand-primary" />
                <span>WhatsApp: {brand.contactWhatsApp}</span>
              </p>
            )}
            {brand.storeHours && (
              <p className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 shrink-0 text-brand-primary" />
                <span>{brand.storeHours}</span>
              </p>
            )}
          </div>
          <Button asChild variant="outline">
            <Link href="/products">Browse Appliance Catalogue</Link>
          </Button>
        </Card>

        <Card id="warranty" className="space-y-4 p-6">
          <h2 className="font-display text-lg font-bold text-ink-primary">
            Delivery, Installation &amp; Warranty
          </h2>
          <ul className="space-y-3 text-sm text-ink-secondary">
            <li className="flex items-start gap-2.5">
              <Truck className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" />
              <span>
                <strong className="text-ink-primary">Delivery:</strong> Area
                serviceability, charges, and delivery windows are confirmed
                clearly prior to dispatch.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" />
              <span>
                <strong className="text-ink-primary">Installation:</strong> We
                guide you through authorized brand technician installation and
                demo booking for ACs, TVs, and washing machines.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" />
              <span>
                <strong className="text-ink-primary">Warranty:</strong> Official
                manufacturer warranty terms and GST invoice details accompany
                every eligible appliance.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Headphones className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" />
              <span>
                <strong className="text-ink-primary">Assistance:</strong> Speak
                directly with our showroom team if you need post-purchase help.
              </span>
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
