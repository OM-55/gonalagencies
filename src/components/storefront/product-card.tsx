"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight,
  Eye,
  Heart,
  ImageIcon,
  Scale,
  ShoppingCart,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CategoryIcon } from "@/components/storefront/category-icon";
import { getStockStatus } from "@/lib/catalog/stock";
import type { CategoryNavItem, ProductCardData } from "@/lib/config/store";
import { calculateDiscountPercent, cn, formatINR } from "@/lib/utils";

interface ProductCardProps {
  product: ProductCardData;
  layout?: "grid" | "list";
  wishlisted?: boolean;
  comparing?: boolean;
  onToggleWishlist?: (product: ProductCardData) => void;
  onToggleCompare?: (product: ProductCardData) => void;
  onQuickView?: (product: ProductCardData) => void;
  onAddToCart?: (product: ProductCardData) => void;
  previewMode?: boolean;
  className?: string;
}

function inferCategoryIconKey(
  slug: string,
  name: string
): CategoryNavItem["iconKey"] {
  const s = `${slug} ${name}`.toLowerCase();
  if (s.includes("fridge") || s.includes("refrigerator")) return "refrigerator";
  if (s.includes("wash")) return "washing-machine";
  if (s.includes("ac") || s.includes("air-conditioner") || s.includes("conditioner"))
    return "air-conditioner";
  if (s.includes("tv") || s.includes("television")) return "television";
  if (s.includes("table-fan")) return "table-fan";
  if (s.includes("fan")) return "ceiling-fan";
  if (s.includes("cooler")) return "air-cooler";
  return "appliance";
}

/**
 * Architectural studio fallback stage when a SKU does not have an uploaded photo yet.
 * Subtle blueprint dot grid + double-framed industrial emblem gives tactile showroom craft.
 */
function ProductStageFallback({
  categorySlug,
  categoryName,
  brandName,
  compact = false,
}: {
  categorySlug: string;
  categoryName: string;
  brandName: string;
  compact?: boolean;
}) {
  const iconKey = inferCategoryIconKey(categorySlug, categoryName);
  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-center gap-2 px-3 text-center"
      style={{
        backgroundImage:
          "radial-gradient(color-mix(in srgb, var(--text-primary) 9%, transparent) 1px, transparent 1px)",
        backgroundSize: compact ? "10px 10px" : "14px 14px",
      }}
    >
      <div
        className={cn(
          "relative flex items-center justify-center rounded-2xl border border-line/80 bg-surface shadow-[0_8px_20px_-12px_rgba(15,23,42,0.22)] ring-4 ring-surface/60 transition-transform duration-300 group-hover:scale-105",
          compact ? "h-11 w-11" : "h-14 w-14 sm:h-16 sm:w-16"
        )}
      >
        <CategoryIcon
          iconKey={iconKey}
          className={cn(
            "text-brand-primary",
            compact ? "h-5 w-5" : "h-6 w-6 sm:h-7 sm:w-7"
          )}
        />
      </div>
      {!compact && (
        <div className="max-w-[94%] space-y-0.5 px-1">
          <p className="line-clamp-2 text-[10px] font-bold uppercase leading-tight tracking-[0.12em] text-ink-primary/80">
            {categoryName}
          </p>
          {brandName && brandName !== "Appliance" && (
            <p className="truncate text-[9px] font-semibold uppercase tracking-[0.12em] text-ink-secondary/75">
              {brandName} Studio
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export const ProductCard = React.memo(function ProductCard({
  product,
  layout = "grid",
  wishlisted = false,
  comparing = false,
  onToggleWishlist,
  onToggleCompare,
  onQuickView,
  onAddToCart,
  previewMode = false,
  className,
}: ProductCardProps) {
  const hasPricing =
    product.offerPrice !== null &&
    Number.isFinite(product.offerPrice) &&
    product.offerPrice > 0;
  const hasValidMrp =
    product.mrp !== null &&
    Number.isFinite(product.mrp) &&
    product.mrp > 0;
  const discountPercent =
    hasPricing && hasValidMrp && product.mrp !== null && product.offerPrice !== null
      ? calculateDiscountPercent(product.mrp, product.offerPrice)
      : 0;
  const savingsAmount =
    hasPricing &&
    hasValidMrp &&
    product.mrp !== null &&
    product.offerPrice !== null &&
    product.mrp > product.offerPrice
      ? product.mrp - product.offerPrice
      : 0;
  const primaryBadge = product.badges?.[0] ?? null;
  const hasDetailPage = !previewMode && !product.isDemoFixture && Boolean(product.slug);
  const stockStatus = getStockStatus({
    inStock: product.inStock,
    stockQty: product.stockQty,
    lowStockThreshold: product.lowStockThreshold,
    allowBackorder: product.allowBackorder,
  });
  const stockToneText =
    stockStatus.tone === "success"
      ? "text-status-success"
      : stockStatus.tone === "warning"
        ? "text-status-warning"
        : "text-status-danger";
  const stockToneDot =
    stockStatus.tone === "success"
      ? "bg-status-success"
      : stockStatus.tone === "warning"
        ? "bg-status-warning"
        : "bg-status-danger";

  if (layout === "list") {
    return (
      <article
        className={cn(
          "group flex min-w-0 gap-3.5 rounded-xl border border-line/90 bg-surface p-3 transition-all duration-200 hover:border-brand-primary/40 hover:shadow-[0_10px_24px_-14px_rgba(15,23,42,0.18)] sm:gap-5 sm:p-4",
          className
        )}
      >
        {/* Recessed Studio Plinth */}
        {hasDetailPage ? (
          <Link
            href={`/products/${product.slug}`}
            aria-label={product.title}
            className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-product-stage ring-1 ring-inset ring-black/[0.05] dark:ring-white/[0.06] sm:h-32 sm:w-36"
          >
            {discountPercent > 0 && (
              <span className="price-numeric absolute top-1.5 left-1.5 z-10 rounded-md bg-status-success px-1.5 py-0.5 text-[10px] font-bold tracking-tight text-white">
                −{discountPercent}%
              </span>
            )}
            {product.imageUrl ? (
              <Image
                src={product.imageUrl}
                alt={product.title}
                fill
                sizes="(max-width: 640px) 96px, 144px"
                className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
              />
            ) : (
              <ProductStageFallback
                categorySlug={product.categorySlug}
                categoryName={product.categoryName}
                brandName={product.brandName}
                compact
              />
            )}
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => !previewMode && onQuickView?.(product)}
            aria-label={`Quick view ${product.title}`}
            className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-product-stage text-left ring-1 ring-inset ring-black/[0.05] dark:ring-white/[0.06] sm:h-32 sm:w-36"
          >
            {product.imageUrl ? (
              <Image
                src={product.imageUrl}
                alt={product.title}
                fill
                sizes="(max-width: 640px) 96px, 144px"
                className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
              />
            ) : (
              <ProductStageFallback
                categorySlug={product.categorySlug}
                categoryName={product.categoryName}
                brandName={product.brandName}
                compact
              />
            )}
          </button>
        )}

        {/* Editorial Details */}
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-brand-primary sm:text-[11px]">
                  {product.brandName}
                </span>
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold sm:text-xs",
                    stockToneText
                  )}
                >
                  <span
                    className={cn("h-1.5 w-1.5 rounded-full", stockToneDot)}
                    aria-hidden="true"
                  />
                  <span>{stockStatus.label}</span>
                </span>
              </div>

              {!previewMode && (
                <div className="flex shrink-0 items-center gap-1">
                  {hasDetailPage && onToggleCompare && (
                    <button
                      type="button"
                      onClick={() => onToggleCompare(product)}
                      aria-label={
                        comparing
                          ? `Remove ${product.title} from compare`
                          : `Add ${product.title} to compare`
                      }
                      aria-pressed={comparing}
                      className={cn(
                        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors",
                        comparing
                          ? "border-brand-primary bg-brand-primary text-brand-primary-fg"
                          : "border-transparent text-ink-secondary hover:border-line hover:bg-subtle hover:text-brand-primary"
                      )}
                    >
                      <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onToggleWishlist?.(product)}
                    aria-label={
                      wishlisted
                        ? `Remove ${product.title} from wishlist`
                        : `Save ${product.title} to wishlist`
                    }
                    aria-pressed={wishlisted}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-transparent text-ink-secondary transition-colors hover:border-line hover:bg-subtle hover:text-brand-accent"
                  >
                    <Heart
                      className={cn(
                        "h-3.5 w-3.5",
                        wishlisted && "fill-brand-accent text-brand-accent"
                      )}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              )}
            </div>

            <h3 className="line-clamp-2 font-display text-sm font-bold leading-snug tracking-[-0.01em] text-ink-primary sm:text-base">
              {hasDetailPage ? (
                <Link
                  href={`/products/${product.slug}`}
                  className="transition-colors hover:text-brand-primary"
                >
                  {product.title}
                </Link>
              ) : (
                <span>{product.title}</span>
              )}
            </h3>

            {product.keySpecs.length > 0 && (
              <p className="truncate text-xs text-ink-secondary">
                {product.keySpecs.slice(0, 2).join("  ·  ")}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-end justify-between gap-2 border-t border-line/70 pt-2">
            <div className="min-w-0">
              {hasPricing && product.offerPrice !== null ? (
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="price-numeric font-display text-base font-extrabold tracking-[-0.02em] text-ink-primary sm:text-xl">
                    {formatINR(product.offerPrice)}
                  </span>
                  {product.mrp !== null &&
                    product.mrp > product.offerPrice && (
                      <span className="price-numeric text-xs text-ink-secondary/80 line-through">
                        {formatINR(product.mrp)}
                      </span>
                    )}
                  {savingsAmount > 0 && (
                    <span className="price-numeric text-[11px] font-semibold text-status-success">
                      Save {formatINR(savingsAmount)}
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-xs font-semibold text-ink-primary">
                  {product.availabilityLabel ?? "In-store pricing"}
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {hasDetailPage && (
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="hidden min-h-[36px] px-3 text-xs sm:inline-flex"
                >
                  <Link href={`/products/${product.slug}`}>
                    <span>Inspect</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              )}
              <Button
                size="sm"
                variant="accent"
                disabled={previewMode || !stockStatus.canAddToCart}
                onClick={() => !previewMode && onAddToCart?.(product)}
                className="min-h-[36px] px-3.5 text-xs"
              >
                <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{stockStatus.canAddToCart ? "Add" : "Sold Out"}</span>
              </Button>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      className={cn(
        "group relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-line/90 bg-surface transition-all duration-300 hover:-translate-y-0.5 hover:border-brand-primary/35 hover:shadow-[0_14px_30px_-16px_rgba(15,23,42,0.2)]",
        className
      )}
    >
      {/* Recessed Architectural Studio Stage */}
      <div className="p-2 pb-0 sm:p-2.5 sm:pb-0">
        <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-product-stage ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.06] sm:aspect-[4/3]">
          {/* Subtle studio lighting sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(255,255,255,0.45)_0%,transparent_65%)] dark:bg-[radial-gradient(circle_at_50%_20%,rgba(255,255,255,0.08)_0%,transparent_65%)]"
          />

          {/* Top-left editorial badges */}
          <div className="absolute top-2 left-2 z-10 flex flex-wrap gap-1 sm:top-2.5 sm:left-2.5">
            {discountPercent > 0 && (
              <span className="price-numeric inline-flex items-center rounded-md bg-status-success px-1.5 py-0.5 text-[10px] font-bold tracking-tight text-white shadow-xs sm:px-2 sm:text-[11px]">
                −{discountPercent}%
              </span>
            )}
            {primaryBadge && (
              <span className="hidden items-center rounded-md border border-line/70 bg-surface/95 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-ink-primary sm:inline-flex">
                {primaryBadge}
              </span>
            )}
          </div>

          {/* Top-right recessed floating controls */}
          {!previewMode && (
            <div className="absolute top-2 right-2 z-10 flex flex-col gap-1 sm:top-2.5 sm:right-2.5">
              <button
                type="button"
                onClick={() => onToggleWishlist?.(product)}
                aria-label={
                  wishlisted
                    ? `Remove ${product.title} from wishlist`
                    : `Save ${product.title} to wishlist`
                }
                aria-pressed={wishlisted}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line/70 bg-surface/95 text-ink-primary shadow-xs transition-all duration-150 active:scale-95 hover:border-brand-accent/40 hover:text-brand-accent sm:h-8.5 sm:w-8.5"
              >
                <Heart
                  className={cn(
                    "h-3.5 w-3.5 sm:h-4 sm:w-4",
                    wishlisted && "fill-red-600 text-red-600"
                  )}
                  aria-hidden="true"
                />
              </button>

              {hasDetailPage && onToggleCompare && (
                <button
                  type="button"
                  onClick={() => onToggleCompare(product)}
                  aria-label={
                    comparing
                      ? `Remove ${product.title} from compare`
                      : `Compare ${product.title}`
                  }
                  aria-pressed={comparing}
                  className={cn(
                    "inline-flex h-8 w-8 items-center justify-center rounded-full border shadow-xs transition-all duration-150 active:scale-95 sm:h-8.5 sm:w-8.5",
                    comparing
                      ? "border-brand-primary bg-brand-primary text-brand-primary-fg"
                      : "border-line/70 bg-surface/95 text-ink-primary hover:border-brand-primary/40 hover:text-brand-primary"
                  )}
                >
                  <Scale className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {hasDetailPage ? (
            <Link
              href={`/products/${product.slug}`}
              aria-label={product.title}
              className="relative block h-full w-full"
            >
              {product.imageUrl ? (
                <Image
                  src={product.imageUrl}
                  alt={product.title}
                  fill
                  sizes="(max-width: 640px) 46vw, (max-width: 1024px) 32vw, 23vw"
                  className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                />
              ) : (
                <ProductStageFallback
                  categorySlug={product.categorySlug}
                  categoryName={product.categoryName}
                  brandName={product.brandName}
                />
              )}
            </Link>
          ) : (
            <div className="relative block h-full w-full">
              {product.imageUrl ? (
                <Image
                  src={product.imageUrl}
                  alt={product.title}
                  fill
                  sizes="(max-width: 640px) 46vw, (max-width: 1024px) 32vw, 23vw"
                  className="object-cover"
                />
              ) : (
                <ProductStageFallback
                  categorySlug={product.categorySlug}
                  categoryName={product.categoryName}
                  brandName={product.brandName}
                />
              )}
            </div>
          )}

          {/* Quick View hover pill (desktop) */}
          {!previewMode && onQuickView && (
            <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 hidden justify-center opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 md:flex md:translate-y-1">
              <button
                type="button"
                onClick={() => onQuickView(product)}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-slate-950/88 px-3.5 py-1.5 text-[11px] font-semibold tracking-wide text-white shadow-sm transition-colors hover:bg-slate-950"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Quick View</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Card Body */}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-2.5 pt-3 sm:gap-2.5 sm:p-4 sm:pt-3.5">
        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-brand-primary sm:text-[11px]">
            {product.brandName}
          </span>
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold sm:text-[11px]",
              stockToneText
            )}
          >
            <span
              className={cn("h-1.5 w-1.5 rounded-full", stockToneDot)}
              aria-hidden="true"
            />
            <span className="truncate">{stockStatus.label}</span>
          </span>
        </div>

        <h3 className="line-clamp-2 min-h-[2.3rem] font-display text-[13px] font-bold leading-[1.3] tracking-[-0.01em] text-ink-primary sm:min-h-[2.65rem] sm:text-[15px]">
          {hasDetailPage ? (
            <Link
              href={`/products/${product.slug}`}
              className="transition-colors hover:text-brand-primary"
            >
              {product.title}
            </Link>
          ) : (
            <span>{product.title}</span>
          )}
        </h3>

        {product.keySpecs.length > 0 && (
          <div className="hidden flex-wrap gap-1 sm:flex">
            {product.keySpecs.slice(0, 2).map((spec) => (
              <span
                key={spec}
                className="rounded-md border border-line/70 bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
              >
                {spec}
              </span>
            ))}
          </div>
        )}

        {/* Pricing Hierarchy */}
        <div className="mt-auto border-t border-dashed border-line pt-2.5 sm:pt-3">
          {hasPricing && product.offerPrice !== null ? (
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-baseline gap-x-1.5 sm:gap-x-2">
                <span className="price-numeric font-display text-[16px] font-extrabold tracking-[-0.02em] text-ink-primary sm:text-[20px]">
                  {formatINR(product.offerPrice)}
                </span>
                {product.mrp !== null && product.mrp > product.offerPrice && (
                  <span className="price-numeric text-[11px] text-ink-secondary/75 line-through sm:text-xs">
                    {formatINR(product.mrp)}
                  </span>
                )}
              </div>
              {savingsAmount > 0 && (
                <p className="price-numeric text-[10px] font-semibold text-status-success sm:text-xs">
                  Save {formatINR(savingsAmount)}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-ink-primary sm:text-sm">
                In-Store Pricing
              </p>
              <p className="line-clamp-1 text-[11px] text-ink-secondary">
                {product.availabilityLabel ?? "Check showroom for offer"}
              </p>
            </div>
          )}
        </div>

        {/* Action Row */}
        <div className="grid grid-cols-1 gap-1.5 pt-1 sm:grid-cols-2 sm:gap-2">
          {hasDetailPage && (
            <Button
              asChild
              size="sm"
              variant="outline"
              className="hidden w-full border-line/90 hover:border-brand-primary/40 sm:inline-flex"
            >
              <Link href={`/products/${product.slug}`}>Details</Link>
            </Button>
          )}
          <Button
            size="sm"
            variant="accent"
            disabled={previewMode || !stockStatus.canAddToCart}
            onClick={() => !previewMode && onAddToCart?.(product)}
            className={cn(
              "min-h-[38px] w-full px-2.5 text-xs sm:min-h-[36px] sm:text-xs",
              !hasDetailPage && "sm:col-span-2"
            )}
          >
            <ShoppingCart
              className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
            <span className="truncate">
              {stockStatus.canAddToCart ? "Add to Cart" : "Out of Stock"}
            </span>
          </Button>
        </div>
      </div>
    </article>
  );
});

/**
 * Neutral structural specimen used strictly inside Admin Theme Studio previews.
 */
export function ProductCardSpecimen({
  layout = "grid",
}: {
  layout?: "grid" | "list";
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-line bg-surface",
        layout === "list" ? "flex gap-3 p-3" : "flex flex-col"
      )}
    >
      <div
        className={cn(
          "relative flex items-center justify-center bg-product-stage text-slate-500",
          layout === "list"
            ? "h-24 w-24 shrink-0 rounded-lg"
            : "aspect-[4/3] w-full p-4"
        )}
      >
        <Badge
          variant="success"
          className="absolute top-2 left-2 px-1.5 py-0.5 text-[11px]"
        >
          [XX% OFF]
        </Badge>
        <div className="flex flex-col items-center gap-1">
          <ImageIcon className="h-7 w-7 text-slate-400" aria-hidden="true" />
          {layout === "grid" && (
            <span className="text-[11px] font-medium text-slate-500">
              Neutral Product Stage
            </span>
          )}
        </div>
      </div>

      <div
        className={cn(
          "flex flex-1 flex-col gap-2",
          layout === "grid" && "p-3.5"
        )}
      >
        <div className="flex flex-wrap gap-1.5">
          <Badge variant="subtle">[Capacity / Size]</Badge>
          <Badge variant="subtle">[Energy Rating]</Badge>
        </div>
        <p className="line-clamp-2 font-display text-sm font-semibold text-ink-primary">
          [Appliance Model Title Slot]
        </p>
        <div className="space-y-0.5">
          <div className="flex items-baseline gap-2">
            <span className="price-numeric text-base font-bold text-ink-primary">
              ₹[Offer Price]
            </span>
            <span className="price-numeric text-xs text-ink-secondary line-through">
              ₹[MRP]
            </span>
          </div>
          <p className="text-xs font-semibold text-status-success">
            You save ₹[Savings]
          </p>
        </div>
        <p className="text-xs font-medium text-ink-secondary">
          • [Stock &amp; Delivery Slot]
        </p>
        <Button size="sm" variant="accent" className="mt-auto w-full">
          <ShoppingCart className="h-4 w-4" aria-hidden="true" />
          <span>Add to Cart</span>
        </Button>
      </div>
    </div>
  );
}
