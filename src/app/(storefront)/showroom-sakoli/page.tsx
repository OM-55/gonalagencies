import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Store,
  Truck,
} from "lucide-react";
import { getPublicCategories } from "@/lib/catalog/server";
import { getPublicDeliveryConfig } from "@/lib/delivery/server";
import {
  buildHomepageJsonLd,
  getCanonicalSiteUrl,
  serializeJsonLd,
  toAbsoluteUrl,
} from "@/lib/seo/metadata";
import { getPublishedStoreBrandConfig } from "@/lib/theme/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatINR } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Gonal Showroom in Sakoli — Delivery Across Bhandara & Nagpur",
  description:
    "Visit Gonal home appliances & electronics showroom in Sakoli (near Bhandara, Maharashtra). Shop refrigerators, washing machines, air conditioners, TVs, fans & coolers with Free Showroom Pickup and local delivery across Sakoli, Bhandara, Nagpur & nearby areas.",
  alternates: {
    canonical: "/showroom-sakoli",
  },
  openGraph: {
    type: "website",
    url: toAbsoluteUrl("/showroom-sakoli"),
    title: "Gonal Showroom in Sakoli — Delivery Across Bhandara & Nagpur",
    description:
      "Home appliances & electronics showroom in Sakoli, Maharashtra. Free showroom pickup and delivery coverage across Sakoli, Bhandara, Nagpur & nearby areas.",
  },
};

export default async function SakoliShowroomPage() {
  const [brand, categories, deliveryConfig] = await Promise.all([
    getPublishedStoreBrandConfig(),
    getPublicCategories(),
    getPublicDeliveryConfig(),
  ]);

  const activeCategories = categories.filter((c) => c.isActive);
  const siteUrl = getCanonicalSiteUrl();
  const baseGraph = buildHomepageJsonLd(brand);
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      ...(Array.isArray(baseGraph["@graph"]) ? baseGraph["@graph"] : []),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
          {
            "@type": "ListItem",
            position: 2,
            name: "Sakoli Showroom & Delivery Areas",
            item: `${siteUrl}/showroom-sakoli`,
          },
        ],
      },
    ],
  };

  return (
    <div className="mx-auto max-w-[1160px] space-y-10 px-4 py-8 sm:py-12 lg:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
      />

      {/* Header */}
      <header className="space-y-3 border-b border-line pb-7">
        <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-primary">
          <span className="inline-block h-[2px] w-5 rounded-full bg-brand-accent" />
          <span>Sakoli · Bhandara · Nagpur, Maharashtra</span>
        </p>
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.025em] text-ink-primary sm:text-4xl">
          {brand.storeName} Showroom in Sakoli &amp; Local Delivery Coverage
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-ink-secondary sm:text-base">
          {brand.storeName} is a local home appliances and electronics showroom
          in <strong>Sakoli, near Bhandara, Maharashtra</strong>. Browse genuine
          refrigerators, washing machines, air conditioners, Smart LED TVs,
          ceiling fans, table fans, and air coolers online, collect for free at
          our Sakoli showroom, or order delivery across Sakoli, Bhandara,
          Nagpur, and nearby areas.
        </p>
        <div className="flex flex-wrap gap-2.5 pt-2">
          <Button asChild variant="accent">
            <Link href="/products">
              <span>Browse All Appliances</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/support">Contact &amp; Warranty Help</Link>
          </Button>
        </div>
      </header>

      {/* Showroom Pickup + Delivery Coverage */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="space-y-4 p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-ink-primary">
              <Store className="h-5 w-5 text-brand-primary" aria-hidden="true" />
              <span>Free Sakoli Showroom Pickup</span>
            </h2>
            {deliveryConfig.settings.storePickupEnabled && (
              <Badge variant="success">FREE (₹0)</Badge>
            )}
          </div>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Order online as a guest or registered customer and choose{" "}
            <strong className="text-ink-primary">Free Showroom Pickup</strong>{" "}
            at checkout. We pack your appliance and confirm when it is ready for
            collection at our Sakoli showroom.
          </p>
          <div className="space-y-2.5 border-t border-line pt-4 text-sm text-ink-secondary">
            <p className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" />
              <span>
                {brand.storeAddress ||
                  "Gonal Showroom, Sakoli (near Bhandara), Maharashtra, India"}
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
        </Card>

        <Card className="space-y-4 p-6">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-ink-primary">
            <Truck className="h-5 w-5 text-brand-primary" aria-hidden="true" />
            <span>Delivery Coverage &amp; Charges</span>
          </h2>
          <p className="text-sm leading-relaxed text-ink-secondary">
            We coordinate home delivery across{" "}
            <strong className="text-ink-primary">
              Sakoli, Bhandara, Nagpur, and nearby towns
            </strong>{" "}
            with transparent delivery charges shown before order confirmation.
            You can check your exact 6-digit PIN code on any product page or at
            checkout.
          </p>

          {deliveryConfig.zones.length > 0 ? (
            <div className="space-y-2 border-t border-line pt-3">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                Active Configured Delivery Areas
              </p>
              <div className="divide-y divide-line text-sm">
                {deliveryConfig.zones.map((z) => (
                  <div
                    key={z.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="font-semibold text-ink-primary">{z.name}</p>
                      <p className="text-xs text-ink-secondary">
                        ETA: {z.etaLabel}
                        {z.pincodes.length > 0
                          ? ` · ${z.pincodes.length} PIN code${z.pincodes.length === 1 ? "" : "s"} active`
                          : ""}
                      </p>
                    </div>
                    <span className="price-numeric text-xs font-bold text-ink-primary">
                      {z.deliveryFee === 0 ? "FREE" : formatINR(z.deliveryFee)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2 rounded-token-md border border-line bg-subtle/40 p-3.5 text-xs text-ink-secondary">
              <p className="font-semibold text-ink-primary">
                Delivery confirmation for your PIN code
              </p>
              <p>
                Delivery charges for Sakoli, Bhandara, Nagpur and surrounding
                areas are confirmed clearly based on local transport rates, or
                you can pick up free (₹0) at our Sakoli showroom.
              </p>
            </div>
          )}
        </Card>
      </div>

      {/* Appliance Categories Available */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-bold text-ink-primary">
            Appliances Available at {brand.storeName}
          </h2>
          <p className="text-sm text-ink-secondary">
            Explore genuine home appliances backed by official manufacturer
            warranty and transparent INR pricing.
          </p>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {activeCategories.map((cat) => (
            <Link
              key={cat.id}
              href={`/categories/${cat.slug}`}
              className="group flex flex-col justify-between rounded-token-lg border border-line bg-surface p-5 transition-colors hover:border-brand-primary"
            >
              <div className="space-y-1.5">
                <h3 className="font-display text-base font-bold text-ink-primary group-hover:text-brand-primary">
                  {cat.name}
                </h3>
                {cat.tagline && (
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    {cat.tagline}
                  </p>
                )}
              </div>
              <p className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-brand-primary">
                <span>View {cat.name}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Why Buy Locally */}
      <Card className="grid gap-4 p-6 sm:grid-cols-3">
        {[
          {
            title: "Genuine Brand Warranty",
            body: "Every eligible appliance comes with official brand warranty terms and GST invoice support.",
          },
          {
            title: "Real Showroom Stock",
            body: "Online stock stays synced with our Sakoli showroom floor so you see honest availability.",
          },
          {
            title: "Cash on Delivery & Pickup",
            body: "Order with Cash on Delivery for serviceable areas or Free Showroom Pickup in Sakoli.",
          },
        ].map((item) => (
          <div key={item.title} className="space-y-1.5">
            <p className="flex items-center gap-2 font-display text-sm font-bold text-ink-primary">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-status-success" />
              <span>{item.title}</span>
            </p>
            <p className="text-xs leading-relaxed text-ink-secondary">
              {item.body}
            </p>
          </div>
        ))}
      </Card>

      <div className="flex items-center gap-2 text-xs text-ink-secondary">
        <ShieldCheck className="h-4 w-4 shrink-0 text-brand-primary" />
        <span>
          Need help choosing the right capacity or tonnage for your home?{" "}
          <Link
            href="/support"
            className="font-semibold text-brand-primary hover:underline"
          >
            Reach our Sakoli showroom team →
          </Link>
        </span>
      </div>
    </div>
  );
}
