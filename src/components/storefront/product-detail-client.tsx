"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Expand,
  Heart,
  ImageIcon,
  Loader2,
  MapPin,
  Scale,
  ShieldCheck,
  ShoppingCart,
  Store,
  Truck,
  Wrench,
  Zap,
} from "lucide-react";
import type { DeliveryEvaluationResult } from "@/lib/delivery/types";
import type {
  ProductDetailData,
  PublishedProductListItem,
} from "@/lib/catalog/server";
import type { ProductCardData } from "@/lib/config/store";
import { ProductCard } from "./product-card";
import { useStorefrontState } from "./storefront-state-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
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
    highlights: product.shortDescription
      ? [product.shortDescription]
      : undefined,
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
  const router = useRouter();
  const {
    addToCart,
    toggleWishlist,
    toggleCompare,
    openQuickView,
    isWishlisted,
    isComparing,
  } = useStorefrontState();

  const [activeIndex, setActiveIndex] = React.useState(0);
  const [lightboxOpen, setLightboxOpen] = React.useState(false);
  const [pincodeInput, setPincodeInput] = React.useState("");
  const [checkingPin, setCheckingPin] = React.useState(false);
  const [pinResult, setPinResult] =
    React.useState<DeliveryEvaluationResult | null>(null);
  const touchStartXRef = React.useRef<number | null>(null);

  const handleCheckPincode = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = pincodeInput.replace(/\D/g, "").slice(0, 6);
    if (digits.length !== 6 || checkingPin) return;
    setCheckingPin(true);
    try {
      const res = await fetch(
        `/api/delivery/check?pincode=${encodeURIComponent(digits)}&productId=${encodeURIComponent(product.id)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        setPinResult((await res.json()) as DeliveryEvaluationResult);
      }
    } finally {
      setCheckingPin(false);
    }
  };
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

  const handleBuyNow = () => {
    if (!stockStatus.canAddToCart) return;
    addToCart(cardPayload);
    router.push("/checkout");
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
    Number.isFinite(product.mrp) &&
    Number.isFinite(product.sellingPrice) &&
    product.sellingPrice > 0 &&
    product.mrp > product.sellingPrice
      ? product.mrp - product.sellingPrice
      : 0;

  // Highlight specifications surfaced as architectural metric tiles
  const highlightSpecs = React.useMemo(() => {
    const flagged = product.specifications.filter((s) => s.isHighlight);
    return (flagged.length > 0 ? flagged : product.specifications).slice(0, 4);
  }, [product.specifications]);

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
      <div className="mx-auto max-w-[1360px] space-y-10 px-3.5 py-4 pb-28 sm:space-y-14 sm:px-4 sm:py-8 sm:pb-12 lg:px-6">
        {/* Editorial Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap border-b border-line/70 pb-3 text-xs text-ink-secondary no-scrollbar"
        >
          <Link href="/" className="shrink-0 hover:text-brand-primary">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
          <Link href="/products" className="shrink-0 hover:text-brand-primary">
            Appliances
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
          <Link
            href={`/categories/${product.categorySlug}`}
            className="shrink-0 hover:text-brand-primary"
          >
            {product.categoryName}
          </Link>
          {product.subcategoryName && product.subcategorySlug && (
            <>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
              <Link
                href={`/categories/${product.categorySlug}?sub=${encodeURIComponent(product.subcategorySlug)}`}
                className="shrink-0 hover:text-brand-primary"
              >
                {product.subcategoryName}
              </Link>
            </>
          )}
          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
          <span className="truncate font-semibold text-ink-primary">
            {product.name}
          </span>
        </nav>

        {/* Main Split: Architectural Studio Gallery Left | Editorial Purchase Suite Right */}
        <div className="grid gap-7 sm:gap-10 lg:grid-cols-12 lg:items-start lg:gap-12">
          {/* Touch-Swipeable Studio Gallery (Sticky on Desktop) */}
          <div className="min-w-0 space-y-3 lg:sticky lg:top-28 lg:col-span-6">
            <div
              onTouchStart={handleGalleryTouchStart}
              onTouchEnd={handleGalleryTouchEnd}
              className="group relative aspect-square w-full touch-pan-y overflow-hidden rounded-2xl border border-line/90 bg-product-stage ring-1 ring-inset ring-black/[0.04] sm:aspect-[4/3]"
            >
              {/* Subtle Studio Overhead Illumination */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_20%,rgba(255,255,255,0.6),transparent_72%)]"
              />

              {discountPercent > 0 && (
                <span className="price-numeric absolute top-3.5 left-3.5 z-10 rounded-md bg-status-success px-2.5 py-1 text-xs font-bold tracking-tight text-white shadow-xs">
                  −{discountPercent}% OFF
                </span>
              )}

              <div className="absolute top-3.5 right-3.5 z-10 flex items-center gap-1.5">
                {product.images.length > 1 && (
                  <span className="price-numeric rounded-full bg-slate-950/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                    {activeIndex + 1} / {product.images.length}
                  </span>
                )}
                {activeImage && (
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    aria-label="Inspect full-size appliance image"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line/80 bg-surface/90 text-ink-primary shadow-xs backdrop-blur-xs transition-colors hover:border-brand-primary hover:text-brand-primary"
                  >
                    <Expand className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {activeImage ? (
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  aria-label="Open full-screen photo gallery"
                  className="relative block h-full w-full cursor-zoom-in"
                >
                  <Image
                    src={activeImage.url}
                    alt={activeImage.altText}
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 48vw"
                    className="object-contain p-5 transition-transform duration-500 ease-out group-hover:scale-[1.02] sm:p-7"
                  />
                </button>
              ) : (
                <div className="relative flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-[0.14]"
                    style={{
                      backgroundImage:
                        "radial-gradient(currentColor 1px, transparent 1px)",
                      backgroundSize: "16px 16px",
                    }}
                  />
                  <span className="relative inline-flex h-16 w-16 items-center justify-center rounded-2xl border border-line bg-surface text-brand-primary shadow-xs">
                    <ImageIcon className="h-8 w-8" aria-hidden="true" />
                  </span>
                  <div className="relative space-y-0.5">
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-ink-primary">
                      {product.brandName}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {product.categoryName} · Showroom Photography Pending
                    </p>
                  </div>
                </div>
              )}

              {product.images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={goPrevImage}
                    className="absolute top-1/2 left-2.5 z-10 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/92 text-ink-primary shadow-sm backdrop-blur-xs transition-transform active:scale-95 hover:bg-surface sm:left-3.5"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={goNextImage}
                    className="absolute top-1/2 right-2.5 z-10 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/92 text-ink-primary shadow-sm backdrop-blur-xs transition-transform active:scale-95 hover:bg-surface sm:right-3.5"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>

            {/* Mobile Dot Indicators + Thumbnail Rail */}
            {product.images.length > 1 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-center gap-1.5 sm:hidden">
                  {product.images.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      aria-label={`Jump to image ${idx + 1}`}
                      onClick={() => setActiveIndex(idx)}
                      className={cn(
                        "h-1.5 rounded-full transition-all",
                        idx === activeIndex
                          ? "w-5 bg-brand-primary"
                          : "w-1.5 bg-line"
                      )}
                    />
                  ))}
                </div>

                <div className="flex gap-2 overflow-x-auto overscroll-x-contain pb-1 no-scrollbar sm:gap-2.5">
                  {product.images.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={`View image ${idx + 1}`}
                      className={cn(
                        "relative h-16 w-20 shrink-0 overflow-hidden rounded-xl border bg-product-stage transition-all sm:h-20 sm:w-24",
                        idx === activeIndex
                          ? "border-brand-primary ring-2 ring-brand-primary/25"
                          : "border-line opacity-75 hover:opacity-100"
                      )}
                    >
                      <Image
                        src={img.url}
                        alt={img.altText}
                        fill
                        sizes="96px"
                        className="object-contain p-1.5"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Product Summary & Architectural Purchase Suite */}
          <div className="space-y-6 lg:col-span-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-primary">
                  <span
                    className="inline-block h-[2px] w-5 rounded-full bg-brand-accent"
                    aria-hidden="true"
                  />
                  <span>{product.brandName}</span>
                </span>
                <span className="text-line" aria-hidden="true">
                  /
                </span>
                <Link
                  href={`/categories/${product.categorySlug}`}
                  className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-secondary hover:text-brand-primary"
                >
                  {product.categoryName}
                </Link>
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

              <h1 className="font-display text-2xl font-extrabold leading-[1.15] tracking-[-0.025em] text-ink-primary sm:text-3xl lg:text-[36px]">
                {product.name}
              </h1>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
                {product.modelNumber && (
                  <span>
                    Model{" "}
                    <strong className="font-mono font-semibold text-ink-primary">
                      {product.modelNumber}
                    </strong>
                  </span>
                )}
                <span>
                  SKU{" "}
                  <strong className="font-mono font-semibold text-ink-primary">
                    {product.sku}
                  </strong>
                </span>
              </div>
            </div>

            {product.shortDescription && (
              <p className="text-sm leading-relaxed text-ink-secondary sm:text-base">
                {product.shortDescription}
              </p>
            )}

            {/* Signature Pricing & Offers Ledger */}
            <div className="overflow-hidden rounded-2xl border border-line bg-surface">
              <div className="border-t-2 border-t-brand-accent p-5 sm:p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="price-numeric font-display text-3xl font-extrabold tracking-tight text-ink-primary sm:text-4xl">
                      {formatINR(product.sellingPrice)}
                    </span>
                    {savingsAmount > 0 && (
                      <span className="price-numeric text-base text-ink-secondary line-through">
                        MRP {formatINR(product.mrp)}
                      </span>
                    )}
                  </div>
                  {discountPercent > 0 && (
                    <span className="price-numeric rounded-full bg-status-success/12 px-3 py-1 text-xs font-bold text-status-success">
                      Save {formatINR(savingsAmount)} ({discountPercent}% off)
                    </span>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-line pt-3.5 text-sm">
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
                    Inclusive of all taxes · Showroom invoice
                  </span>
                </div>
              </div>

              {/* Compact Showroom Assurance Strip */}
              <div className="grid grid-cols-3 divide-x divide-line border-t border-line bg-subtle/50 text-center">
                <div className="flex flex-col items-center gap-1 px-2 py-2.5">
                  <Banknote
                    className="h-4 w-4 text-brand-primary"
                    aria-hidden="true"
                  />
                  <span className="text-[11px] font-semibold text-ink-primary">
                    Cash on Delivery
                  </span>
                </div>
                <div className="flex flex-col items-center gap-1 px-2 py-2.5">
                  <ShieldCheck
                    className="h-4 w-4 text-brand-primary"
                    aria-hidden="true"
                  />
                  <span className="text-[11px] font-semibold text-ink-primary">
                    Brand Warranty
                  </span>
                </div>
                <div className="flex flex-col items-center gap-1 px-2 py-2.5">
                  <Store
                    className="h-4 w-4 text-brand-primary"
                    aria-hidden="true"
                  />
                  <span className="text-[11px] font-semibold text-ink-primary">
                    Local Showroom
                  </span>
                </div>
              </div>
            </div>

            {/* Primary Purchase Actions: Buy Now + Add to Cart */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <Button
                  size="lg"
                  variant="accent"
                  disabled={!stockStatus.canAddToCart}
                  onClick={handleBuyNow}
                  className="h-12 w-full text-sm font-bold"
                >
                  <Zap className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {stockStatus.canAddToCart ? "Buy Now" : "Currently Unavailable"}
                  </span>
                </Button>

                <Button
                  size="lg"
                  variant="primary"
                  disabled={!stockStatus.canAddToCart}
                  onClick={() => addToCart(cardPayload)}
                  className="h-12 w-full text-sm font-bold"
                >
                  <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                  <span>{stockStatus.ctaLabel}</span>
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  size="default"
                  variant="outline"
                  onClick={() => toggleWishlist(cardPayload)}
                  aria-pressed={saved}
                  className="w-full"
                >
                  <Heart
                    className={cn(
                      "h-4 w-4",
                      saved && "fill-brand-accent text-brand-accent"
                    )}
                    aria-hidden="true"
                  />
                  <span>{saved ? "Saved in Wishlist" : "Save to Wishlist"}</span>
                </Button>

                <Button
                  size="default"
                  variant={comparing ? "primary" : "outline"}
                  onClick={() => toggleCompare(cardPayload)}
                  aria-pressed={comparing}
                  className="w-full"
                >
                  <Scale className="h-4 w-4" aria-hidden="true" />
                  <span>{comparing ? "Added to Compare" : "Compare Model"}</span>
                </Button>
              </div>
            </div>

            {/* Live PIN-Code Delivery & Showroom Pickup Checker */}
            <div className="space-y-3 rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-ink-primary">
                  <MapPin
                    className="h-3.5 w-3.5 text-brand-primary"
                    aria-hidden="true"
                  />
                  <span>Check Delivery &amp; Porter Charge</span>
                </p>
                <span className="text-[11px] font-semibold text-status-success">
                  Free Sakoli Pickup
                </span>
              </div>

              <form onSubmit={handleCheckPincode} className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pincodeInput}
                  onChange={(e) => {
                    setPincodeInput(e.target.value.replace(/\D/g, "").slice(0, 6));
                    if (pinResult) setPinResult(null);
                  }}
                  placeholder="Enter 6-digit PIN code"
                  aria-label="Enter 6-digit delivery PIN code"
                  className="min-h-[40px] flex-1 rounded-token-md border border-line bg-canvas px-3 text-sm text-ink-primary placeholder:text-ink-secondary/70 focus:border-brand-primary focus:outline-none"
                />
                <Button
                  type="submit"
                  size="default"
                  variant="outline"
                  disabled={checkingPin || pincodeInput.length !== 6}
                  className="shrink-0"
                >
                  {checkingPin ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <span>Check</span>
                  )}
                </Button>
              </form>

              {pinResult && (
                <div
                  role="status"
                  className={cn(
                    "rounded-token-md border p-3 text-xs",
                    pinResult.serviceable
                      ? "border-status-success/30 bg-status-success-bg/60 text-ink-primary"
                      : "border-status-warning/40 bg-status-warning-bg/60 text-ink-primary"
                  )}
                >
                  <div className="flex items-start gap-2">
                    {pinResult.serviceable ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-success" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-status-warning" />
                    )}
                    <div className="space-y-1">
                      <p className="font-semibold">{pinResult.statusMessage}</p>
                      {pinResult.serviceable ? (
                        <p className="text-ink-secondary">
                          {pinResult.pricingLabel}:{" "}
                          <strong className="price-numeric text-ink-primary">
                            {pinResult.deliveryFee === 0
                              ? "FREE (₹0)"
                              : formatINR(pinResult.deliveryFee)}
                          </strong>
                          {pinResult.codAllowed ? " · COD Available" : ""}
                        </p>
                      ) : (
                        <p className="text-ink-secondary">
                          <Link
                            href="/support"
                            className="font-semibold text-brand-primary hover:underline"
                          >
                            Contact Sakoli Showroom →
                          </Link>{" "}
                          or select Free Showroom Pickup at checkout.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Verified Warranty, Delivery & Installation Info */}
            {(product.warrantySummary ||
              product.deliveryInfo ||
              product.installationInfo) && (
              <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
                {product.warrantySummary && (
                  <div className="flex items-start gap-3.5 p-4">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-subtle text-brand-primary">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-primary">
                        Warranty Coverage
                      </p>
                      <p className="mt-0.5 text-sm text-ink-secondary">
                        {product.warrantySummary}
                      </p>
                    </div>
                  </div>
                )}

                {product.deliveryInfo && (
                  <div className="flex items-start gap-3.5 p-4">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-subtle text-brand-primary">
                      <Truck className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-primary">
                        Delivery &amp; Dispatch
                      </p>
                      <p className="mt-0.5 text-sm text-ink-secondary">
                        {product.deliveryInfo}
                      </p>
                    </div>
                  </div>
                )}

                {product.installationInfo && (
                  <div className="flex items-start gap-3.5 p-4">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-subtle text-brand-primary">
                      <Wrench className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-primary">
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

        {/* Architectural Key Specification Metric Tiles */}
        {highlightSpecs.length > 0 && (
          <section aria-label="Key highlights" className="space-y-3">
            <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-primary">
              <span className="inline-block h-[2px] w-5 rounded-full bg-brand-accent" />
              <span>At a Glance</span>
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {highlightSpecs.map((spec) => (
                <div
                  key={spec.id}
                  className="rounded-xl border border-line bg-surface p-4"
                >
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-secondary">
                    {spec.specKey}
                  </p>
                  <p className="mt-1.5 font-display text-base font-bold text-ink-primary sm:text-lg">
                    {spec.specValue}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Editorial Product Overview & Grouped Technical Specifications */}
        <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
          {product.description && (
            <div className="space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-7 lg:col-span-5">
              <div className="space-y-1">
                <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-primary">
                  <span className="inline-block h-[2px] w-5 rounded-full bg-brand-accent" />
                  <span>Overview</span>
                </p>
                <h2 className="font-display text-xl font-extrabold tracking-tight text-ink-primary sm:text-2xl">
                  About This Appliance
                </h2>
              </div>
              <p className="whitespace-pre-line text-sm leading-relaxed text-ink-secondary sm:text-base">
                {product.description}
              </p>
            </div>
          )}

          <div
            className={cn(
              "space-y-5 rounded-2xl border border-line bg-surface p-5 sm:p-7",
              product.description ? "lg:col-span-7" : "lg:col-span-12"
            )}
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-1">
                <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-primary">
                  <span className="inline-block h-[2px] w-5 rounded-full bg-brand-accent" />
                  <span>Engineering &amp; Specs</span>
                </p>
                <h2 className="font-display text-xl font-extrabold tracking-tight text-ink-primary sm:text-2xl">
                  Technical Specifications
                </h2>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href={`/compare?ids=${encodeURIComponent(product.id)}`}>
                  <Scale className="h-4 w-4" aria-hidden="true" />
                  <span>Compare model</span>
                </Link>
              </Button>
            </div>

            {groupedSpecs.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-canvas/50 p-4 text-sm text-ink-secondary">
                Detailed specifications for this model are available at our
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
                  <div key={groupName} className="space-y-2.5">
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-primary">
                      {groupName}
                    </h3>
                    <dl className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                      {rows.map((row) => (
                        <div
                          key={row.id}
                          className="grid grid-cols-1 gap-1 px-4 py-3 text-sm odd:bg-canvas/70 even:bg-surface sm:grid-cols-12 sm:gap-4"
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
          </div>
        </div>

        {/* Similar Products Shelf */}
        {similarProducts.length > 0 && (
          <section aria-labelledby="similar-heading" className="space-y-6 border-t border-line pt-10">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1">
                <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-primary">
                  <span className="inline-block h-[2px] w-5 rounded-full bg-brand-accent" />
                  <span>More in {product.categoryName}</span>
                </p>
                <h2
                  id="similar-heading"
                  className="font-display text-2xl font-extrabold tracking-tight text-ink-primary sm:text-3xl"
                >
                  Similar Appliances
                </h2>
              </div>
              <Link
                href={`/categories/${product.categorySlug}`}
                className="inline-flex items-center gap-1.5 self-start rounded-full border border-line bg-surface px-4 py-2 text-xs font-bold text-ink-primary transition-colors hover:border-brand-primary hover:text-brand-primary sm:self-end"
              >
                <span>View All {product.categoryName}</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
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

      {/* Fullscreen Image Lightbox Dialog */}
      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <DialogContent
          title={product.name}
          description={
            product.images.length > 1
              ? `Image ${activeIndex + 1} of ${product.images.length} · ${product.brandName}`
              : `${product.brandName} · ${product.categoryName}`
          }
          className="w-[min(96vw,960px)]"
        >
          {activeImage && (
            <div className="space-y-4">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-line bg-product-stage">
                <Image
                  src={activeImage.url}
                  alt={activeImage.altText}
                  fill
                  sizes="92vw"
                  className="object-contain p-4"
                />
                {product.images.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous gallery image"
                      onClick={goPrevImage}
                      className="absolute top-1/2 left-3 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/95 text-ink-primary shadow-sm hover:bg-surface"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next gallery image"
                      onClick={goNextImage}
                      className="absolute top-1/2 right-3 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/95 text-ink-primary shadow-sm hover:bg-surface"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </>
                )}
              </div>

              {product.images.length > 1 && (
                <div className="flex justify-center gap-2 overflow-x-auto pb-1">
                  {product.images.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      className={cn(
                        "relative h-14 w-16 shrink-0 overflow-hidden rounded-lg border bg-product-stage",
                        idx === activeIndex
                          ? "border-brand-primary ring-2 ring-brand-primary/30"
                          : "border-line opacity-70 hover:opacity-100"
                      )}
                    >
                      <Image
                        src={img.url}
                        alt={img.altText}
                        fill
                        sizes="64px"
                        className="object-contain p-1"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Sticky Mobile Buy Bar — sits cleanly above MobileBottomNav */}
      <div className="fixed inset-x-0 bottom-16 z-30 border-t border-line bg-surface/96 px-3.5 py-2.5 shadow-[0_-6px_18px_rgba(15,23,42,0.08)] backdrop-blur-md md:hidden">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="price-numeric truncate font-display text-base font-extrabold leading-tight text-ink-primary">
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
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              size="default"
              variant="outline"
              disabled={!stockStatus.canAddToCart}
              onClick={() => addToCart(cardPayload)}
              aria-label="Add to Cart"
              className="h-10 px-3"
            >
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              size="default"
              variant="accent"
              disabled={!stockStatus.canAddToCart}
              onClick={handleBuyNow}
              className="h-10 px-4 text-xs font-bold"
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{stockStatus.canAddToCart ? "Buy Now" : "Unavailable"}</span>
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
