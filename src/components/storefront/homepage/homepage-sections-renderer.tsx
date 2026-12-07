"use client";

import * as React from "react";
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
  ShoppingCart,
  Sparkles,
  Store,
  Truck,
  Wrench,
} from "lucide-react";
import type {
  BrandShowcaseItem,
  CategoryNavItem,
  StoreBrandConfig,
} from "@/lib/config/store";
import {
  getCategoryFallbackImage,
  resolveProductsForSection,
  type HomepageResolvableProduct,
  type HomepageSectionRecord,
  type HomepageSurfaceTone,
} from "@/lib/homepage/types";
import { ProductCard } from "@/components/storefront/product-card";
import { CategoryIcon } from "@/components/storefront/category-icon";
import { useStorefrontState } from "@/components/storefront/storefront-state-provider";
import { Button } from "@/components/ui/button";
import { calculateDiscountPercent, cn, formatINR } from "@/lib/utils";

interface HomepageSectionsRendererProps {
  sections: readonly HomepageSectionRecord[];
  brand: StoreBrandConfig;
  categories: readonly CategoryNavItem[];
  brands: readonly BrandShowcaseItem[];
  products: readonly HomepageResolvableProduct[];
  /** True inside Admin Live Preview so clicks do not navigate away */
  previewMode?: boolean;
}

function getToneWrapperClasses(tone: HomepageSurfaceTone): string {
  switch (tone) {
    case "surface":
      return "border-y border-line/80 bg-surface text-ink-primary";
    case "accent_band":
      return "bg-brand-primary text-brand-primary-fg";
    case "dark_editorial":
      return "bg-slate-950 text-slate-50";
    case "canvas":
    default:
      return "bg-canvas text-ink-primary";
  }
}

function isDarkTone(tone: HomepageSurfaceTone): boolean {
  return tone === "accent_band" || tone === "dark_editorial";
}

function ConditionalLink({
  previewMode,
  href,
  className,
  children,
}: {
  previewMode: boolean;
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  if (previewMode) {
    return <div className={className}>{children}</div>;
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

/**
 * Editorial Section Heading with hairline eyebrow indicator and optional right CTA.
 */
function SectionHeader({
  eyebrow,
  title,
  subtitle,
  ctaLabel,
  ctaHref,
  dark = false,
  previewMode = false,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaHref?: string;
  dark?: boolean;
  previewMode?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl space-y-1.5">
        {eyebrow && (
          <p
            className={cn(
              "inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em]",
              dark ? "text-amber-300/90" : "text-brand-primary"
            )}
          >
            <span
              className={cn(
                "inline-block h-[2px] w-5 rounded-full",
                dark ? "bg-amber-400" : "bg-brand-accent"
              )}
              aria-hidden="true"
            />
            <span>{eyebrow}</span>
          </p>
        )}
        <h2
          className={cn(
            "font-display text-2xl font-bold leading-[1.15] tracking-[-0.025em] sm:text-3xl",
            dark ? "text-white" : "text-ink-primary"
          )}
        >
          {title}
        </h2>
        {subtitle && (
          <p
            className={cn(
              "text-xs leading-relaxed sm:text-sm",
              dark ? "text-slate-300" : "text-ink-secondary"
            )}
          >
            {subtitle}
          </p>
        )}
      </div>

      {ctaLabel && ctaHref && !previewMode && (
        <Link
          href={ctaHref}
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border px-4 py-2 text-xs font-bold tracking-wide transition-colors sm:self-end",
            dark
              ? "border-white/25 text-white hover:bg-white/10"
              : "border-line bg-surface text-ink-primary hover:border-brand-primary hover:text-brand-primary"
          )}
        >
          <span>{ctaLabel}</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

/**
 * 1. Architectural Editorial Hero
 */
function HeroEditorialRenderer({
  section,
  brand,
  categories,
  previewMode,
}: {
  section: HomepageSectionRecord;
  brand: StoreBrandConfig;
  categories: readonly CategoryNavItem[];
  previewMode: boolean;
}) {
  const { config } = section;
  const dark = isDarkTone(config.surfaceTone);
  const quickLinks = categories.filter((c) => c.isActive).slice(0, 5);
  const heroImg = config.bannerImageUrl || "/images/hero-appliances.jpg";

  return (
    <section
      aria-label={section.title}
      className={cn(
        "relative overflow-hidden border-b border-line",
        getToneWrapperClasses(config.surfaceTone)
      )}
    >
      <div className="mx-auto grid max-w-[1360px] items-center gap-6 px-4 py-6 sm:py-10 lg:grid-cols-12 lg:gap-12 lg:px-6 lg:py-14">
        {/* Editorial Copy — Above the fold first on mobile */}
        <div className="order-1 space-y-5 lg:col-span-5">
          <div className="space-y-3">
            {config.eyebrow && (
              <p
                className={cn(
                  "inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em]",
                  dark ? "text-amber-300" : "text-brand-primary"
                )}
              >
                <span className="inline-block h-[2px] w-6 rounded-full bg-brand-accent" />
                <span>{config.eyebrow}</span>
              </p>
            )}

            <h1
              className={cn(
                "font-display text-[28px] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-4xl lg:text-[48px]",
                dark ? "text-white" : "text-ink-primary"
              )}
            >
              {section.title}
            </h1>

            {config.subtitle && (
              <p
                className={cn(
                  "max-w-lg text-sm leading-relaxed sm:text-base",
                  dark ? "text-slate-300" : "text-ink-secondary"
                )}
              >
                {config.subtitle}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            {config.ctaLabel && (
              <Button
                asChild={!previewMode}
                size="lg"
                variant="accent"
                className="w-full px-5 sm:w-auto sm:px-6"
              >
                {previewMode ? (
                  <span>
                    {config.ctaLabel}
                    <ArrowRight className="ml-1.5 inline h-4 w-4" />
                  </span>
                ) : (
                  <Link href={config.ctaHref || "/products"}>
                    <span>{config.ctaLabel}</span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Link>
                )}
              </Button>
            )}
            {config.secondaryCtaLabel && (
              <Button
                asChild={!previewMode}
                size="lg"
                variant="outline"
                className={cn(
                  "w-full px-5 sm:w-auto sm:px-6",
                  dark && "border-white/30 bg-transparent text-white hover:bg-white/10"
                )}
              >
                {previewMode ? (
                  <span>{config.secondaryCtaLabel}</span>
                ) : (
                  <Link href={config.secondaryCtaHref || "/products"}>
                    <span>{config.secondaryCtaLabel}</span>
                  </Link>
                )}
              </Button>
            )}
          </div>

          {/* Grounded Showroom Authority Strip */}
          <dl
            className={cn(
              "grid grid-cols-3 gap-2.5 border-t pt-4 sm:gap-4 sm:pt-5",
              dark ? "border-white/15" : "border-line"
            )}
          >
            {[
              { icon: Store, title: "Local Showroom", sub: "Real store backing" },
              { icon: ShieldCheck, title: "Brand Warranty", sub: "100% genuine" },
              { icon: Truck, title: "Home Setup", sub: "Guided delivery" },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="space-y-1">
                  <dt
                    className={cn(
                      "flex flex-col items-start gap-1 text-[11px] font-bold leading-tight sm:flex-row sm:items-center sm:gap-1.5 sm:text-xs",
                      dark ? "text-white" : "text-ink-primary"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5",
                        dark ? "text-amber-300" : "text-brand-primary"
                      )}
                      aria-hidden="true"
                    />
                    <span>{item.title}</span>
                  </dt>
                  <dd
                    className={cn(
                      "text-[10px] leading-snug sm:text-xs",
                      dark ? "text-slate-300" : "text-ink-secondary"
                    )}
                  >
                    {item.sub}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>

        {/* Framed Lifestyle Visual */}
        <div className="order-2 lg:col-span-7">
          <div className="relative overflow-hidden rounded-2xl border border-line/80 bg-product-stage shadow-[0_20px_50px_-28px_rgba(15,23,42,0.35)]">
            <div className="relative aspect-[16/10] w-full sm:aspect-[16/9]">
              <Image
                src={heroImg}
                alt={`${brand.storeName} showroom appliances`}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 58vw"
                className="object-cover"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent"
              />
              <div className="absolute right-3 bottom-3 left-3 flex flex-wrap items-center justify-between gap-2 sm:right-4 sm:bottom-4 sm:left-4">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-3 py-1 text-[11px] font-semibold tracking-wide text-white backdrop-blur-xs">
                  <Sparkles className="h-3 w-3 text-amber-300" aria-hidden="true" />
                  <span>{brand.storeName} Curated Showroom</span>
                </span>
              </div>
            </div>

            {quickLinks.length > 0 && (
              <div className="flex flex-col gap-2 border-t border-line bg-surface px-3.5 py-3 text-ink-primary sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-4">
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-secondary">
                  Quick Departments
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {quickLinks.map((cat) =>
                    previewMode ? (
                      <span
                        key={cat.id}
                        className="rounded-full border border-line bg-canvas px-3 py-1 text-xs font-semibold text-ink-primary"
                      >
                        {cat.name}
                      </span>
                    ) : (
                      <Link
                        key={cat.id}
                        href={`/categories/${cat.slug}`}
                        className="rounded-full border border-line bg-canvas px-3 py-1 text-xs font-semibold text-ink-primary transition-colors hover:border-brand-primary hover:bg-brand-primary hover:text-brand-primary-fg"
                      >
                        {cat.name}
                      </Link>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * 2. Asymmetric Bento Category Showcase (Lifestyle Photo-First!)
 */
function CategoryBentoRenderer({
  section,
  categories,
  previewMode,
}: {
  section: HomepageSectionRecord;
  categories: readonly CategoryNavItem[];
  previewMode: boolean;
}) {
  const { config } = section;
  const dark = isDarkTone(config.surfaceTone);

  let displayCategories = categories.filter((c) => c.isActive);
  if (config.categoryIds.length > 0) {
    const allowed = new Set(config.categoryIds);
    const filtered = displayCategories.filter((c) => allowed.has(c.id));
    if (filtered.length > 0) displayCategories = filtered;
  }
  displayCategories = displayCategories.slice(0, config.maxItems || 8);

  if (displayCategories.length === 0) return null;

  const [leadCat, ...restCats] = displayCategories;

  return (
    <section
      id={section.sectionKey === "categories" ? "categories" : section.sectionKey}
      className={cn(
        "py-8 sm:py-12",
        getToneWrapperClasses(config.surfaceTone)
      )}
    >
      <div className="mx-auto max-w-[1360px] space-y-6 px-4 lg:px-6">
        <SectionHeader
          eyebrow={config.eyebrow}
          title={section.title}
          subtitle={config.subtitle}
          ctaLabel={config.ctaLabel}
          ctaHref={config.ctaHref}
          dark={dark}
          previewMode={previewMode}
        />

        {/* Bento Grid: Flagship Department Featured + Crisp Supporting Tiles */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-12">
          {/* Lead Flagship Tile */}
          {leadCat && (() => {
            const leadPhoto =
              leadCat.imageUrl || getCategoryFallbackImage(leadCat.slug, leadCat.name);
            return (
              <ConditionalLink
                previewMode={previewMode}
                href={`/categories/${leadCat.slug}`}
                className="group relative col-span-2 flex min-h-[210px] flex-col justify-end overflow-hidden rounded-2xl border border-line/80 bg-slate-900 sm:min-h-[260px] lg:col-span-5 lg:min-h-[380px]"
              >
                {leadPhoto ? (
                  <Image
                    src={leadPhoto}
                    alt={leadCat.name}
                    fill
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-slate-900 text-white/40">
                    <CategoryIcon iconKey={leadCat.iconKey} className="h-16 w-16" />
                  </div>
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent"
                />
                <div className="relative z-10 flex items-end justify-between gap-3 p-4 sm:p-6">
                  <div className="space-y-1">
                    <span className="inline-block text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">
                      Featured Department
                    </span>
                    <h3 className="font-display text-xl font-extrabold text-white sm:text-2xl">
                      {leadCat.name}
                    </h3>
                    {leadCat.tagline && (
                      <p className="line-clamp-2 max-w-sm text-xs text-slate-200 sm:text-sm">
                        {leadCat.tagline}
                      </p>
                    )}
                  </div>
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-slate-950 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
              </ConditionalLink>
            );
          })()}

          {/* Supporting Department Tiles */}
          <div className="col-span-2 grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-7">
            {restCats.map((cat) => {
              const photo =
                cat.imageUrl || getCategoryFallbackImage(cat.slug, cat.name);
              return (
                <ConditionalLink
                  key={cat.id}
                  previewMode={previewMode}
                  href={`/categories/${cat.slug}`}
                  className="group relative flex min-h-[148px] flex-col justify-end overflow-hidden rounded-xl border border-line/80 bg-slate-900 sm:min-h-[180px]"
                >
                  {photo ? (
                    <Image
                      src={photo}
                      alt={cat.name}
                      fill
                      sizes="(max-width: 1024px) 48vw, 28vw"
                      className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-subtle text-brand-primary">
                      <CategoryIcon iconKey={cat.iconKey} className="h-9 w-9" />
                    </div>
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent"
                  />
                  <div className="relative z-10 flex items-end justify-between gap-2 p-3 sm:p-4">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-sm font-bold text-white sm:text-base">
                        {cat.name}
                      </h3>
                      {cat.tagline && (
                        <p className="hidden line-clamp-1 text-xs text-slate-200/90 sm:block">
                          {cat.tagline}
                        </p>
                      )}
                    </div>
                    <ArrowUpRight
                      className="h-4 w-4 shrink-0 text-white/90 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      aria-hidden="true"
                    />
                  </div>
                </ConditionalLink>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * 3. Asymmetric Curated Collection Showcase (Signature layout for "Explore Cooling Range", "Explore Home Essentials", etc.)
 */
function AsymmetricCollectionRenderer({
  section,
  sectionProducts,
  previewMode,
}: {
  section: HomepageSectionRecord;
  sectionProducts: readonly HomepageResolvableProduct[];
  previewMode: boolean;
}) {
  const {
    addToCart,
    toggleWishlist,
    openQuickView,
    isWishlisted,
    isComparing,
    toggleCompare,
  } = useStorefrontState();

  const { config } = section;
  const dark = isDarkTone(config.surfaceTone);
  const bannerImg = config.bannerImageUrl || "/images/feature-showcase.jpg";

  if (sectionProducts.length === 0 && !previewMode) return null;

  return (
    <section
      id={section.sectionKey}
      className={cn(
        "py-8 sm:py-14",
        getToneWrapperClasses(config.surfaceTone)
      )}
    >
      <div className="mx-auto max-w-[1360px] px-4 lg:px-6">
        <div className="grid gap-5 lg:grid-cols-12 lg:items-stretch lg:gap-6">
          {/* Editorial Collection Story Card */}
          <div className="relative flex min-h-[220px] flex-col justify-end overflow-hidden rounded-2xl border border-line/70 bg-slate-950 lg:col-span-4 lg:min-h-[420px]">
            <Image
              src={bannerImg}
              alt={section.title}
              fill
              sizes="(max-width: 1024px) 100vw, 33vw"
              className="object-cover opacity-80"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/55 to-slate-950/15"
            />
            <div className="relative z-10 space-y-3 p-5 sm:p-7">
              {config.eyebrow && (
                <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
                  <span className="inline-block h-[2px] w-5 rounded-full bg-amber-400" />
                  <span>{config.eyebrow}</span>
                </p>
              )}
              <h2 className="font-display text-2xl font-extrabold leading-tight tracking-[-0.025em] text-white sm:text-3xl">
                {section.title}
              </h2>
              {config.subtitle && (
                <p className="text-xs leading-relaxed text-slate-200 sm:text-sm">
                  {config.subtitle}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {config.ctaLabel && (
                  <Button
                    asChild={!previewMode}
                    size="default"
                    variant="accent"
                  >
                    {previewMode ? (
                      <span>{config.ctaLabel}</span>
                    ) : (
                      <Link href={config.ctaHref || "/products"}>
                        <span>{config.ctaLabel}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    )}
                  </Button>
                )}
                <span className="text-xs font-semibold text-slate-300">
                  {sectionProducts.length} curated model
                  {sectionProducts.length === 1 ? "" : "s"}
                </span>
              </div>
            </div>
          </div>

          {/* Curated Product Showcase Grid */}
          <div className="lg:col-span-8">
            {sectionProducts.length === 0 ? (
              <div
                className={cn(
                  "flex h-full min-h-[220px] items-center justify-center rounded-2xl border border-dashed p-6 text-center text-sm",
                  dark
                    ? "border-white/25 text-slate-300"
                    : "border-line text-ink-secondary"
                )}
              >
                Select products or categories for &ldquo;{section.title}&rdquo; in
                the section editor to populate this collection.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                {sectionProducts.slice(0, 4).map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    layout="grid"
                    previewMode={previewMode}
                    wishlisted={isWishlisted(product.id)}
                    onToggleWishlist={toggleWishlist}
                    comparing={isComparing(product.id)}
                    onToggleCompare={toggleCompare}
                    onQuickView={openQuickView}
                    onAddToCart={addToCart}
                    className="h-full"
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * 4. Curated 4-Column Product Grid
 */
function ProductGridRenderer({
  section,
  sectionProducts,
  previewMode,
}: {
  section: HomepageSectionRecord;
  sectionProducts: readonly HomepageResolvableProduct[];
  previewMode: boolean;
}) {
  const {
    addToCart,
    toggleWishlist,
    openQuickView,
    isWishlisted,
    isComparing,
    toggleCompare,
  } = useStorefrontState();

  const { config } = section;
  const dark = isDarkTone(config.surfaceTone);

  if (sectionProducts.length === 0 && !previewMode) return null;

  return (
    <section
      id={section.sectionKey}
      className={cn(
        "py-8 sm:py-12",
        getToneWrapperClasses(config.surfaceTone)
      )}
    >
      <div className="mx-auto max-w-[1360px] space-y-6 px-4 lg:px-6">
        <SectionHeader
          eyebrow={config.eyebrow}
          title={section.title}
          subtitle={config.subtitle}
          ctaLabel={config.ctaLabel}
          ctaHref={config.ctaHref}
          dark={dark}
          previewMode={previewMode}
        />

        {sectionProducts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-ink-secondary">
            No products matched this section&apos;s selection yet.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {sectionProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                layout="grid"
                previewMode={previewMode}
                wishlisted={isWishlisted(product.id)}
                onToggleWishlist={toggleWishlist}
                comparing={isComparing(product.id)}
                onToggleCompare={toggleCompare}
                onQuickView={openQuickView}
                onAddToCart={addToCart}
                className="h-full"
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * 5. Editorial Spotlight Band (Lead Hero Appliance + Optional Supporting Models)
 */
function SpotlightBannerRenderer({
  section,
  sectionProducts,
  previewMode,
}: {
  section: HomepageSectionRecord;
  sectionProducts: readonly HomepageResolvableProduct[];
  previewMode: boolean;
}) {
  const {
    addToCart,
    toggleWishlist,
    openQuickView,
    isWishlisted,
    isComparing,
    toggleCompare,
  } = useStorefrontState();

  const { config } = section;
  const dark = isDarkTone(config.surfaceTone);
  const leadProduct = sectionProducts[0] ?? null;
  const supporting = sectionProducts.slice(1, 5);
  const visualUrl =
    leadProduct?.imageUrl || config.bannerImageUrl || "/images/feature-showcase.jpg";
  const discount =
    leadProduct &&
    leadProduct.mrp !== null &&
    leadProduct.offerPrice !== null &&
    leadProduct.offerPrice > 0
      ? calculateDiscountPercent(leadProduct.mrp, leadProduct.offerPrice)
      : 0;

  if (!leadProduct && !config.bannerImageUrl && !previewMode) return null;

  return (
    <section
      id={section.sectionKey}
      className={cn(
        "py-8 sm:py-14",
        getToneWrapperClasses(config.surfaceTone)
      )}
    >
      <div className="mx-auto max-w-[1360px] space-y-6 px-4 lg:px-6">
        <div
          className={cn(
            "grid items-center gap-6 overflow-hidden rounded-2xl border p-4 sm:p-6 lg:grid-cols-12 lg:gap-10 lg:p-8",
            dark
              ? "border-white/15 bg-white/[0.04]"
              : "border-line bg-surface shadow-[0_14px_34px_-22px_rgba(15,23,42,0.18)]"
          )}
        >
          <div className="lg:col-span-6">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-product-stage ring-1 ring-inset ring-black/[0.06] sm:aspect-[4/3]">
              {discount > 0 && (
                <span className="price-numeric absolute top-3 left-3 z-10 rounded-md bg-status-success px-2.5 py-1 text-xs font-bold text-white">
                  −{discount}% OFF
                </span>
              )}
              <Image
                src={visualUrl}
                alt={leadProduct?.title ?? section.title}
                fill
                sizes="(max-width: 1024px) 100vw, 48vw"
                className="object-cover"
              />
            </div>
          </div>

          <div className="space-y-4 lg:col-span-6">
            {config.eyebrow && (
              <p
                className={cn(
                  "inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em]",
                  dark ? "text-amber-300" : "text-brand-primary"
                )}
              >
                <span className="inline-block h-[2px] w-5 rounded-full bg-brand-accent" />
                <span>{config.eyebrow}</span>
              </p>
            )}
            <h2
              className={cn(
                "font-display text-2xl font-extrabold leading-tight tracking-[-0.025em] sm:text-3xl lg:text-4xl",
                dark ? "text-white" : "text-ink-primary"
              )}
            >
              {leadProduct ? leadProduct.title : section.title}
            </h2>
            {config.subtitle && (
              <p
                className={cn(
                  "text-sm leading-relaxed sm:text-base",
                  dark ? "text-slate-300" : "text-ink-secondary"
                )}
              >
                {config.subtitle}
              </p>
            )}

            {leadProduct &&
              leadProduct.offerPrice !== null &&
              Number.isFinite(leadProduct.offerPrice) &&
              leadProduct.offerPrice > 0 && (
              <div className="flex flex-wrap items-baseline gap-3 pt-1">
                <span
                  className={cn(
                    "price-numeric font-display text-2xl font-extrabold sm:text-3xl",
                    dark ? "text-white" : "text-ink-primary"
                  )}
                >
                  {formatINR(leadProduct.offerPrice)}
                </span>
                {leadProduct.mrp !== null &&
                  Number.isFinite(leadProduct.mrp) &&
                  leadProduct.mrp > leadProduct.offerPrice && (
                  <span
                    className={cn(
                      "price-numeric text-sm line-through",
                      dark ? "text-slate-400" : "text-ink-secondary"
                    )}
                  >
                    {formatINR(leadProduct.mrp)}
                  </span>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {leadProduct ? (
                <>
                  <Button
                    size="lg"
                    variant="accent"
                    disabled={previewMode || !leadProduct.inStock}
                    onClick={() => !previewMode && addToCart(leadProduct)}
                  >
                    <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                    <span>Add to Cart</span>
                  </Button>
                  {!previewMode && leadProduct.slug && (
                    <Button
                      asChild
                      size="lg"
                      variant="outline"
                      className={cn(
                        dark &&
                          "border-white/30 bg-transparent text-white hover:bg-white/10"
                      )}
                    >
                      <Link href={`/products/${leadProduct.slug}`}>
                        <span>Full Specifications</span>
                        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </Button>
                  )}
                </>
              ) : (
                config.ctaLabel && (
                  <Button asChild={!previewMode} size="lg" variant="accent">
                    {previewMode ? (
                      <span>{config.ctaLabel}</span>
                    ) : (
                      <Link href={config.ctaHref || "/products"}>
                        <span>{config.ctaLabel}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    )}
                  </Button>
                )
              )}
            </div>
          </div>
        </div>

        {supporting.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {supporting.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                layout="grid"
                previewMode={previewMode}
                wishlisted={isWishlisted(product.id)}
                onToggleWishlist={toggleWishlist}
                comparing={isComparing(product.id)}
                onToggleCompare={toggleCompare}
                onQuickView={openQuickView}
                onAddToCart={addToCart}
                className="h-full"
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * 6. Split Promotional Editorial Banner
 */
function PromoSplitRenderer({
  section,
  previewMode,
}: {
  section: HomepageSectionRecord;
  previewMode: boolean;
}) {
  const { config } = section;
  const dark = isDarkTone(config.surfaceTone);
  const bannerImg = config.bannerImageUrl || "/images/feature-showcase.jpg";

  return (
    <section
      id={section.sectionKey}
      className={cn(
        "py-9 sm:py-14",
        getToneWrapperClasses(config.surfaceTone)
      )}
    >
      <div className="mx-auto grid max-w-[1360px] items-center gap-6 px-4 lg:grid-cols-12 lg:gap-12 lg:px-6">
        <div className="space-y-4 lg:col-span-6">
          {config.eyebrow && (
            <p
              className={cn(
                "inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em]",
                dark ? "text-amber-300" : "text-brand-primary"
              )}
            >
              <span className="inline-block h-[2px] w-6 rounded-full bg-brand-accent" />
              <span>{config.eyebrow}</span>
            </p>
          )}
          <h2
            className={cn(
              "font-display text-2xl font-extrabold leading-[1.15] tracking-[-0.025em] sm:text-3xl lg:text-4xl",
              dark ? "text-white" : "text-ink-primary"
            )}
          >
            {section.title}
          </h2>
          {config.subtitle && (
            <p
              className={cn(
                "max-w-xl text-sm leading-relaxed sm:text-base",
                dark ? "text-slate-300" : "text-ink-secondary"
              )}
            >
              {config.subtitle}
            </p>
          )}

          <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            {config.ctaLabel && (
              <Button
                asChild={!previewMode}
                size="lg"
                variant="accent"
                className="w-full sm:w-auto"
              >
                {previewMode ? (
                  <span>{config.ctaLabel}</span>
                ) : (
                  <Link href={config.ctaHref || "/products"}>
                    <span>{config.ctaLabel}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}
              </Button>
            )}
            {config.secondaryCtaLabel && (
              <Button
                asChild={!previewMode}
                size="lg"
                variant="outline"
                className={cn(
                  "w-full sm:w-auto",
                  dark &&
                    "border-white/30 bg-transparent text-white hover:bg-white/10"
                )}
              >
                {previewMode ? (
                  <span>{config.secondaryCtaLabel}</span>
                ) : (
                  <Link href={config.secondaryCtaHref || "/support"}>
                    <span>{config.secondaryCtaLabel}</span>
                  </Link>
                )}
              </Button>
            )}
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-current/15 shadow-lg">
            <Image
              src={bannerImg}
              alt={section.title}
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
 * 7. Architectural Brand Wall
 */
function BrandWallRenderer({
  section,
  brands,
  previewMode,
}: {
  section: HomepageSectionRecord;
  brands: readonly BrandShowcaseItem[];
  previewMode: boolean;
}) {
  const activeBrands = brands.filter((b) => b.isActive).slice(0, section.config.maxItems || 12);
  if (activeBrands.length === 0) return null;
  const dark = isDarkTone(section.config.surfaceTone);

  return (
    <section
      id={section.sectionKey}
      className={cn(
        "py-8 sm:py-12",
        getToneWrapperClasses(section.config.surfaceTone)
      )}
    >
      <div className="mx-auto max-w-[1360px] space-y-6 px-4 lg:px-6">
        <SectionHeader
          eyebrow={section.config.eyebrow}
          title={section.title}
          subtitle={section.config.subtitle}
          dark={dark}
          previewMode={previewMode}
        />

        <div
          className={cn(
            "grid gap-3 sm:gap-4",
            activeBrands.length === 1
              ? "grid-cols-1 sm:max-w-md"
              : activeBrands.length === 2
                ? "grid-cols-2 lg:max-w-2xl"
                : activeBrands.length === 3
                  ? "grid-cols-2 sm:grid-cols-3"
                  : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
          )}
        >
          {activeBrands.map((brandItem) => (
            <ConditionalLink
              key={brandItem.id}
              previewMode={previewMode}
              href={`/search?q=${encodeURIComponent(brandItem.name)}`}
              className="group flex flex-col justify-between gap-4 rounded-2xl border border-line bg-surface p-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-brand-primary/45 hover:bg-subtle/60 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                {brandItem.logoUrl ? (
                  <div className="relative h-9 w-24">
                    <Image
                      src={brandItem.logoUrl}
                      alt={brandItem.name}
                      fill
                      sizes="96px"
                      className="object-contain object-left"
                    />
                  </div>
                ) : (
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-canvas font-display text-sm font-extrabold tracking-wider text-brand-primary transition-colors group-hover:border-brand-primary group-hover:bg-brand-primary group-hover:text-brand-primary-fg">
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
                <p className="line-clamp-1 text-xs text-ink-secondary">
                  {brandItem.categoryFocus}
                </p>
              </div>
            </ConditionalLink>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * 8. Showroom Confidence & Trust Band
 */
function TrustEditorialRenderer({
  section,
  brand,
}: {
  section: HomepageSectionRecord;
  brand: StoreBrandConfig;
}) {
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
      detail: brand.contactPhone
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
      id={section.sectionKey}
      className="border-t border-line bg-subtle/60 py-10 sm:py-14"
    >
      <div className="mx-auto grid max-w-[1360px] gap-6 px-4 sm:gap-10 lg:grid-cols-12 lg:gap-12 lg:px-6">
        <div className="space-y-4 lg:col-span-4">
          {section.config.eyebrow && (
            <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-primary">
              <span className="inline-block h-[2px] w-5 rounded-full bg-brand-accent" />
              <span>{section.config.eyebrow}</span>
            </p>
          )}
          <h2 className="font-display text-2xl font-extrabold leading-tight tracking-[-0.025em] text-ink-primary sm:text-3xl">
            {section.title}
          </h2>
          {section.config.subtitle && (
            <p className="text-sm leading-relaxed text-ink-secondary">
              {section.config.subtitle}
            </p>
          )}

          {(brand.storeAddress || brand.contactPhone || brand.storeHours) && (
            <div className="space-y-2.5 rounded-xl border border-line bg-surface p-4 text-sm text-ink-secondary">
              {brand.storeAddress && (
                <p className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" />
                  <span>{brand.storeAddress}</span>
                </p>
              )}
              {brand.contactPhone && (
                <p className="flex items-center gap-2.5 font-semibold text-ink-primary">
                  <Phone className="h-4 w-4 shrink-0 text-brand-primary" />
                  <span>{brand.contactPhone}</span>
                </p>
              )}
              {brand.storeHours && (
                <p className="flex items-center gap-2.5">
                  <Clock className="h-4 w-4 shrink-0 text-brand-primary" />
                  <span>{brand.storeHours}</span>
                </p>
              )}
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:col-span-8">
          {trustPoints.map((point) => {
            const Icon = point.icon;
            return (
              <div
                key={point.title}
                className="flex items-start gap-3.5 rounded-xl border border-line/85 bg-surface p-4 sm:p-5"
              >
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-subtle text-brand-primary">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="space-y-1">
                  <h3 className="font-display text-sm font-bold text-ink-primary">
                    {point.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-ink-secondary">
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

/**
 * Dynamic CMS Homepage Renderer — renders sections in exact Admin-configured order
 * with zero hardcoded section order or titles.
 */
export function HomepageSectionsRenderer({
  sections,
  brand,
  categories,
  brands,
  products,
  previewMode = false,
}: HomepageSectionsRendererProps) {
  const visibleSections = [...sections]
    .filter((s) => s.isVisible)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <div className="flex flex-col">
      {visibleSections.map((section) => {
        const { sectionType, layout } = section.config;

        if (sectionType === "hero" || layout === "hero_editorial") {
          return (
            <HeroEditorialRenderer
              key={section.id}
              section={section}
              brand={brand}
              categories={categories}
              previewMode={previewMode}
            />
          );
        }

        if (sectionType === "category_showcase" || layout === "category_bento") {
          return (
            <CategoryBentoRenderer
              key={section.id}
              section={section}
              categories={categories}
              previewMode={previewMode}
            />
          );
        }

        if (sectionType === "brand_showcase" || layout === "brand_wall") {
          return (
            <BrandWallRenderer
              key={section.id}
              section={section}
              brands={brands}
              previewMode={previewMode}
            />
          );
        }

        if (sectionType === "trust_pillars" || layout === "trust_editorial") {
          return (
            <TrustEditorialRenderer
              key={section.id}
              section={section}
              brand={brand}
            />
          );
        }

        if (sectionType === "editorial_banner" && layout === "promo_split") {
          return (
            <PromoSplitRenderer
              key={section.id}
              section={section}
              previewMode={previewMode}
            />
          );
        }

        const resolvedProducts = resolveProductsForSection(section, products);

        if (layout === "asymmetric_collection") {
          return (
            <AsymmetricCollectionRenderer
              key={section.id}
              section={section}
              sectionProducts={resolvedProducts}
              previewMode={previewMode}
            />
          );
        }

        if (layout === "spotlight_banner") {
          return (
            <SpotlightBannerRenderer
              key={section.id}
              section={section}
              sectionProducts={resolvedProducts}
              previewMode={previewMode}
            />
          );
        }

        return (
          <ProductGridRenderer
            key={section.id}
            section={section}
            sectionProducts={resolvedProducts}
            previewMode={previewMode}
          />
        );
      })}
    </div>
  );
}
