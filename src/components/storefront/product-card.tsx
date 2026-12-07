"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { Eye, Heart, ImageIcon, Scale, ShoppingCart } from "lucide-react";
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

function ProductStageFallback({
  categorySlug,
  categoryName,
  compact = false,
}: {
  categorySlug: string;
  categoryName: string;
  compact?: boolean;
}) {
  const iconKey = inferCategoryIconKey(categorySlug, categoryName);
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-subtle via-product-stage to-brand-primary/[0.06] px-2 text-center">
      <span
        className={cn(
          "inline-flex items-center justify-center rounded-2xl border border-brand-primary/15 bg-surface/90 text-brand-primary shadow-xs",
          compact ? "h-10 w-10" : "h-12 w-12 sm:h-14 sm:w-14"
        )}
      >
        <CategoryIcon
          iconKey={iconKey}
          className={compact ? "h-5 w-5" : "h-6 w-6 sm:h-7 sm:w-7"}
        />
      </span>
      {!compact && (
        <span className="max-w-[90%] truncate text-[10px] font-semibold uppercase tracking-wider text-ink-secondary/80 sm:text-[11px]">
          {categoryName}
        </span>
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
  className,
}: ProductCardProps) {
  const hasPricing = product.offerPrice !== null;
  const discountPercent =
    product.mrp !== null && product.offerPrice !== null
      ? calculateDiscountPercent(product.mrp, product.offerPrice)
      : 0;
  const savingsAmount =
    product.mrp !== null &&
    product.offerPrice !== null &&
    product.mrp > product.offerPrice
      ? product.mrp - product.offerPrice
      : 0;
  const primaryBadge = product.badges?.[0] ?? null;
  const hasDetailPage = !product.isDemoFixture && Boolean(product.slug);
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
          "group flex min-w-0 gap-3 rounded-token-lg border border-line bg-surface p-3 transition-colors duration-150 hover:border-brand-primary/40 sm:gap-4 sm:p-4",
          className
        )}
      >
        {/* Product Image Stage */}
        {hasDetailPage ? (
          <Link
            href={`/products/${product.slug}`}
            aria-label={product.title}
            className="relative h-24 w-24 shrink-0 overflow-hidden rounded-token-md bg-product-stage sm:h-32 sm:w-32"
          >
            {discountPercent > 0 && (
              <Badge
                variant="success"
                className="absolute top-1.5 left-1.5 z-10 px-1.5 py-0.5 text-[10px]"
              >
                {discountPercent}% OFF
              </Badge>
            )}
            {product.imageUrl ? (
              <Image
                src={product.imageUrl}
                alt={product.title}
                fill
                sizes="(max-width: 640px) 96px, 128px"
                className="object-cover transition-transform duration-300 group-hover:scale-105"
              />
            ) : (
              <ProductStageFallback
                categorySlug={product.categorySlug}
                categoryName={product.categoryName}
                compact
              />
            )}
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => onQuickView?.(product)}
            aria-label={`Quick view ${product.title}`}
            className="relative h-24 w-24 shrink-0 overflow-hidden rounded-token-md bg-product-stage text-left sm:h-32 sm:w-32"
          >
            {product.imageUrl ? (
              <Image
                src={product.imageUrl}
                alt={product.title}
                fill
                sizes="(max-width: 640px) 96px, 128px"
                className="object-cover transition-transform duration-300 group-hover:scale-105"
              />
            ) : (
              <ProductStageFallback
                categorySlug={product.categorySlug}
                categoryName={product.categoryName}
                compact
              />
            )}
          </button>
        )}

        {/* Details */}
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-brand-primary sm:text-xs">
                {product.brandName}
              </span>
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
                      "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors",
                      comparing
                        ? "bg-brand-primary text-brand-primary-fg"
                        : "text-ink-secondary hover:bg-subtle hover:text-brand-primary"
                    )}
                  >
                    <Scale className="h-4 w-4" aria-hidden="true" />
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
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-subtle hover:text-brand-accent"
                >
                  <Heart
                    className={cn(
                      "h-4 w-4",
                      wishlisted && "fill-brand-accent text-brand-accent"
                    )}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            <h3 className="line-clamp-2 font-display text-sm font-semibold leading-snug text-ink-primary sm:text-base">
              {hasDetailPage ? (
                <Link
                  href={`/products/${product.slug}`}
                  className="hover:text-brand-primary"
                >
                  {product.title}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => onQuickView?.(product)}
                  className="text-left hover:text-brand-primary"
                >
                  {product.title}
                </button>
              )}
            </h3>

            {product.keySpecs.length > 0 && (
              <p className="truncate text-xs text-ink-secondary">
                {product.keySpecs.slice(0, 2).join(" • ")}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-end justify-between gap-2 pt-1">
            <div className="min-w-0">
              {hasPricing && product.offerPrice !== null ? (
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2">
                    <span className="price-numeric text-base font-bold text-ink-primary sm:text-lg">
                      {formatINR(product.offerPrice)}
                    </span>
                    {product.mrp !== null &&
                      product.mrp > product.offerPrice && (
                        <span className="price-numeric text-xs text-ink-secondary line-through">
                          {formatINR(product.mrp)}
                        </span>
                      )}
                  </div>
                  {savingsAmount > 0 && (
                    <p className="price-numeric text-[11px] font-semibold text-status-success sm:text-xs">
                      Save {formatINR(savingsAmount)}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs font-semibold text-ink-primary">
                  {product.availabilityLabel ?? "In-store pricing"}
                </p>
              )}
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-[11px] font-semibold sm:text-xs",
                  stockToneText
                )}
              >
                <span
                  className={cn("h-1.5 w-1.5 rounded-full", stockToneDot)}
                  aria-hidden="true"
                />
                {stockStatus.label}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {hasDetailPage ? (
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="hidden min-h-[36px] px-2.5 text-xs sm:inline-flex"
                >
                  <Link href={`/products/${product.slug}`}>Details</Link>
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onQuickView?.(product)}
                  className="hidden min-h-[36px] px-2.5 text-xs sm:inline-flex"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Details</span>
                </Button>
              )}
              <Button
                size="sm"
                variant="accent"
                disabled={!stockStatus.canAddToCart}
                onClick={() => onAddToCart?.(product)}
                className="min-h-[36px] px-3 text-xs"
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
        "group flex min-w-0 flex-col overflow-hidden rounded-token-lg border border-line bg-surface transition-all duration-200 hover:border-brand-primary/35 hover:shadow-md",
        className
      )}
    >
      {/* Image Stage */}
      <div className="relative aspect-square w-full overflow-hidden bg-product-stage sm:aspect-[4/3]">
        <div className="absolute top-2 left-2 z-10 flex flex-wrap gap-1 sm:top-3 sm:left-3 sm:gap-1.5">
          {discountPercent > 0 && (
            <Badge
              variant="success"
              className="px-1.5 py-0.5 text-[10px] sm:px-2.5 sm:text-xs"
            >
              {discountPercent}% OFF
            </Badge>
          )}
          {primaryBadge && (
            <Badge
              variant="primary"
              className="hidden shadow-xs sm:inline-flex"
            >
              {primaryBadge}
            </Badge>
          )}
        </div>

        <div className="absolute top-2 right-2 z-10 flex flex-col gap-1 sm:top-2.5 sm:right-2.5 sm:gap-1.5">
          <button
            type="button"
            onClick={() => onToggleWishlist?.(product)}
            aria-label={
              wishlisted
                ? `Remove ${product.title} from wishlist`
                : `Save ${product.title} to wishlist`
            }
            aria-pressed={wishlisted}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-xs transition-transform duration-150 active:scale-95 hover:scale-105 hover:bg-white sm:h-9 sm:w-9"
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
                "inline-flex h-8 w-8 items-center justify-center rounded-full shadow-xs transition-transform duration-150 active:scale-95 hover:scale-105 sm:h-9 sm:w-9",
                comparing
                  ? "bg-brand-primary text-brand-primary-fg"
                  : "bg-white/95 text-slate-700 hover:bg-white"
              )}
            >
              <Scale className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
            </button>
          )}
        </div>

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
                sizes="(max-width: 640px) 48vw, (max-width: 1024px) 34vw, 24vw"
                className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
              />
            ) : (
              <ProductStageFallback
                categorySlug={product.categorySlug}
                categoryName={product.categoryName}
              />
            )}
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => onQuickView?.(product)}
            aria-label={`Quick view ${product.title}`}
            className="relative block h-full w-full text-left"
          >
            {product.imageUrl ? (
              <Image
                src={product.imageUrl}
                alt={product.title}
                fill
                sizes="(max-width: 640px) 48vw, (max-width: 1024px) 34vw, 24vw"
                className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
              />
            ) : (
              <ProductStageFallback
                categorySlug={product.categorySlug}
                categoryName={product.categoryName}
              />
            )}
          </button>
        )}

        {/* Quick View subtle bottom pill on hover (desktop) */}
        <div className="pointer-events-none absolute inset-x-3 bottom-2.5 hidden justify-center opacity-0 transition-opacity duration-150 group-hover:opacity-100 md:flex">
          <button
            type="button"
            onClick={() => onQuickView?.(product)}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-slate-900/85 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-slate-900"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Quick View</span>
          </button>
        </div>
      </div>

      {/* Card Content */}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-2.5 sm:gap-2.5 sm:p-4">
        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate text-[10px] font-bold uppercase tracking-wider text-brand-primary sm:text-xs">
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
            <span className="truncate">{stockStatus.label}</span>
          </span>
        </div>

        <h3 className="line-clamp-2 min-h-[2.35rem] font-display text-[13px] font-semibold leading-snug text-ink-primary sm:min-h-[2.7rem] sm:text-base">
          {hasDetailPage ? (
            <Link
              href={`/products/${product.slug}`}
              className="transition-colors hover:text-brand-primary"
            >
              {product.title}
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => onQuickView?.(product)}
              className="text-left transition-colors hover:text-brand-primary"
            >
              {product.title}
            </button>
          )}
        </h3>

        {product.keySpecs.length > 0 && (
          <div className="hidden flex-wrap gap-1.5 sm:flex">
            {product.keySpecs.slice(0, 2).map((spec) => (
              <span
                key={spec}
                className="rounded-token-sm bg-subtle px-2 py-0.5 text-xs font-medium text-ink-secondary"
              >
                {spec}
              </span>
            ))}
          </div>
        )}

        {/* Pricing Block */}
        <div className="mt-auto border-t border-line pt-2 sm:pt-3">
          {hasPricing && product.offerPrice !== null ? (
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-baseline gap-x-1.5 sm:gap-x-2">
                <span className="price-numeric text-[15px] font-bold text-ink-primary sm:text-xl">
                  {formatINR(product.offerPrice)}
                </span>
                {product.mrp !== null && product.mrp > product.offerPrice && (
                  <span className="price-numeric text-[11px] text-ink-secondary line-through sm:text-sm">
                    {formatINR(product.mrp)}
                  </span>
                )}
              </div>
              {savingsAmount > 0 && (
                <p className="price-numeric text-[11px] font-semibold text-status-success sm:text-xs">
                  Save {formatINR(savingsAmount)}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-ink-primary sm:text-sm">
                In-Store Pricing
              </p>
              <p className="line-clamp-1 text-[11px] text-ink-secondary sm:text-xs">
                {product.availabilityLabel ?? "Check showroom for offer"}
              </p>
            </div>
          )}
        </div>

        {/* Actions: Crisp single Add CTA on mobile 2-col cards (tap card for details); Details + Add on sm+ */}
        <div className="grid grid-cols-1 gap-1.5 pt-1 sm:grid-cols-2 sm:gap-2">
          {hasDetailPage ? (
            <Button
              asChild
              size="sm"
              variant="outline"
              className="hidden w-full sm:inline-flex"
            >
              <Link href={`/products/${product.slug}`}>Details</Link>
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onQuickView?.(product)}
              className="hidden w-full sm:inline-flex"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span>Details</span>
            </Button>
          )}
          <Button
            size="sm"
            variant="accent"
            disabled={!stockStatus.canAddToCart}
            onClick={() => onAddToCart?.(product)}
            className="min-h-[38px] w-full px-2.5 text-xs sm:min-h-[36px] sm:text-sm"
          >
            <ShoppingCart className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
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
        "overflow-hidden rounded-token-lg border border-line bg-surface",
        layout === "list" ? "flex gap-3 p-3" : "flex flex-col"
      )}
    >
      <div
        className={cn(
          "relative flex items-center justify-center bg-product-stage text-slate-500",
          layout === "list"
            ? "h-24 w-24 shrink-0 rounded-token-md"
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
