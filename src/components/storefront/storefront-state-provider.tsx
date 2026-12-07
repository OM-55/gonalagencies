"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Heart,
  ImageIcon,
  Minus,
  Plus,
  Scale,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import type {
  ProductCardData,
  StorefrontCustomerSummary,
} from "@/lib/config/store";
import { getStockStatus } from "@/lib/catalog/stock";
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
const COMPARE_STORAGE_KEY = "gonal_compare_v1";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_COMPARE_ITEMS = 3;

interface StorefrontStateContextValue {
  customer: StorefrontCustomerSummary | null;
  hydrated: boolean;
  cartItems: CartLineItem[];
  cartCount: number;
  cartSubtotal: number;
  wishlistItems: ProductCardData[];
  wishlistIds: string[];
  compareItems: ProductCardData[];
  compareIds: string[];
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  toggleWishlist: (product: ProductCardData) => void;
  toggleCompare: (product: ProductCardData) => void;
  removeFromCompare: (productId: string) => void;
  clearCompare: () => void;
  addToCart: (product: ProductCardData) => void;
  updateCartQuantity: (productId: string, nextQty: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  refreshCustomerSync: () => Promise<void>;
  openQuickView: (product: ProductCardData) => void;
  isWishlisted: (id: string) => boolean;
  isComparing: (id: string) => boolean;
}

const StorefrontStateContext =
  React.createContext<StorefrontStateContextValue | null>(null);

export function StorefrontStateProvider({
  initialCustomer = null,
  children,
}: {
  initialCustomer?: StorefrontCustomerSummary | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [customer, setCustomer] =
    React.useState<StorefrontCustomerSummary | null>(initialCustomer);
  const [cartItems, setCartItems] = React.useState<CartLineItem[]>([]);
  const [wishlistItems, setWishlistItems] = React.useState<ProductCardData[]>(
    []
  );
  const [compareItems, setCompareItems] = React.useState<ProductCardData[]>([]);
  const [hydrated, setHydrated] = React.useState(false);
  const [cartDrawerOpen, setCartDrawerOpen] = React.useState(false);
  const [quickViewProduct, setQuickViewProduct] =
    React.useState<ProductCardData | null>(null);
  const [toastText, setToastText] = React.useState<string | null>(null);
  const toastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const syncedUserIdRef = React.useRef<string | null>(null);
  const cartItemsRef = React.useRef<CartLineItem[]>([]);
  const wishlistItemsRef = React.useRef<ProductCardData[]>([]);

  React.useEffect(() => {
    cartItemsRef.current = cartItems;
  }, [cartItems]);

  React.useEffect(() => {
    wishlistItemsRef.current = wishlistItems;
  }, [wishlistItems]);

  React.useEffect(() => {
    setCustomer(initialCustomer);
  }, [initialCustomer]);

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

  // Load Compare list from localStorage once on mount
  React.useEffect(() => {
    try {
      const savedCompare = window.localStorage.getItem(COMPARE_STORAGE_KEY);
      if (savedCompare) {
        const parsed = JSON.parse(savedCompare) as ProductCardData[];
        if (Array.isArray(parsed)) {
          setCompareItems(parsed.slice(0, MAX_COMPARE_ITEMS));
        }
      }
    } catch {
      // Ignore malformed compare storage
    }
  }, []);

  // Hydrate Guest (localStorage) OR Authenticated Customer (PostgreSQL + Guest Merge)
  React.useEffect(() => {
    let cancelled = false;

    const loadGuestState = () => {
      try {
        const savedCart = window.localStorage.getItem(CART_STORAGE_KEY);
        if (savedCart) {
          const parsed = JSON.parse(savedCart) as CartLineItem[];
          setCartItems(Array.isArray(parsed) ? parsed : []);
        } else {
          setCartItems([]);
        }
        const savedWishlist = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
        if (savedWishlist) {
          const parsed = JSON.parse(savedWishlist) as ProductCardData[];
          setWishlistItems(Array.isArray(parsed) ? parsed : []);
        } else {
          setWishlistItems([]);
        }
      } catch {
        setCartItems([]);
        setWishlistItems([]);
      } finally {
        if (!cancelled) setHydrated(true);
      }
    };

    if (!customer) {
      syncedUserIdRef.current = null;
      loadGuestState();
      return () => {
        cancelled = true;
      };
    }

    // Authenticated customer: merge any guest localStorage items once, then hydrate from DB
    if (syncedUserIdRef.current === customer.userId) {
      setHydrated(true);
      return () => {
        cancelled = true;
      };
    }
    syncedUserIdRef.current = customer.userId;

    const syncCustomerAccount = async () => {
      try {
        let guestCartPayload: { productId: string; quantity: number }[] = [];
        let guestWishlistIds: string[] = [];

        try {
          const rawCart = window.localStorage.getItem(CART_STORAGE_KEY);
          if (rawCart) {
            const parsed = JSON.parse(rawCart) as CartLineItem[];
            if (Array.isArray(parsed)) {
              guestCartPayload = parsed
                .filter(
                  (line) =>
                    line?.product &&
                    !line.product.isDemoFixture &&
                    UUID_REGEX.test(line.product.id) &&
                    typeof line.quantity === "number" &&
                    line.quantity > 0
                )
                .map((line) => ({
                  productId: line.product.id,
                  quantity: Math.min(20, Math.floor(line.quantity)),
                }));
            }
          }
          const rawWish = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
          if (rawWish) {
            const parsed = JSON.parse(rawWish) as ProductCardData[];
            if (Array.isArray(parsed)) {
              guestWishlistIds = parsed
                .filter(
                  (item) =>
                    item && !item.isDemoFixture && UUID_REGEX.test(item.id)
                )
                .map((item) => item.id);
            }
          }
        } catch {
          // Ignore malformed guest storage
        }

        const hasGuestItems =
          guestCartPayload.length > 0 || guestWishlistIds.length > 0;

        const res = hasGuestItems
          ? await fetch("/api/customer/sync", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "merge",
                cart: guestCartPayload,
                wishlist: guestWishlistIds,
              }),
            })
          : await fetch("/api/customer/sync", { cache: "no-store" });

        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          authenticated?: boolean;
          cartItems?: CartLineItem[];
          wishlistItems?: ProductCardData[];
        };

        if (cancelled) return;
        if (data.authenticated) {
          setCartItems(data.cartItems ?? []);
          setWishlistItems(data.wishlistItems ?? []);

          if (hasGuestItems) {
            try {
              window.localStorage.removeItem(CART_STORAGE_KEY);
              window.localStorage.removeItem(WISHLIST_STORAGE_KEY);
            } catch {
              // Ignore storage cleanup errors
            }
            showToast("Saved your guest items to your account");
          }
        }
      } catch {
        // Keep current state on transient network failure
      } finally {
        if (!cancelled) setHydrated(true);
      }
    };

    void syncCustomerAccount();

    return () => {
      cancelled = true;
    };
  }, [customer, showToast]);

  // Persist to localStorage ONLY for guest visitors (prevents leaking authenticated user data across sessions)
  React.useEffect(() => {
    if (!hydrated || customer) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // Ignore storage quota errors
    }
  }, [cartItems, hydrated, customer]);

  React.useEffect(() => {
    if (!hydrated || customer) return;
    try {
      window.localStorage.setItem(
        WISHLIST_STORAGE_KEY,
        JSON.stringify(wishlistItems)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [wishlistItems, hydrated, customer]);

  React.useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        COMPARE_STORAGE_KEY,
        JSON.stringify(compareItems)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [compareItems, hydrated]);

  const sendCustomerSync = React.useCallback(
    async (payload: Record<string, unknown>) => {
      try {
        const res = await fetch("/api/customer/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          authenticated?: boolean;
          cartItems?: CartLineItem[];
          wishlistItems?: ProductCardData[];
        };
        if (data.authenticated) {
          if (data.cartItems) setCartItems(data.cartItems);
          if (data.wishlistItems) setWishlistItems(data.wishlistItems);
        }
      } catch {
        // Optimistic UI stays intact on transient error
      }
    },
    []
  );

  const toggleWishlist = React.useCallback(
    (product: ProductCardData) => {
      const currentlySaved = wishlistItemsRef.current.some(
        (item) => item.id === product.id
      );
      const nextSaved = !currentlySaved;

      setWishlistItems((prev) => {
        const exists = prev.some((item) => item.id === product.id);
        if (nextSaved && !exists) return [...prev, product];
        if (!nextSaved && exists) {
          return prev.filter((item) => item.id !== product.id);
        }
        return prev;
      });

      showToast(
        nextSaved
          ? `Saved "${product.title}" to wishlist`
          : `Removed "${product.title}" from wishlist`
      );

      if (customer && !product.isDemoFixture && UUID_REGEX.test(product.id)) {
        void sendCustomerSync({
          action: "wishlist_set",
          productId: product.id,
          saved: nextSaved,
        });
      }
    },
    [customer, sendCustomerSync, showToast]
  );

  const toggleCompare = React.useCallback(
    (product: ProductCardData) => {
      setCompareItems((prev) => {
        const exists = prev.some((item) => item.id === product.id);
        if (exists) {
          showToast(`Removed "${product.title}" from compare`);
          return prev.filter((item) => item.id !== product.id);
        }
        if (prev.length >= MAX_COMPARE_ITEMS) {
          showToast(
            `You can compare up to ${MAX_COMPARE_ITEMS} appliances at a time.`
          );
          return prev;
        }
        showToast(
          `Added "${product.title}" to compare (${prev.length + 1}/${MAX_COMPARE_ITEMS})`
        );
        return [...prev, product];
      });
    },
    [showToast]
  );

  const removeFromCompare = React.useCallback((productId: string) => {
    setCompareItems((prev) => prev.filter((item) => item.id !== productId));
  }, []);

  const clearCompare = React.useCallback(() => {
    setCompareItems([]);
  }, []);

  const addToCart = React.useCallback(
    (product: ProductCardData) => {
      const existing = cartItemsRef.current.find(
        (line) => line.product.id === product.id
      );
      const nextQty = Math.min(20, (existing?.quantity ?? 0) + 1);

      setCartItems((prev) => {
        const found = prev.find((line) => line.product.id === product.id);
        if (found) {
          return prev.map((line) =>
            line.product.id === product.id
              ? { ...line, quantity: Math.min(20, line.quantity + 1) }
              : line
          );
        }
        return [...prev, { product, quantity: 1 }];
      });
      showToast(`Added "${product.title}" to cart`);

      if (customer && !product.isDemoFixture && UUID_REGEX.test(product.id)) {
        void sendCustomerSync({
          action: "cart_set",
          productId: product.id,
          quantity: nextQty,
        });
      }
    },
    [customer, sendCustomerSync, showToast]
  );

  const updateCartQuantity = React.useCallback(
    (productId: string, nextQty: number) => {
      const clamped = Math.min(20, nextQty);
      setCartItems((prev) => {
        if (clamped <= 0) {
          return prev.filter((line) => line.product.id !== productId);
        }
        return prev.map((line) =>
          line.product.id === productId
            ? { ...line, quantity: clamped }
            : line
        );
      });

      if (customer && UUID_REGEX.test(productId)) {
        void sendCustomerSync(
          clamped <= 0
            ? { action: "cart_remove", productId }
            : { action: "cart_set", productId, quantity: clamped }
        );
      }
    },
    [customer, sendCustomerSync]
  );

  const removeFromCart = React.useCallback(
    (productId: string) => {
      setCartItems((prev) =>
        prev.filter((line) => line.product.id !== productId)
      );
      if (customer && UUID_REGEX.test(productId)) {
        void sendCustomerSync({ action: "cart_remove", productId });
      }
    },
    [customer, sendCustomerSync]
  );

  const clearCart = React.useCallback(() => {
    setCartItems([]);
    if (customer) {
      void sendCustomerSync({ action: "cart_clear" });
    }
  }, [customer, sendCustomerSync]);

  const refreshCustomerSync = React.useCallback(async () => {
    if (!customer) return;
    try {
      const res = await fetch("/api/customer/sync", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        authenticated?: boolean;
        cartItems?: CartLineItem[];
        wishlistItems?: ProductCardData[];
      };
      if (data.authenticated) {
        setCartItems(data.cartItems ?? []);
        setWishlistItems(data.wishlistItems ?? []);
      }
    } catch {
      // Ignore transient refresh failure
    }
  }, [customer]);

  const openQuickView = React.useCallback((product: ProductCardData) => {
    setQuickViewProduct(product);
  }, []);

  const wishlistIds = React.useMemo(
    () => wishlistItems.map((item) => item.id),
    [wishlistItems]
  );

  const compareIds = React.useMemo(
    () => compareItems.map((item) => item.id),
    [compareItems]
  );

  const isWishlisted = React.useCallback(
    (id: string) => wishlistIds.includes(id),
    [wishlistIds]
  );

  const isComparing = React.useCallback(
    (id: string) => compareIds.includes(id),
    [compareIds]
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
  const quickStockStatus = quickViewProduct
    ? getStockStatus({
        inStock: quickViewProduct.inStock,
        stockQty: quickViewProduct.stockQty,
        lowStockThreshold: quickViewProduct.lowStockThreshold,
        allowBackorder: quickViewProduct.allowBackorder,
      })
    : null;

  const compareHref =
    compareIds.length > 0
      ? `/compare?ids=${encodeURIComponent(compareIds.join(","))}`
      : "/compare";

  const contextValue = React.useMemo<StorefrontStateContextValue>(
    () => ({
      customer,
      hydrated,
      cartItems,
      cartCount,
      cartSubtotal,
      wishlistItems,
      wishlistIds,
      compareItems,
      compareIds,
      cartDrawerOpen,
      setCartDrawerOpen,
      toggleWishlist,
      toggleCompare,
      removeFromCompare,
      clearCompare,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      clearCart,
      refreshCustomerSync,
      openQuickView,
      isWishlisted,
      isComparing,
    }),
    [
      customer,
      hydrated,
      cartItems,
      cartCount,
      cartSubtotal,
      wishlistItems,
      wishlistIds,
      compareItems,
      compareIds,
      cartDrawerOpen,
      toggleWishlist,
      toggleCompare,
      removeFromCompare,
      clearCompare,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      clearCart,
      refreshCustomerSync,
      openQuickView,
      isWishlisted,
      isComparing,
    ]
  );

  return (
    <StorefrontStateContext.Provider value={contextValue}>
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
                    {cartSubtotal > 0
                      ? formatINR(cartSubtotal)
                      : "Confirmed in store"}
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
                    <Link href="/checkout">Checkout</Link>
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
                  {quickStockStatus && (
                    <div className="mt-2.5 border-t border-line pt-2 text-xs">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 font-semibold",
                          quickStockStatus.tone === "success"
                            ? "text-status-success"
                            : quickStockStatus.tone === "warning"
                              ? "text-status-warning"
                              : "text-status-danger"
                        )}
                      >
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            quickStockStatus.tone === "success"
                              ? "bg-status-success"
                              : quickStockStatus.tone === "warning"
                                ? "bg-status-warning"
                                : "bg-status-danger"
                          )}
                          aria-hidden="true"
                        />
                        {quickStockStatus.label}
                      </span>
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

                <div className="mt-auto space-y-2.5 pt-2">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="accent"
                      className="flex-1"
                      disabled={!(quickStockStatus?.canAddToCart ?? quickViewProduct.inStock)}
                      onClick={() => {
                        addToCart(quickViewProduct);
                        setQuickViewProduct(null);
                      }}
                    >
                      <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                      <span>{quickStockStatus?.ctaLabel ?? "Add to Cart"}</span>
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
                    </Button>
                    {!quickViewProduct.isDemoFixture && (
                      <Button
                        variant={
                          isComparing(quickViewProduct.id)
                            ? "primary"
                            : "outline"
                        }
                        onClick={() => toggleCompare(quickViewProduct)}
                        aria-label="Compare appliance"
                      >
                        <Scale className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    )}
                  </div>

                  {!quickViewProduct.isDemoFixture && (
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => setQuickViewProduct(null)}
                    >
                      <Link href={`/products/${quickViewProduct.slug}`}>
                        <span>View Full Specifications &amp; Details</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>

      {/* Floating Compare Bar (visible when 1-3 real appliances selected, hidden on /compare) */}
      {compareItems.length > 0 && pathname !== "/compare" && (
        <div className="fixed inset-x-3 bottom-20 z-30 mx-auto max-w-3xl rounded-token-lg border border-line bg-surface p-3 shadow-xl md:bottom-5 md:bg-surface/95 md:backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto no-scrollbar">
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-token-sm bg-brand-primary/10 px-2.5 py-1 text-xs font-bold text-brand-primary">
                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Compare ({compareItems.length}/{MAX_COMPARE_ITEMS})
                </span>
              </span>
              {compareItems.map((item) => (
                <span
                  key={item.id}
                  className="inline-flex max-w-[180px] shrink-0 items-center gap-1.5 rounded-full border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-ink-primary"
                >
                  <span className="truncate">{item.title}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${item.title} from compare`}
                    onClick={() => removeFromCompare(item.id)}
                    className="text-ink-secondary hover:text-status-danger"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Button size="sm" variant="ghost" onClick={clearCompare}>
                Clear
              </Button>
              <Button asChild size="sm" variant="accent">
                <Link href={compareHref}>
                  <span>Compare Now</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      )}

      {toastText && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-3.5 bottom-20 z-50 flex items-center gap-2 rounded-token-md border border-line bg-surface px-4 py-3 text-sm font-medium text-ink-primary shadow-lg sm:inset-x-auto sm:right-4 md:bottom-6"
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
