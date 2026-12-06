"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  Heart,
  ImageIcon,
  ShoppingCart,
} from "lucide-react";
import type { ProductCardData } from "@/lib/config/store";
import { ProductCard } from "@/components/storefront/product-card";
import { useStorefrontState } from "@/components/storefront/storefront-state-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn, formatINR } from "@/lib/utils";

/**
 * Section 3: Bestselling Appliances
 * Desktop: 4-column balanced showcase grid
 * Mobile: Touch-friendly horizontally scrollable snap shelf
 */
export function BestsellersSection({
  products,
}: {
  products: readonly ProductCardData[];
}) {
  const {
    addToCart,
    toggleWishlist,
    openQuickView,
    isWishlisted,
    isComparing,
    toggleCompare,
  } = useStorefrontState();

  if (products.length === 0) return null;

  return (
    <section
      id="bestsellers"
      aria-labelledby="bestsellers-heading"
      className="mx-auto max-w-[1360px] space-y-6 px-4 lg:px-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
            Most Chosen for Daily Use
          </p>
          <h2
            id="bestsellers-heading"
            className="font-display text-2xl font-bold text-ink-primary sm:text-3xl"
          >
            Bestselling Appliances
          </h2>
        </div>
        <Link
          href="#categories"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-primary hover:underline"
        >
          <span>View All Categories</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {/* Horizontal snap scroll on mobile, 4-col grid on desktop */}
      <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 no-scrollbar md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 md:pb-0 lg:grid-cols-4">
        {products.map((product) => (
          <div
            key={product.id}
            className="w-[272px] shrink-0 snap-start sm:w-[290px] md:w-auto"
          >
            <ProductCard
              product={product}
              layout="grid"
              wishlisted={isWishlisted(product.id)}
              onToggleWishlist={toggleWishlist}
              comparing={isComparing(product.id)}
              onToggleCompare={toggleCompare}
              onQuickView={openQuickView}
              onAddToCart={addToCart}
              className="h-full"
            />
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * Section 5: New Arrivals
 * Distinct asymmetric editorial layout:
 * Left: 1 tall showcase card | Right: 3 sleek horizontal list rows
 * Mobile: Horizontal snap scroll so cards remain spacious and effortless to browse
 */
export function NewArrivalsSection({
  products,
}: {
  products: readonly ProductCardData[];
}) {
  const {
    addToCart,
    toggleWishlist,
    openQuickView,
    isWishlisted,
    isComparing,
    toggleCompare,
  } = useStorefrontState();

  if (products.length === 0) return null;

  const [leadProduct, ...restProducts] = products;

  return (
    <section
      id="new-arrivals"
      aria-labelledby="new-arrivals-heading"
      className="border-y border-line bg-surface py-12 md:py-16"
    >
      <div className="mx-auto max-w-[1360px] space-y-6 px-4 lg:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
              Fresh Showroom Additions
            </p>
            <h2
              id="new-arrivals-heading"
              className="font-display text-2xl font-bold text-ink-primary sm:text-3xl"
            >
              New Arrivals
            </h2>
          </div>
          <p className="text-sm text-ink-secondary">
            Modern energy-saving fans, coolers, and kitchen appliances.
          </p>
        </div>

        {/* Mobile horizontal snap shelf */}
        <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 no-scrollbar lg:hidden">
          {products.map((product) => (
            <div
              key={product.id}
              className="w-[272px] shrink-0 snap-start sm:w-[290px]"
            >
              <ProductCard
                product={product}
                layout="grid"
                wishlisted={isWishlisted(product.id)}
                onToggleWishlist={toggleWishlist}
                comparing={isComparing(product.id)}
                onToggleCompare={toggleCompare}
                onQuickView={openQuickView}
                onAddToCart={addToCart}
                className="h-full"
              />
            </div>
          ))}
        </div>

        {/* Desktop Asymmetric Feature + Horizontal List Hybrid */}
        <div className="hidden gap-6 lg:grid lg:grid-cols-12">
          <div className="lg:col-span-5">
            <ProductCard
              product={leadProduct}
              layout="grid"
              wishlisted={isWishlisted(leadProduct.id)}
              onToggleWishlist={toggleWishlist}
              comparing={isComparing(leadProduct.id)}
              onToggleCompare={toggleCompare}
              onQuickView={openQuickView}
              onAddToCart={addToCart}
              className="h-full"
            />
          </div>
          <div className="flex flex-col justify-between gap-4 lg:col-span-7">
            {restProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                layout="list"
                wishlisted={isWishlisted(product.id)}
                onToggleWishlist={toggleWishlist}
                comparing={isComparing(product.id)}
                onToggleCompare={toggleCompare}
                onQuickView={openQuickView}
                onAddToCart={addToCart}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Section 7: Featured Product Showcase
 * Full-width editorial studio spotlight highlighting one flagship appliance category/model.
 */
export function FeaturedShowcaseSection({
  product,
}: {
  product: ProductCardData | null;
}) {
  const { addToCart, toggleWishlist, openQuickView, isWishlisted } =
    useStorefrontState();

  if (!product) return null;
  const saved = isWishlisted(product.id);

  return (
    <section
      id="featured-showcase"
      aria-labelledby="featured-showcase-heading"
      className="border-y border-line bg-surface py-12 md:py-16"
    >
      <div className="mx-auto grid max-w-[1360px] items-center gap-8 px-4 lg:grid-cols-12 lg:gap-12 lg:px-6">
        {/* Large Product Studio Stage */}
        <div className="lg:col-span-6">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-token-lg border border-line bg-product-stage">
            {product.badges?.[0] && (
              <Badge
                variant="primary"
                className="absolute top-4 left-4 z-10 px-3 py-1 text-xs"
              >
                {product.badges[0]}
              </Badge>
            )}

            {product.imageUrl ? (
              <Image
                src={product.imageUrl}
                alt={product.title}
                fill
                sizes="(max-width: 1024px) 100vw, 48vw"
                className="object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-slate-400">
                <ImageIcon className="h-12 w-12" aria-hidden="true" />
              </div>
            )}
          </div>
        </div>

        {/* Editorial Specs & Interactive Actions */}
        <div className="space-y-5 lg:col-span-6">
          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
              {product.brandName}
            </p>
            <h2
              id="featured-showcase-heading"
              className="font-display text-2xl font-bold leading-tight text-ink-primary sm:text-3xl lg:text-4xl"
            >
              {product.title}
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {product.keySpecs.map((spec) => (
              <Badge key={spec} variant="subtle" className="px-3 py-1 text-xs">
                {spec}
              </Badge>
            ))}
          </div>

          {product.highlights && product.highlights.length > 0 && (
            <ul className="space-y-2.5 text-sm leading-relaxed text-ink-secondary sm:text-base">
              {product.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0 text-brand-primary"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}

          {/* Price or Honest Showroom Pricing */}
          <div className="rounded-token-md border border-line bg-canvas p-4">
            {product.offerPrice !== null ? (
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="price-numeric text-2xl font-bold text-ink-primary">
                  {formatINR(product.offerPrice)}
                </span>
                {product.mrp !== null && product.mrp > product.offerPrice && (
                  <span className="price-numeric text-sm text-ink-secondary line-through">
                    {formatINR(product.mrp)}
                  </span>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-ink-primary">
                    {product.availabilityLabel ?? "In-Store & Online Catalogue"}
                  </p>
                  <p className="text-xs text-ink-secondary">
                    {product.deliverySummary ??
                      "Check showroom for current model pricing and room sizing help."}
                  </p>
                </div>
                <Badge variant="success">Showroom Guided</Badge>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              size="lg"
              variant="accent"
              onClick={() => addToCart(product)}
            >
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              <span>Add to Cart</span>
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => openQuickView(product)}
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span>Quick View Details</span>
            </Button>
            <Button
              size="icon"
              variant="outline"
              onClick={() => toggleWishlist(product)}
              aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
              aria-pressed={saved}
            >
              <Heart
                className={cn(
                  "h-5 w-5",
                  saved && "fill-brand-accent text-brand-accent"
                )}
                aria-hidden="true"
              />
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
