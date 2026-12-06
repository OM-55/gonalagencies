"use client";

import * as React from "react";
import Link from "next/link";
import { LayoutGrid, List, PackageOpen } from "lucide-react";
import type { ProductCardData } from "@/lib/config/store";
import { ProductCard } from "./product-card";
import { useStorefrontState } from "./storefront-state-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ProductGridClient({
  products,
  emptyTitle = "No products published in this section yet",
  emptyDescription = "Our showroom team is updating live inventory. Browse other categories or contact the showroom for current model availability.",
}: {
  products: readonly ProductCardData[];
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const [layout, setLayout] = React.useState<"grid" | "list">("grid");
  const {
    addToCart,
    toggleWishlist,
    openQuickView,
    isWishlisted,
    isComparing,
    toggleCompare,
  } = useStorefrontState();

  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 rounded-token-lg border border-line bg-surface px-6 py-14 text-center">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-subtle text-brand-primary">
          <PackageOpen className="h-7 w-7" aria-hidden="true" />
        </span>
        <div className="max-w-md space-y-1.5">
          <h2 className="font-display text-lg font-bold text-ink-primary">
            {emptyTitle}
          </h2>
          <p className="text-sm leading-relaxed text-ink-secondary">
            {emptyDescription}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3 pt-1">
          <Button asChild variant="accent">
            <Link href="/products">Explore All Appliances</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/support">Contact Showroom</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-ink-secondary">
          Showing <strong className="text-ink-primary">{products.length}</strong>{" "}
          appliance{products.length === 1 ? "" : "s"}
        </p>

        <div className="inline-flex rounded-token-md border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => setLayout("grid")}
            aria-label="Grid view"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-token-sm px-2.5 py-1 text-xs font-semibold",
              layout === "grid"
                ? "bg-subtle text-ink-primary"
                : "text-ink-secondary"
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>Grid</span>
          </button>
          <button
            type="button"
            onClick={() => setLayout("list")}
            aria-label="List view"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-token-sm px-2.5 py-1 text-xs font-semibold",
              layout === "list"
                ? "bg-subtle text-ink-primary"
                : "text-ink-secondary"
            )}
          >
            <List className="h-3.5 w-3.5" />
            <span>List</span>
          </button>
        </div>
      </div>

      {layout === "list" ? (
        <div className="space-y-3">
          {products.map((product) => (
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
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => (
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
