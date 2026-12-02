"use client";

import * as React from "react";
import Image from "next/image";
import { CheckCircle2, Heart, ImageIcon, ShoppingCart } from "lucide-react";
import type { ProductCardData } from "@/lib/config/store";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { calculateDiscountPercent, cn, formatINR } from "@/lib/utils";

interface StorefrontStateContextValue {
  cartCount: number;
  wishlistIds: string[];
  toggleWishlist: (product: ProductCardData) => void;
  addToCart: (product: ProductCardData) => void;
  openQuickView: (product: ProductCardData) => void;
  isWishlisted: (id: string) => boolean;
}

const StorefrontStateContext =
  React.createContext<StorefrontStateContextValue | null>(null);

export function StorefrontStateProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [cartCount, setCartCount] = React.useState(0);
  const [wishlistIds, setWishlistIds] = React.useState<string[]>([]);
  const [quickViewProduct, setQuickViewProduct] =
    React.useState<ProductCardData | null>(null);
  const [toastText, setToastText] = React.useState<string | null>(null);
  const toastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = React.useCallback((message: string) => {
    setToastText(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastText(null), 2600);
  }, []);

  React.useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const toggleWishlist = React.useCallback(
    (product: ProductCardData) => {
      setWishlistIds((prev) => {
        const exists = prev.includes(product.id);
        showToast(
          exists
            ? `Removed "${product.title}" from saved items`
            : `Saved "${product.title}" to wishlist`
        );
        return exists
          ? prev.filter((id) => id !== product.id)
          : [...prev, product.id];
      });
    },
    [showToast]
  );

  const addToCart = React.useCallback(
    (product: ProductCardData) => {
      setCartCount((c) => c + 1);
      showToast(`Added "${product.title}" to cart`);
    },
    [showToast]
  );

  const openQuickView = React.useCallback((product: ProductCardData) => {
    setQuickViewProduct(product);
  }, []);

  const isWishlisted = React.useCallback(
    (id: string) => wishlistIds.includes(id),
    [wishlistIds]
  );

  const quickDiscount =
    quickViewProduct?.mrp && quickViewProduct?.offerPrice
      ? calculateDiscountPercent(
          quickViewProduct.mrp,
          quickViewProduct.offerPrice
        )
      : 0;

  return (
    <StorefrontStateContext.Provider
      value={{
        cartCount,
        wishlistIds,
        toggleWishlist,
        addToCart,
        openQuickView,
        isWishlisted,
      }}
    >
      {children}

      {/* Quick View Modal */}
      <Dialog
        open={quickViewProduct !== null}
        onOpenChange={(open) => {
          if (!open) setQuickViewProduct(null);
        }}
      >
        {quickViewProduct && (
          <DialogContent
            title={quickViewProduct.title}
            description={`${quickViewProduct.brandName} • ${quickViewProduct.categoryName}`}
          >
            <div className="grid gap-6 md:grid-cols-12">
              <div className="md:col-span-5">
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-token-md bg-product-stage">
                  {quickDiscount > 0 && (
                    <Badge
                      variant="success"
                      className="absolute top-2.5 left-2.5 z-10"
                    >
                      {quickDiscount}% OFF
                    </Badge>
                  )}
                  {quickViewProduct.imageUrl ? (
                    <Image
                      src={quickViewProduct.imageUrl}
                      alt={quickViewProduct.title}
                      fill
                      sizes="(max-width: 768px) 86vw, 300px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-400">
                      <ImageIcon className="h-10 w-10" aria-hidden="true" />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-4 md:col-span-7">
                <div className="flex flex-wrap gap-1.5">
                  {quickViewProduct.badges?.map((badge) => (
                    <Badge key={badge} variant="primary">
                      {badge}
                    </Badge>
                  ))}
                  {quickViewProduct.keySpecs.map((spec) => (
                    <Badge key={spec} variant="subtle">
                      {spec}
                    </Badge>
                  ))}
                </div>

                {/* Price or Showroom Price Display */}
                <div className="rounded-token-md border border-line bg-canvas p-3.5">
                  {quickViewProduct.offerPrice !== null ? (
                    <div className="space-y-1">
                      <div className="flex items-baseline gap-2.5">
                        <span className="price-numeric text-2xl font-bold text-ink-primary">
                          {formatINR(quickViewProduct.offerPrice)}
                        </span>
                        {quickViewProduct.mrp !== null &&
                          quickViewProduct.mrp >
                            quickViewProduct.offerPrice && (
                            <span className="price-numeric text-sm text-ink-secondary line-through">
                              {formatINR(quickViewProduct.mrp)}
                            </span>
                          )}
                      </div>
                      {quickViewProduct.mrp !== null &&
                        quickViewProduct.mrp > quickViewProduct.offerPrice && (
                          <p className="price-numeric text-xs font-semibold text-status-success">
                            You save{" "}
                            {formatINR(
                              quickViewProduct.mrp - quickViewProduct.offerPrice
                            )}
                          </p>
                        )}
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-ink-primary">
                        In-Store &amp; Live Catalogue Pricing
                      </p>
                      <p className="text-xs text-ink-secondary">
                        Current model pricing is confirmed directly by the Gonal
                        showroom.
                      </p>
                    </div>
                  )}
                </div>

                {/* Highlights */}
                {quickViewProduct.highlights &&
                  quickViewProduct.highlights.length > 0 && (
                    <ul className="space-y-2 text-sm text-ink-secondary">
                      {quickViewProduct.highlights.map((point) => (
                        <li key={point} className="flex items-start gap-2">
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary"
                            aria-hidden="true"
                          />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                <div className="mt-auto flex flex-wrap gap-2.5 pt-2">
                  <Button
                    variant="accent"
                    className="flex-1"
                    disabled={!quickViewProduct.inStock}
                    onClick={() => {
                      addToCart(quickViewProduct);
                      setQuickViewProduct(null);
                    }}
                  >
                    <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                    <span>Add to Cart</span>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => toggleWishlist(quickViewProduct)}
                    aria-label={
                      isWishlisted(quickViewProduct.id)
                        ? "Remove from wishlist"
                        : "Save to wishlist"
                    }
                  >
                    <Heart
                      className={cn(
                        "h-4 w-4",
                        isWishlisted(quickViewProduct.id) &&
                          "fill-brand-accent text-brand-accent"
                      )}
                      aria-hidden="true"
                    />
                    <span>
                      {isWishlisted(quickViewProduct.id) ? "Saved" : "Save"}
                    </span>
                  </Button>
                </div>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>

      {/* Non-intrusive live toast notification */}
      {toastText && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-20 z-50 flex items-center gap-2 rounded-token-md border border-line bg-surface px-4 py-3 text-sm font-medium text-ink-primary shadow-lg md:bottom-6"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-status-success"
            aria-hidden="true"
          />
          <span>{toastText}</span>
        </div>
      )}
    </StorefrontStateContext.Provider>
  );
}

export function useStorefrontState(): StorefrontStateContextValue {
  const ctx = React.useContext(StorefrontStateContext);
  if (!ctx) {
    throw new Error(
      "useStorefrontState must be used within StorefrontStateProvider"
    );
  }
  return ctx;
}
