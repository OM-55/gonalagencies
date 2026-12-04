"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  CheckCircle2,
  Heart,
  ImageIcon,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import type { ProductCardData } from "@/lib/config/store";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { calculateDiscountPercent, cn, formatINR } from "@/lib/utils";

export interface CartLineItem {
  product: ProductCardData;
  quantity: number;
}

const CART_STORAGE_KEY = "gonal_cart_v1";
const WISHLIST_STORAGE_KEY = "gonal_wishlist_v1";

interface StorefrontStateContextValue {
  cartItems: CartLineItem[];
  cartCount: number;
  cartSubtotal: number;
  wishlistItems: ProductCardData[];
  wishlistIds: string[];
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  toggleWishlist: (product: ProductCardData) => void;
  addToCart: (product: ProductCardData) => void;
  updateCartQuantity: (productId: string, nextQty: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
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
  const [cartItems, setCartItems] = React.useState<CartLineItem[]>([]);
  const [wishlistItems, setWishlistItems] = React.useState<ProductCardData[]>(
    []
  );
  const [hydrated, setHydrated] = React.useState(false);
  const [cartDrawerOpen, setCartDrawerOpen] = React.useState(false);
  const [quickViewProduct, setQuickViewProduct] =
    React.useState<ProductCardData | null>(null);
  const [toastText, setToastText] = React.useState<string | null>(null);
  const toastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  React.useEffect(() => {
    try {
      const savedCart = window.localStorage.getItem(CART_STORAGE_KEY);
      if (savedCart) {
        const parsed = JSON.parse(savedCart) as CartLineItem[];
        if (Array.isArray(parsed)) setCartItems(parsed);
      }
      const savedWishlist = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
      if (savedWishlist) {
        const parsed = JSON.parse(savedWishlist) as ProductCardData[];
        if (Array.isArray(parsed)) setWishlistItems(parsed);
      }
    } catch {
      // Ignore malformed local storage
    } finally {
      setHydrated(true);
    }
  }, []);

  React.useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // Ignore storage quota errors
    }
  }, [cartItems, hydrated]);

  React.useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        WISHLIST_STORAGE_KEY,
        JSON.stringify(wishlistItems)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [wishlistItems, hydrated]);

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
      setWishlistItems((prev) => {
        const exists = prev.some((item) => item.id === product.id);
        showToast(
          exists
            ? `Removed "${product.title}" from wishlist`
            : `Saved "${product.title}" to wishlist`
        );
        return exists
          ? prev.filter((item) => item.id !== product.id)
          : [...prev, product];
      });
    },
    [showToast]
  );

  const addToCart = React.useCallback(
    (product: ProductCardData) => {
      setCartItems((prev) => {
        const existing = prev.find((line) => line.product.id === product.id);
        if (existing) {
          return prev.map((line) =>
            line.product.id === product.id
              ? { ...line, quantity: Math.min(20, line.quantity + 1) }
              : line
          );
        }
        return [...prev, { product, quantity: 1 }];
      });
      showToast(`Added "${product.title}" to cart`);
    },
    [showToast]
  );

  const updateCartQuantity = React.useCallback(
    (productId: string, nextQty: number) => {
      setCartItems((prev) => {
        if (nextQty <= 0) {
          return prev.filter((line) => line.product.id !== productId);
        }
        return prev.map((line) =>
          line.product.id === productId
            ? { ...line, quantity: Math.min(20, nextQty) }
            : line
        );
      });
    },
    []
  );

  const removeFromCart = React.useCallback((productId: string) => {
    setCartItems((prev) => prev.filter((line) => line.product.id !== productId));
  }, []);

  const clearCart = React.useCallback(() => {
    setCartItems([]);
  }, []);

  const openQuickView = React.useCallback((product: ProductCardData) => {
    setQuickViewProduct(product);
  }, []);

  const wishlistIds = React.useMemo(
    () => wishlistItems.map((item) => item.id),
    [wishlistItems]
  );

  const isWishlisted = React.useCallback(
    (id: string) => wishlistIds.includes(id),
    [wishlistIds]
  );

  const cartCount = React.useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const cartSubtotal = React.useMemo(
    () =>
      cartItems.reduce(
        (sum, item) => sum + (item.product.offerPrice ?? 0) * item.quantity,
        0
      ),
    [cartItems]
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
        cartItems,
        cartCount,
        cartSubtotal,
        wishlistItems,
        wishlistIds,
        cartDrawerOpen,
        setCartDrawerOpen,
        toggleWishlist,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        openQuickView,
        isWishlisted,
      }}
    >
      {children}

      {/* Slide-Over Shopping Cart Drawer */}
      <Sheet open={cartDrawerOpen} onOpenChange={setCartDrawerOpen}>
        <SheetContent side="right" title={`Shopping Cart (${cartCount})`}>
          {cartItems.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 py-12 text-center">
              <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-subtle text-brand-primary">
                <ShoppingCart className="h-6 w-6" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <p className="font-display text-base font-bold text-ink-primary">
                  Your cart is empty
                </p>
                <p className="max-w-xs text-sm text-ink-secondary">
                  Browse our appliances and add items to review quantities and
                  totals here.
                </p>
              </div>
              <Button
                asChild
                variant="accent"
                onClick={() => setCartDrawerOpen(false)}
              >
                <Link href="/products">Browse Appliances</Link>
              </Button>
            </div>
          ) : (
            <div className="flex h-full flex-col justify-between gap-4">
              <div className="space-y-3">
                {cartItems.map(({ product, quantity }) => (
                  <div
                    key={product.id}
                    className="flex gap-3 rounded-token-md border border-line bg-canvas p-3"
                  >
                    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-token-sm bg-product-stage">
                      {product.imageUrl ? (
                        <Image
                          src={product.imageUrl}
                          alt={product.title}
                          fill
                          sizes="64px"
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-slate-400">
                          <ImageIcon className="h-5 w-5" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="line-clamp-2 text-sm font-semibold text-ink-primary">
                        {product.title}
                      </p>
                      <p className="price-numeric text-xs font-bold text-ink-primary">
                        {product.offerPrice !== null
                          ? formatINR(product.offerPrice)
                          : "In-Store Pricing"}
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="inline-flex items-center rounded-token-sm border border-line bg-surface">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() =>
                              updateCartQuantity(product.id, quantity - 1)
                            }
                            className="inline-flex h-8 w-8 items-center justify-center hover:bg-subtle"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="price-numeric px-2.5 text-xs font-bold">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            onClick={() =>
                              updateCartQuantity(product.id, quantity + 1)
                            }
                            className="inline-flex h-8 w-8 items-center justify-center hover:bg-subtle"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${product.title}`}
                          onClick={() => removeFromCart(product.id)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-token-sm text-status-danger hover:bg-status-danger-bg"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-3 border-t border-line pt-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-ink-secondary">Estimated Subtotal</span>
                  <span className="price-numeric font-display text-lg font-bold text-ink-primary">
                    {cartSubtotal > 0 ? formatINR(cartSubtotal) : "Confirmed in store"}
                  </span>
                </div>
                <p className="text-xs text-ink-secondary">
                  Final prices and stock are always verified server-side at
                  checkout.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    asChild
                    variant="outline"
                    onClick={() => setCartDrawerOpen(false)}
                  >
                    <Link href="/cart">Full Cart</Link>
                  </Button>
                  <Button
                    asChild
                    variant="accent"
                    onClick={() => setCartDrawerOpen(false)}
                  >
                    <Link href="/cart">Review Order</Link>
                  </Button>
                </div>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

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
