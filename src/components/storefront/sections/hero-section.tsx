import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ShieldCheck, Store, Truck } from "lucide-react";
import type {
  CategoryNavItem,
  HomepageBannerConfig,
  StoreBrandConfig,
} from "@/lib/config/store";
import { Button } from "@/components/ui/button";

export function HeroSection({
  banner,
  brand,
  categories,
}: {
  banner: HomepageBannerConfig;
  brand: StoreBrandConfig;
  categories: readonly CategoryNavItem[];
}) {
  const quickLinks = categories.filter((c) => c.isActive).slice(0, 4);

  return (
    <section
      aria-label={`${brand.storeName} featured introduction`}
      className="border-b border-line bg-surface"
    >
      <div className="mx-auto grid max-w-[1360px] items-center gap-8 px-4 py-7 sm:py-10 lg:grid-cols-12 lg:gap-12 lg:px-6 lg:py-14">
        {/* Editorial Visual — Shown prominently on mobile and wide on desktop */}
        <div className="order-1 lg:order-2 lg:col-span-7">
          <div className="relative overflow-hidden rounded-token-lg border border-line bg-product-stage shadow-sm">
            <div className="relative aspect-[16/10] w-full sm:aspect-[16/9]">
              {banner.desktopImageUrl && (
                <Image
                  src={banner.desktopImageUrl}
                  alt={`${brand.storeName} home appliances showroom showcase`}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 58vw"
                  className="object-cover"
                />
              )}
            </div>

            {/* Clean Quick-Category Strip anchored cleanly on high-contrast surface */}
            {quickLinks.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur-sm">
                <span className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  Popular Departments
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {quickLinks.map((cat) => (
                    <Link
                      key={cat.id}
                      href={`/categories/${cat.slug}`}
                      className="rounded-full border border-line bg-canvas px-3 py-1 text-xs font-semibold text-ink-primary transition-colors hover:border-brand-primary hover:text-brand-primary"
                    >
                      {cat.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Editorial Copy & CTAs */}
        <div className="order-2 space-y-6 lg:order-1 lg:col-span-5">
          <div className="space-y-4">
            {banner.eyebrow && (
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
                <span
                  className="inline-block h-1.5 w-6 rounded-full bg-brand-accent"
                  aria-hidden="true"
                />
                <span>{banner.eyebrow}</span>
              </p>
            )}

            <h1 className="font-display text-3xl font-bold leading-[1.12] tracking-tight text-ink-primary sm:text-4xl lg:text-[44px]">
              {banner.headline}
            </h1>

            {banner.subheadline && (
              <p className="max-w-xl text-base leading-relaxed text-ink-secondary sm:text-[17px]">
                {banner.subheadline}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {banner.primaryCtaLabel && banner.primaryCtaHref && (
              <Button asChild size="lg" variant="accent">
                <Link href={banner.primaryCtaHref}>
                  <span>{banner.primaryCtaLabel}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            )}
            {banner.secondaryCtaLabel && banner.secondaryCtaHref && (
              <Button asChild size="lg" variant="outline">
                <Link href={banner.secondaryCtaHref}>
                  <span>{banner.secondaryCtaLabel}</span>
                </Link>
              </Button>
            )}
          </div>

          {/* Grounded Editorial Reassurance Strip */}
          <dl className="grid grid-cols-3 gap-3 border-t border-line pt-5">
            <div className="space-y-1">
              <dt className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                <Store
                  className="h-3.5 w-3.5 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <span>Real Showroom</span>
              </dt>
              <dd className="text-xs leading-snug text-ink-secondary">
                Trusted local store
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                <ShieldCheck
                  className="h-3.5 w-3.5 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <span>Brand Warranty</span>
              </dt>
              <dd className="text-xs leading-snug text-ink-secondary">
                Manufacturer backed
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                <Truck
                  className="h-3.5 w-3.5 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <span>Clear Delivery</span>
              </dt>
              <dd className="text-xs leading-snug text-ink-secondary">
                Guided setup support
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
