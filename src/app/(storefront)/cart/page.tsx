"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Heart,
  ImageIcon,
  LogIn,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { useStorefrontState } from "@/components/storefront/storefront-state-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatINR } from "@/lib/utils";

export default function CartPage() {
  const {
    customer,
    cartItems,
    cartCount,
    cartSubtotal,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    toggleWishlist,
    isWishlisted,
  } = useStorefrontState();

  return (
    <div className="mx-auto max-w-[1360px] space-y-8 px-4 py-8 sm:py-10 lg:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-5">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
            Shopping Cart
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-3xl font-bold text-ink-primary">
              Your Cart ({cartCount})
            </h1>
            {customer && (
              <Badge variant="success" className="gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Synced to Account</span>
              </Badge>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!customer && (
            <Button asChild variant="outline" size="sm">
              <Link href="/login?next=/cart">
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Sign In to Sync Cart</span>
              </Link>
            </Button>
          )}
          {cartItems.length > 0 && (
            <Button variant="outline" size="sm" onClick={clearCart}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Clear Cart</span>
            </Button>
          )}
        </div>
      </div>

      {cartItems.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-4 px-6 py-16 text-center">
          <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-subtle text-brand-primary">
            <ShoppingCart className="h-7 w-7" aria-hidden="true" />
          </span>
          <div className="max-w-md space-y-1.5">
            <h2 className="font-display text-xl font-bold text-ink-primary">
              Your cart is currently empty
            </h2>
            <p className="text-sm text-ink-secondary">
              Explore refrigerators, washing machines, air conditioners, TVs,
              fans, and air coolers to add items to your cart.
            </p>
          </div>
          <Button asChild size="lg" variant="accent">
            <Link href="/products">
              <span>Browse Appliances</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </Card>
      ) : (
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {cartItems.map(({ product, quantity }) => (
              <Card key={product.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-token-md bg-product-stage">
                  {product.imageUrl ? (
                    <Image
                      src={product.imageUrl}
                      alt={product.title}
                      fill
                      sizes="112px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-400">
                      <ImageIcon className="h-7 w-7" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-brand-primary">
                    {product.brandName}
                  </p>
                  <h2 className="font-display text-base font-bold text-ink-primary">
                    {product.title}
                  </h2>
                  <p className="price-numeric text-base font-bold text-ink-primary">
                    {product.offerPrice !== null
                      ? formatINR(product.offerPrice)
                      : "In-Store Pricing"}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <div className="inline-flex items-center rounded-token-md border border-line bg-canvas">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() =>
                          updateCartQuantity(product.id, quantity - 1)
                        }
                        className="inline-flex h-10 w-10 items-center justify-center hover:bg-subtle"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="price-numeric px-3 text-sm font-bold">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() =>
                          updateCartQuantity(product.id, quantity + 1)
                        }
                        className="inline-flex h-10 w-10 items-center justify-center hover:bg-subtle"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (!isWishlisted(product.id)) {
                          toggleWishlist(product);
                        }
                        removeFromCart(product.id);
                      }}
                    >
                      <Heart className="h-4 w-4" aria-hidden="true" />
                      <span>Move to Wishlist</span>
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => removeFromCart(product.id)}
                      className="text-status-danger hover:bg-status-danger-bg"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>Remove</span>
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <div className="lg:col-span-4">
            <Card className="sticky top-24 space-y-4 p-6">
              <h2 className="font-display text-lg font-bold text-ink-primary">
                Order Summary
              </h2>
              <div className="space-y-2 border-y border-line py-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Items ({cartCount})</span>
                  <span className="price-numeric font-semibold text-ink-primary">
                    {cartSubtotal > 0
                      ? formatINR(cartSubtotal)
                      : "Confirmed by showroom"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Delivery &amp; Setup</span>
                  <span className="font-medium text-ink-secondary">
                    Confirmed at checkout
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-token-md bg-subtle p-3 text-xs text-ink-secondary">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <span>
                  Prices, discounts, and live stock quantities are validated
                  server-side before order placement.
                </span>
              </div>

              <Button asChild size="lg" variant="accent" className="w-full">
                <Link href="/checkout">
                  <span>Proceed to Checkout</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              {!customer && (
                <p className="text-center text-xs text-ink-secondary">
                  Guest checkout enabled — no account required.
                </p>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
