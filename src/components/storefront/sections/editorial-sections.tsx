import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  Headphones,
  MapPin,
  Phone,
  ShieldCheck,
  Store,
  Truck,
  Wrench,
} from "lucide-react";
import type {
  BrandShowcaseItem,
  SeasonalPromoItem,
  StoreBrandConfig,
} from "@/lib/config/store";
import { Button } from "@/components/ui/button";

/**
 * Section 4: Special Offers
 * High-contrast inverted brand-primary editorial showcase band.
 * Zero invented discounts — highlights genuine showroom transparency and value.
 */
export function SpecialOffersSection({
  storeName,
}: {
  storeName: string;
}) {
  return (
    <section
      id="special-offers"
      aria-labelledby="special-offers-heading"
      className="bg-brand-primary text-brand-primary-fg"
    >
      <div className="mx-auto grid max-w-[1360px] items-center gap-6 px-4 py-9 sm:py-14 lg:grid-cols-12 lg:gap-12 lg:px-6">
        <div className="space-y-5 lg:col-span-6">
          <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] opacity-85">
            <span
              className="inline-block h-1.5 w-6 rounded-full bg-brand-accent"
              aria-hidden="true"
            />
            <span>Special Offers &amp; Showroom Value</span>
          </p>
          <h2
            id="special-offers-heading"
            className="font-display text-2xl font-bold leading-tight sm:text-3xl lg:text-4xl"
          >
            Honest pricing on essential home appliances, all year round.
          </h2>
          <p className="max-w-xl text-base leading-relaxed opacity-90">
            Whether you are upgrading a single cooling appliance or setting up a
            new family home, {storeName} brings clear showroom pricing,
            transparent specifications, and seasonal campaign updates straight to
            your phone.
          </p>

          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
            <div className="rounded-token-md border border-current/20 bg-current/5 p-3.5">
              <p className="font-display text-sm font-bold">
                Clear Specification Labels
              </p>
              <p className="mt-1 text-xs leading-relaxed opacity-85">
                Compare capacity, cooling type, and power usage without confusing jargon.
              </p>
            </div>
            <div className="rounded-token-md border border-current/20 bg-current/5 p-3.5">
              <p className="font-display text-sm font-bold">
                Direct Showroom Guidance
              </p>
              <p className="mt-1 text-xs leading-relaxed opacity-85">
                Talk to our store team before buying so you choose the right model for your home.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            <Button asChild size="lg" variant="accent" className="w-full sm:w-auto">
              <Link href="/products">
                <span>Explore Appliance Range</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Link
              href="/support"
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-token-md border border-current/35 px-5 text-sm font-semibold transition-colors hover:bg-current/10 sm:w-auto"
            >
              Visit or Contact Showroom
            </Link>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-token-lg border border-current/20 shadow-lg">
            <Image
              src="/images/feature-showcase.jpg"
              alt="Modern kitchen and utility appliances including brushed stainless refrigerator and washing machine"
              fill
              sizes="(max-width: 1024px) 100vw, 48vw"
              className="object-cover"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Section 6: Shop by Brand
 * Architectural hairline-divided brand directory.
 * Admin-managed brand logos & names drop cleanly into each tile without implying unverified authorization.
 */
export function BrandShowcaseSection({
  brands,
  storeName,
}: {
  brands: readonly BrandShowcaseItem[];
  storeName: string;
}) {
  const activeBrands = brands.filter((b) => b.isActive);
  if (activeBrands.length === 0) return null;

  return (
    <section
      id="brands"
      aria-labelledby="brands-heading"
      className="mx-auto max-w-[1360px] space-y-6 px-4 lg:px-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
            Multi-Brand Electronics Retail
          </p>
          <h2
            id="brands-heading"
            className="font-display text-2xl font-bold text-ink-primary sm:text-3xl"
          >
            Shop by Brand
          </h2>
        </div>
        <p className="max-w-md text-sm text-ink-secondary">
          Independent multi-brand selection curated by {storeName}. All brand
          names and trademarks belong to their respective owners.
        </p>
      </div>

      {/* Sharp architectural hairline grid — visually distinct from rounded product cards */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-token-lg border border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
        {activeBrands.map((brandItem) => (
          <Link
            key={brandItem.id}
            href={`/search?q=${encodeURIComponent(brandItem.name)}`}
            className="group flex flex-col justify-between gap-4 bg-surface p-5 transition-colors duration-150 hover:bg-subtle"
          >
            <div className="flex items-center justify-between gap-2">
              {brandItem.logoUrl ? (
                <div className="relative h-10 w-24">
                  <Image
                    src={brandItem.logoUrl}
                    alt={brandItem.name}
                    fill
                    sizes="96px"
                    className="object-contain object-left"
                  />
                </div>
              ) : (
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-token-sm border border-line bg-canvas font-display text-sm font-bold tracking-wider text-brand-primary transition-colors group-hover:border-brand-primary group-hover:bg-brand-primary group-hover:text-brand-primary-fg">
                  {brandItem.monogram}
                </span>
              )}
              <ArrowUpRight
                className="h-4 w-4 text-ink-secondary transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand-primary"
                aria-hidden="true"
              />
            </div>

            <div className="space-y-0.5">
              <h3 className="font-display text-sm font-bold text-ink-primary group-hover:text-brand-primary">
                {brandItem.name}
              </h3>
              <p className="text-xs leading-snug text-ink-secondary">
                {brandItem.categoryFocus}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

/**
 * Section 8: Seasonal Promotions
 * 2-up Editorial Magazine Campaign Cards with large interior photography and crisp high-contrast copy panels.
 */
export function SeasonalPromotionsSection({
  promos,
}: {
  promos: readonly SeasonalPromoItem[];
}) {
  const activePromos = promos.filter((p) => p.isActive);
  if (activePromos.length === 0) return null;

  return (
    <section
      id="seasonal-promotions"
      aria-labelledby="seasonal-heading"
      className="mx-auto max-w-[1360px] space-y-6 px-4 lg:px-6"
    >
      <div className="space-y-1">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
          Seasonal Collections
        </p>
        <h2
          id="seasonal-heading"
          className="font-display text-2xl font-bold text-ink-primary sm:text-3xl"
        >
          Curated for Every Season
        </h2>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {activePromos.map((promo) => (
          <article
            key={promo.id}
            className="group flex flex-col overflow-hidden rounded-token-lg border border-line bg-surface transition-shadow duration-200 hover:shadow-md"
          >
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-subtle">
              <Image
                src={promo.imageUrl}
                alt={promo.imageAlt}
                fill
                sizes="(max-width: 768px) 100vw, 48vw"
                className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
            </div>
            <div className="flex flex-1 flex-col justify-between gap-4 p-6">
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-brand-primary">
                  {promo.eyebrow}
                </p>
                <h3 className="font-display text-xl font-bold leading-snug text-ink-primary sm:text-2xl">
                  {promo.title}
                </h3>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  {promo.description}
                </p>
              </div>
              <div>
                <Link
                  href={promo.ctaHref}
                  className="inline-flex min-h-[40px] items-center gap-2 text-sm font-bold text-brand-primary transition-colors hover:text-brand-accent"
                >
                  <span>{promo.ctaLabel}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

/**
 * Section 9: Why Shop at Gonal?
 * Refined Showroom Trust & Verified Store Information Band.
 * Covers physical showroom, contact, delivery, installation, warranty, and assistance truthfully.
 */
export function WhyGonalSection({ brand }: { brand: StoreBrandConfig }) {
  const trustPoints = [
    {
      icon: Store,
      title: "Physical Showroom Presence",
      detail:
        brand.storeAddress ??
        `Backed by our real neighbourhood ${brand.storeName} electronics showroom you can visit in person.`,
    },
    {
      icon: Phone,
      title: "Direct Contact & Guidance",
      detail:
        brand.contactPhone
          ? `Speak directly with our store staff at ${brand.contactPhone} for clear product advice.`
          : "Reach our showroom team directly for straightforward help choosing capacities and models.",
    },
    {
      icon: Truck,
      title: "Clear Delivery Information",
      detail:
        "Delivery availability, charges, and expected timelines are shared transparently before you confirm.",
    },
    {
      icon: Wrench,
      title: "Installation Support Guidance",
      detail:
        "We guide you on manufacturer-arranged installation steps and demo scheduling for large appliances.",
    },
    {
      icon: ShieldCheck,
      title: "Manufacturer Warranty Info",
      detail:
        "Warranty coverage and brand service details are clearly provided with every invoice.",
    },
    {
      icon: Headphones,
      title: "Post-Purchase Assistance",
      detail:
        "Real local support from people who know your purchase—helpful for first-time online buyers.",
    },
  ] as const;

  return (
    <section
      id="why-gonal"
      aria-labelledby="why-gonal-heading"
      className="border-t border-line bg-subtle/60 py-9 md:py-14"
    >
      <div className="mx-auto grid max-w-[1360px] gap-6 px-4 sm:gap-10 lg:grid-cols-12 lg:gap-12 lg:px-6">
        {/* Left Editorial Column */}
        <div className="space-y-5 lg:col-span-4">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
            Showroom Confidence
          </p>
          <h2
            id="why-gonal-heading"
            className="font-display text-2xl font-bold leading-tight text-ink-primary sm:text-3xl"
          >
            Why shop at {brand.storeName}?
          </h2>
          <p className="text-sm leading-relaxed text-ink-secondary sm:text-base">
            Buying a refrigerator, air conditioner, or washing machine is an
            important family decision. We combine the convenience of online
            browsing with the accountability of a real local electronics store.
          </p>

          {(brand.storeAddress || brand.contactPhone || brand.storeHours) && (
            <div className="space-y-2.5 rounded-token-lg border border-line bg-surface p-4 text-sm text-ink-secondary">
              {brand.storeAddress && (
                <p className="flex items-start gap-2.5">
                  <MapPin
                    className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary"
                    aria-hidden="true"
                  />
                  <span>{brand.storeAddress}</span>
                </p>
              )}
              {brand.contactPhone && (
                <p className="flex items-center gap-2.5 font-semibold text-ink-primary">
                  <Phone
                    className="h-4 w-4 shrink-0 text-brand-primary"
                    aria-hidden="true"
                  />
                  <span>{brand.contactPhone}</span>
                </p>
              )}
              {brand.storeHours && (
                <p className="flex items-center gap-2.5">
                  <Clock
                    className="h-4 w-4 shrink-0 text-brand-primary"
                    aria-hidden="true"
                  />
                  <span>{brand.storeHours}</span>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Right Clean 2x3 Hairline Trust Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
          {trustPoints.map((point) => {
            const Icon = point.icon;
            return (
              <div
                key={point.title}
                className="flex items-start gap-3.5 rounded-token-lg border border-line bg-surface p-5"
              >
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-token-md bg-subtle text-brand-primary">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="space-y-1">
                  <h3 className="font-display text-sm font-bold text-ink-primary sm:text-base">
                    {point.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-ink-secondary sm:text-sm">
                    {point.detail}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
