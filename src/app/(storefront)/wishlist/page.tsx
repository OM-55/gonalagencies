"use client";

import Link from "next/link";
import { ArrowRight, Heart } from "lucide-react";
import { ProductCard } from "@/components/storefront/product-card";
import { useStorefrontState } from "@/components/storefront/storefront-state-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function WishlistPage() {
  const {
    wishlistItems,
    addToCart,
    toggleWishlist,
    openQuickView,
    isWishlisted,
    isComparing,
    toggleCompare,
  } = useStorefrontState();

  return (
    <div className="mx-auto max-w-[1360px] space-y-8 px-4 py-8 sm:py-10 lg:px-6">
      <div className="border-b border-line pb-5">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
          Saved Items
        </p>
        <h1 className="font-display text-3xl font-bold text-ink-primary">
          Your Wishlist ({wishlistItems.length})
        </h1>
      </div>

      {wishlistItems.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-4 px-6 py-16 text-center">
          <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-subtle text-brand-primary">
            <Heart className="h-7 w-7" aria-hidden="true" />
          </span>
          <div className="max-w-md space-y-1.5">
            <h2 className="font-display text-xl font-bold text-ink-primary">
              No saved appliances yet
            </h2>
            <p className="text-sm text-ink-secondary">
              Tap the heart icon on any appliance to save it here while you
              compare capacities and features with your family.
            </p>
          </div>
          <Button asChild size="lg" variant="accent">
            <Link href="/products">
              <span>Explore Appliances</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {wishlistItems.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              layout="grid"
              wishlisted={isWishlisted(product.id)}
              onToggleWishlist={toggleWishlist}
              comparing={isComparing(product.id)}
              onToggleCompare={toggleCompare}
              onQuickView={openQuickView}
              onAddToCart={addToCart}
            />
          ))}
        </div>
      )}
    </div>
  );
}
