"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Heart, LogIn } from "lucide-react";
import { ProductCard } from "@/components/storefront/product-card";
import { useStorefrontState } from "@/components/storefront/storefront-state-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function WishlistPage() {
  const {
    customer,
    wishlistItems,
    addToCart,
    toggleWishlist,
    openQuickView,
    isWishlisted,
    isComparing,
    toggleCompare,
  } = useStorefrontState();

  return (
    <div className="mx-auto max-w-[1360px] space-y-6 px-3.5 py-5 sm:space-y-8 sm:px-4 sm:py-9 lg:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4 sm:pb-5">
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-primary">
            <span className="inline-block h-[2px] w-5 rounded-full bg-brand-accent" />
            <span>Saved Items</span>
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-extrabold tracking-[-0.025em] text-ink-primary sm:text-3xl">
              Your Wishlist ({wishlistItems.length})
            </h1>
            {customer && (
              <Badge variant="success" className="gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Synced to Account</span>
              </Badge>
            )}
          </div>
        </div>
        {!customer && (
          <Button asChild variant="outline" size="sm">
            <Link href="/login?next=/wishlist">
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Sign In to Sync Wishlist</span>
            </Link>
          </Button>
        )}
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
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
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
