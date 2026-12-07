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
  const quickLinks = categories.filter((c) => c.isActive).slice(0, 5);

  return (
    <section
      aria-label={`${brand.storeName} featured introduction`}
      className="border-b border-line bg-surface"
    >
      <div className="mx-auto grid max-w-[1360px] items-center gap-6 px-4 py-6 sm:py-10 lg:grid-cols-12 lg:gap-12 lg:px-6 lg:py-14">
        {/* Editorial Copy & CTAs — FIRST on mobile so headline & CTAs sit cleanly above the fold */}
        <div className="order-1 space-y-4 sm:space-y-6 lg:col-span-5">
          <div className="space-y-3 sm:space-y-4">
            {banner.eyebrow && (
              <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-primary sm:text-xs">
                <span
                  className="inline-block h-1.5 w-5 rounded-full bg-brand-accent sm:w-6"
                  aria-hidden="true"
                />
                <span>{banner.eyebrow}</span>
              </p>
            )}

            <h1 className="font-display text-[26px] font-bold leading-[1.15] tracking-tight text-ink-primary sm:text-4xl lg:text-[44px]">
              {banner.headline}
            </h1>

            {banner.subheadline && (
              <p className="max-w-xl text-sm leading-relaxed text-ink-secondary sm:text-base lg:text-[17px]">
                {banner.subheadline}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
            {banner.primaryCtaLabel && banner.primaryCtaHref && (
              <Button asChild size="lg" variant="accent" className="w-full px-4 sm:w-auto sm:px-6">
                <Link href={banner.primaryCtaHref}>
                  <span className="truncate">{banner.primaryCtaLabel}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Link>
              </Button>
            )}
            {banner.secondaryCtaLabel && banner.secondaryCtaHref && (
              <Button asChild size="lg" variant="outline" className="w-full px-4 sm:w-auto sm:px-6">
                <Link href={banner.secondaryCtaHref}>
                  <span className="truncate">{banner.secondaryCtaLabel}</span>
                </Link>
              </Button>
            )}
          </div>

          {/* Grounded Editorial Reassurance Strip */}
          <dl className="grid grid-cols-3 gap-2 border-t border-line pt-4 sm:gap-3 sm:pt-5">
            <div className="space-y-0.5 sm:space-y-1">
              <dt className="flex items-center gap-1 text-[11px] font-semibold text-ink-primary sm:gap-1.5 sm:text-xs">
                <Store
                  className="h-3.5 w-3.5 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <span className="truncate">Real Showroom</span>
              </dt>
              <dd className="text-[11px] leading-snug text-ink-secondary sm:text-xs">
                Trusted local store
              </dd>
            </div>
            <div className="space-y-0.5 sm:space-y-1">
              <dt className="flex items-center gap-1 text-[11px] font-semibold text-ink-primary sm:gap-1.5 sm:text-xs">
                <ShieldCheck
                  className="h-3.5 w-3.5 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <span className="truncate">Brand Warranty</span>
              </dt>
              <dd className="text-[11px] leading-snug text-ink-secondary sm:text-xs">
                Manufacturer backed
              </dd>
            </div>
            <div className="space-y-0.5 sm:space-y-1">
              <dt className="flex items-center gap-1 text-[11px] font-semibold text-ink-primary sm:gap-1.5 sm:text-xs">
                <Truck
                  className="h-3.5 w-3.5 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <span className="truncate">Clear Delivery</span>
              </dt>
              <dd className="text-[11px] leading-snug text-ink-secondary sm:text-xs">
                Guided setup help
              </dd>
            </div>
          </dl>
        </div>

        {/* Editorial Visual — Compact & crisp below CTAs on mobile, wide showcase on desktop */}
        <div className="order-2 lg:col-span-7">
          <div className="relative overflow-hidden rounded-token-lg border border-line bg-product-stage shadow-sm">
            <div className="relative aspect-[16/9] w-full">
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

            {quickLinks.length > 0 && (
              <div className="flex flex-col gap-2 border-t border-line bg-surface px-3.5 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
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
      </div>
    </section>
  );
}
