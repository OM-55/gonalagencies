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
    <div className="mx-auto max-w-[1360px] space-y-6 px-3.5 py-5 sm:space-y-8 sm:px-4 sm:py-9 lg:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4 sm:pb-5">
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-primary">
            <span className="inline-block h-[2px] w-5 rounded-full bg-brand-accent" />
            <span>Shopping Bag</span>
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-extrabold tracking-[-0.025em] text-ink-primary sm:text-3xl">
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
        <div className="grid gap-6 sm:gap-8 lg:grid-cols-12">
          <div className="space-y-3 sm:space-y-4 lg:col-span-8">
            {cartItems.map(({ product, quantity }) => (
              <Card
                key={product.id}
                className="flex gap-3.5 rounded-2xl p-3.5 sm:items-center sm:gap-5 sm:p-5"
              >
                <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-product-stage ring-1 ring-inset ring-black/[0.05] sm:h-28 sm:w-28">
                  {product.imageUrl ? (
                    <Image
                      src={product.imageUrl}
                      alt={product.title}
                      fill
                      sizes="(max-width: 640px) 96px, 112px"
                      className="object-contain p-2"
                    />
                  ) : (
                    <div
                      className="flex h-full w-full items-center justify-center"
                      style={{
                        backgroundImage:
                          "radial-gradient(color-mix(in srgb, var(--text-primary) 9%, transparent) 1px, transparent 1px)",
                        backgroundSize: "10px 10px",
                      }}
                    >
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-brand-primary shadow-xs">
                        <ImageIcon className="h-5 w-5" aria-hidden="true" />
                      </span>
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1 sm:space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-primary sm:text-xs">
                    {product.brandName}
                  </p>
                  <h2 className="line-clamp-2 font-display text-sm font-bold text-ink-primary sm:text-base">
                    {product.title}
                  </h2>
                  <p className="price-numeric text-sm font-bold text-ink-primary sm:text-base">
                    {product.offerPrice !== null
                      ? formatINR(product.offerPrice)
                      : "In-Store Pricing"}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1.5 sm:gap-3 sm:pt-2">
                    <div className="inline-flex items-center rounded-token-md border border-line bg-canvas">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() =>
                          updateCartQuantity(product.id, quantity - 1)
                        }
                        className="inline-flex h-9 w-9 items-center justify-center hover:bg-subtle sm:h-10 sm:w-10"
                      >
                        <Minus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </button>
                      <span className="price-numeric px-2.5 text-sm font-bold sm:px-3">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() =>
                          updateCartQuantity(product.id, quantity + 1)
                        }
                        className="inline-flex h-9 w-9 items-center justify-center hover:bg-subtle sm:h-10 sm:w-10"
                      >
                        <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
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
                      className="min-h-[36px] px-2.5 text-xs"
                    >
                      <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Move to Wishlist</span>
                      <span className="sm:hidden">Save</span>
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => removeFromCart(product.id)}
                      className="min-h-[36px] px-2.5 text-xs text-status-danger hover:bg-status-danger-bg"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remove</span>
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <div className="lg:col-span-4">
            <Card className="sticky top-24 space-y-4 overflow-hidden rounded-2xl border-t-2 border-t-brand-accent p-6">
              <h2 className="font-display text-lg font-extrabold tracking-tight text-ink-primary">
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
