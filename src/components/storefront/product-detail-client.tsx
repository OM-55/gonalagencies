"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  ImageIcon,
  Scale,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Wrench,
} from "lucide-react";
import type {
  ProductDetailData,
  PublishedProductListItem,
} from "@/lib/catalog/server";
import type { ProductCardData } from "@/lib/config/store";
import { ProductCard } from "./product-card";
import { useStorefrontState } from "./storefront-state-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getStockStatus } from "@/lib/catalog/stock";
import { calculateDiscountPercent, cn, formatINR } from "@/lib/utils";

function detailToCardData(product: ProductDetailData): ProductCardData {
  const badges: string[] = [];
  if (product.isBestseller) badges.push("Bestseller");
  else if (product.isNewArrival) badges.push("New Arrival");
  else if (product.isClearance) badges.push("Clearance");
  else if (product.isFeatured) badges.push("Featured");

  const stockStatus = getStockStatus({
    inStock: product.inStock,
    stockQty: product.stockQty,
    lowStockThreshold: product.lowStockThreshold,
    allowBackorder: product.allowBackorder,
  });

  return {
    id: product.id,
    slug: product.slug,
    brandName: product.brandName,
    title: product.name,
    categoryName: product.categoryName,
    categorySlug: product.categorySlug,
    imageUrl: product.images[0]?.url ?? null,
    keySpecs: product.specifications
      .filter((s) => s.isHighlight)
      .slice(0, 3)
      .map((s) => `${s.specKey}: ${s.specValue}`),
    highlights: product.shortDescription ? [product.shortDescription] : undefined,
    offerPrice: product.sellingPrice,
    mrp: product.mrp,
    inStock: product.inStock,
    stockQty: product.stockQty,
    lowStockThreshold: product.lowStockThreshold,
    allowBackorder: product.allowBackorder,
    availabilityLabel: stockStatus.label,
    badges,
    deliverySummary: product.deliveryInfo,
    isDemoFixture: false,
  };
}

export function ProductDetailClient({
  product,
  similarProducts,
}: {
  product: ProductDetailData;
  similarProducts: readonly PublishedProductListItem[];
}) {
  const {
    addToCart,
    toggleWishlist,
    toggleCompare,
    openQuickView,
    isWishlisted,
    isComparing,
  } = useStorefrontState();

  const [activeIndex, setActiveIndex] = React.useState(0);
  const touchStartXRef = React.useRef<number | null>(null);
  const cardPayload = React.useMemo(() => detailToCardData(product), [product]);

  const goPrevImage = React.useCallback(() => {
    if (product.images.length <= 1) return;
    setActiveIndex((prev) =>
      prev === 0 ? product.images.length - 1 : prev - 1
    );
  }, [product.images.length]);

  const goNextImage = React.useCallback(() => {
    if (product.images.length <= 1) return;
    setActiveIndex((prev) =>
      prev === product.images.length - 1 ? 0 : prev + 1
    );
  }, [product.images.length]);

  const handleGalleryTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleGalleryTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || product.images.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) > 40) {
      if (delta < 0) goNextImage();
      else goPrevImage();
    }
  };

  const saved = isWishlisted(product.id);
  const comparing = isComparing(product.id);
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

  const discountPercent = calculateDiscountPercent(
    product.mrp,
    product.sellingPrice
  );
  const savingsAmount =
    product.mrp > product.sellingPrice
      ? product.mrp - product.sellingPrice
      : 0;

  // Group specifications cleanly by specGroup
  const groupedSpecs = React.useMemo(() => {
    const groups = new Map<string, ProductDetailData["specifications"]>();
    for (const spec of product.specifications) {
      const existing = groups.get(spec.specGroup) ?? [];
      existing.push(spec);
      groups.set(spec.specGroup, existing);
    }
    return Array.from(groups.entries());
  }, [product.specifications]);

  const activeImage = product.images[activeIndex] ?? null;

  return (
    <>
      <div className="mx-auto max-w-[1360px] space-y-8 px-3.5 py-4 pb-20 sm:space-y-12 sm:px-4 sm:py-10 sm:pb-10 lg:px-6">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1 overflow-x-auto whitespace-nowrap text-xs text-ink-secondary no-scrollbar"
        >
          <Link href="/" className="shrink-0 hover:text-brand-primary">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <Link href="/products" className="shrink-0 hover:text-brand-primary">
            Appliances
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <Link
            href={`/categories/${product.categorySlug}`}
            className="shrink-0 hover:text-brand-primary"
          >
            {product.categoryName}
          </Link>
          {product.subcategoryName && product.subcategorySlug && (
            <>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <Link
                href={`/categories/${product.categorySlug}?sub=${encodeURIComponent(product.subcategorySlug)}`}
                className="shrink-0 hover:text-brand-primary"
              >
                {product.subcategoryName}
              </Link>
            </>
          )}
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate font-semibold text-ink-primary">
            {product.name}
          </span>
        </nav>

        {/* Main Split: Gallery Left | Purchase & Info Right */}
        <div className="grid gap-6 sm:gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Touch-Swipeable Image Gallery */}
          <div className="min-w-0 space-y-3 lg:col-span-6">
            <div
              onTouchStart={handleGalleryTouchStart}
              onTouchEnd={handleGalleryTouchEnd}
              className="relative aspect-square w-full touch-pan-y overflow-hidden rounded-token-lg border border-line bg-product-stage sm:aspect-[4/3]"
            >
              {discountPercent > 0 && (
                <Badge
                  variant="success"
                  className="absolute top-3 left-3 z-10 px-2.5 py-1 text-xs"
                >
                  {discountPercent}% OFF
                </Badge>
              )}

              {product.images.length > 1 && (
                <span className="price-numeric absolute top-3 right-3 z-10 rounded-full bg-slate-900/75 px-2.5 py-1 text-[11px] font-semibold text-white">
                  {activeIndex + 1} / {product.images.length}
                </span>
              )}

              {activeImage ? (
                <Image
                  src={activeImage.url}
                  alt={activeImage.altText}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 48vw"
                  className="object-contain p-4"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-subtle via-product-stage to-brand-primary/[0.06] px-4 text-center">
                  <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl border border-brand-primary/15 bg-surface/90 text-brand-primary shadow-xs">
                    <ImageIcon className="h-8 w-8" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-semibold text-ink-secondary">
                    {product.brandName} · {product.categoryName}
                  </span>
                </div>
              )}

              {product.images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={goPrevImage}
                    className="absolute top-1/2 left-2.5 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/90 text-ink-primary shadow-sm active:scale-95 hover:bg-surface sm:left-3"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={goNextImage}
                    className="absolute top-1/2 right-2.5 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/90 text-ink-primary shadow-sm active:scale-95 hover:bg-surface sm:right-3"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>

            {product.images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto overscroll-x-contain pb-1 no-scrollbar sm:gap-2.5">
                {product.images.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`View image ${idx + 1}`}
                    className={cn(
                      "relative h-16 w-20 shrink-0 overflow-hidden rounded-token-md border bg-product-stage transition-all sm:h-20 sm:w-24",
                      idx === activeIndex
                        ? "border-brand-primary ring-2 ring-brand-primary/30"
                        : "border-line opacity-80 hover:opacity-100"
                    )}
                  >
                    <Image
                      src={img.url}
                      alt={img.altText}
                      fill
                      sizes="96px"
                      className="object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

        {/* Product Summary & Actions */}
        <div className="space-y-6 lg:col-span-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
                {product.brandName}
              </span>
              {product.isBestseller && (
                <Badge variant="primary">Bestseller</Badge>
              )}
              {product.isNewArrival && (
                <Badge variant="info">New Arrival</Badge>
              )}
              {product.isClearance && (
                <Badge variant="warning">Clearance</Badge>
              )}
            </div>

            <h1 className="font-display text-2xl font-bold leading-tight text-ink-primary sm:text-3xl lg:text-4xl">
              {product.name}
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
              {product.modelNumber && (
                <span>
                  Model:{" "}
                  <strong className="font-mono text-ink-primary">
                    {product.modelNumber}
                  </strong>
                </span>
              )}
              <span>
                SKU:{" "}
                <strong className="font-mono text-ink-primary">
                  {product.sku}
                </strong>
              </span>
            </div>
          </div>

          {product.shortDescription && (
            <p className="text-base leading-relaxed text-ink-secondary">
              {product.shortDescription}
            </p>
          )}

          {/* Pricing & Availability Box */}
          <Card className="space-y-3 p-5">
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="price-numeric font-display text-3xl font-bold text-ink-primary">
                {formatINR(product.sellingPrice)}
              </span>
              {product.mrp > product.sellingPrice && (
                <>
                  <span className="price-numeric text-base text-ink-secondary line-through">
                    MRP {formatINR(product.mrp)}
                  </span>
                  <Badge variant="success">{discountPercent}% OFF</Badge>
                </>
              )}
            </div>

            {savingsAmount > 0 && (
              <p className="price-numeric text-sm font-semibold text-status-success">
                You save {formatINR(savingsAmount)} on this appliance
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm">
              <span
                className={cn(
                  "inline-flex items-center gap-2 font-semibold",
                  stockToneText
                )}
              >
                <span
                  className={cn("h-2 w-2 rounded-full", stockToneDot)}
                  aria-hidden="true"
                />
                {stockStatus.label}
              </span>
              <span className="text-xs text-ink-secondary">
                Inclusive of applicable taxes
              </span>
            </div>
          </Card>

          {/* Primary Actions: Structured mobile stack + balanced desktop row */}
          <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:gap-3">
            <Button
              size="lg"
              variant="accent"
              disabled={!stockStatus.canAddToCart}
              onClick={() => addToCart(cardPayload)}
              className="col-span-2 w-full sm:flex-1 sm:min-w-[200px]"
            >
              <ShoppingCart className="h-5 w-5" aria-hidden="true" />
              <span>{stockStatus.ctaLabel}</span>
            </Button>

            <Button
              size="lg"
              variant="outline"
              onClick={() => toggleWishlist(cardPayload)}
              aria-pressed={saved}
              className="w-full sm:w-auto"
            >
              <Heart
                className={cn(
                  "h-5 w-5",
                  saved && "fill-brand-accent text-brand-accent"
                )}
                aria-hidden="true"
              />
              <span>{saved ? "Saved" : "Wishlist"}</span>
            </Button>

            <Button
              size="lg"
              variant={comparing ? "primary" : "outline"}
              onClick={() => toggleCompare(cardPayload)}
              aria-pressed={comparing}
              className="w-full sm:w-auto"
            >
              <Scale className="h-5 w-5" aria-hidden="true" />
              <span>{comparing ? "In Compare" : "Compare"}</span>
            </Button>
          </div>

          {/* Verified Warranty, Delivery & Installation Info */}
          {(product.warrantySummary ||
            product.deliveryInfo ||
            product.installationInfo) && (
            <div className="divide-y divide-line rounded-token-lg border border-line bg-surface">
              {product.warrantySummary && (
                <div className="flex items-start gap-3 p-4">
                  <ShieldCheck
                    className="mt-0.5 h-5 w-5 shrink-0 text-brand-primary"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-ink-primary">
                      Warranty
                    </p>
                    <p className="mt-0.5 text-sm text-ink-secondary">
                      {product.warrantySummary}
                    </p>
                  </div>
                </div>
              )}

              {product.deliveryInfo && (
                <div className="flex items-start gap-3 p-4">
                  <Truck
                    className="mt-0.5 h-5 w-5 shrink-0 text-brand-primary"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-ink-primary">
                      Delivery Information
                    </p>
                    <p className="mt-0.5 text-sm text-ink-secondary">
                      {product.deliveryInfo}
                    </p>
                  </div>
                </div>
              )}

              {product.installationInfo && (
                <div className="flex items-start gap-3 p-4">
                  <Wrench
                    className="mt-0.5 h-5 w-5 shrink-0 text-brand-primary"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-ink-primary">
                      Installation &amp; Setup
                    </p>
                    <p className="mt-0.5 text-sm text-ink-secondary">
                      {product.installationInfo}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Product Description & Grouped Technical Specifications */}
      <div className="grid gap-8 lg:grid-cols-12">
        {product.description && (
          <Card className="space-y-3 p-6 lg:col-span-5">
            <h2 className="font-display text-xl font-bold text-ink-primary">
              Product Overview
            </h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink-secondary sm:text-base">
              {product.description}
            </p>
          </Card>
        )}

        <Card
          className={cn(
            "space-y-5 p-6",
            product.description ? "lg:col-span-7" : "lg:col-span-12"
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-ink-primary">
              Technical Specifications
            </h2>
            <Button asChild size="sm" variant="outline">
              <Link href={`/compare?ids=${encodeURIComponent(product.id)}`}>
                <Scale className="h-4 w-4" aria-hidden="true" />
                <span>Compare with another model</span>
              </Link>
            </Button>
          </div>

          {groupedSpecs.length === 0 ? (
            <p className="text-sm text-ink-secondary">
              Detailed specifications for this model are available at the
              showroom.{" "}
              <Link
                href="/support"
                className="font-semibold text-brand-primary hover:underline"
              >
                Contact store support
              </Link>
              .
            </p>
          ) : (
            <div className="space-y-6">
              {groupedSpecs.map(([groupName, rows]) => (
                <div key={groupName} className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
                    {groupName}
                  </h3>
                  <dl className="divide-y divide-line overflow-hidden rounded-token-md border border-line">
                    {rows.map((row) => (
                      <div
                        key={row.id}
                        className="grid grid-cols-1 gap-1 bg-canvas px-4 py-3 text-sm sm:grid-cols-12 sm:gap-4"
                      >
                        <dt className="font-medium text-ink-secondary sm:col-span-5">
                          {row.specKey}
                        </dt>
                        <dd className="font-semibold text-ink-primary sm:col-span-7">
                          {row.specValue}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Similar Products Shelf */}
      {similarProducts.length > 0 && (
        <section aria-labelledby="similar-heading" className="space-y-5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
                More in {product.categoryName}
              </p>
              <h2
                id="similar-heading"
                className="font-display text-2xl font-bold text-ink-primary"
              >
                Similar Appliances
              </h2>
            </div>
            <Link
              href={`/categories/${product.categorySlug}`}
              className="text-sm font-semibold text-brand-primary hover:underline"
            >
              View All →
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {similarProducts.map((item) => (
              <ProductCard
                key={item.id}
                product={item}
                layout="grid"
                wishlisted={isWishlisted(item.id)}
                comparing={isComparing(item.id)}
                onToggleWishlist={toggleWishlist}
                onToggleCompare={toggleCompare}
                onQuickView={openQuickView}
                onAddToCart={addToCart}
              />
            ))}
          </div>
        </section>
      )}
    </div>

      {/* Sticky Mobile Buy Bar — sits cleanly above MobileBottomNav */}
      <div className="fixed inset-x-0 bottom-16 z-30 border-t border-line bg-surface px-3.5 py-2.5 shadow-[0_-4px_14px_rgba(15,23,42,0.08)] md:hidden">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="price-numeric truncate font-display text-lg font-bold leading-tight text-ink-primary">
              {formatINR(product.sellingPrice)}
            </p>
            <p
              className={cn(
                "truncate text-[11px] font-semibold",
                stockToneText
              )}
            >
              {stockStatus.label}
            </p>
          </div>
          <Button
            size="default"
            variant="accent"
            disabled={!stockStatus.canAddToCart}
            onClick={() => addToCart(cardPayload)}
            className="shrink-0 px-5"
          >
            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            <span>{stockStatus.ctaLabel}</span>
          </Button>
        </div>
      </div>
    </>
  );
}
