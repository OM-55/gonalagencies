"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  CheckCircle2,
  ImageIcon,
  Loader2,
  Lock,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Truck,
  X,
} from "lucide-react";
import type { CustomerAddress } from "@/lib/account/server";
import type { CheckoutValidationSummary } from "@/lib/checkout/server";
import type { PaymentOptionPublic } from "@/lib/payments/types";
import {
  saveAddressAction,
  type AccountActionResult,
} from "@/app/(storefront)/account/actions";
import { useStorefrontState } from "@/components/storefront/storefront-state-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn, formatINR } from "@/lib/utils";

const INITIAL_ADDR_STATE: AccountActionResult = { error: null, success: null };

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function CheckoutClient({
  customerName,
  customerPhone,
  initialAddresses,
  initialValidation,
  paymentOptions,
}: {
  customerName: string | null;
  customerPhone: string | null;
  initialAddresses: CustomerAddress[];
  initialValidation: CheckoutValidationSummary;
  paymentOptions: PaymentOptionPublic[];
}) {
  const router = useRouter();
  const { refreshCustomerSync } = useStorefrontState();

  const [validation, setValidation] =
    React.useState<CheckoutValidationSummary>(initialValidation);
  const [validating, setValidating] = React.useState(false);

  const defaultAddr =
    initialAddresses.find((a) => a.isDefault) ?? initialAddresses[0] ?? null;
  const [selectedAddressId, setSelectedAddressId] = React.useState<string>(
    defaultAddr?.id ?? ""
  );
  const [showAddAddress, setShowAddAddress] = React.useState(
    initialAddresses.length === 0
  );

  // Sync selectedAddressId when a newly added address arrives via router.refresh()
  React.useEffect(() => {
    if (
      initialAddresses.length > 0 &&
      !initialAddresses.some((a) => a.id === selectedAddressId)
    ) {
      const next =
        initialAddresses.find((a) => a.isDefault) ?? initialAddresses[0];
      setSelectedAddressId(next.id);
    }
  }, [initialAddresses, selectedAddressId]);

  const [addressFormState, addressFormAction, isSavingAddress] =
    React.useActionState(saveAddressAction, INITIAL_ADDR_STATE);

  React.useEffect(() => {
    if (addressFormState.success) {
      setShowAddAddress(false);
      router.refresh();
    }
  }, [addressFormState.success, router]);

  const firstEnabledPayment =
    paymentOptions.find((p) => p.enabled)?.id ?? "cod";
  const [selectedProvider, setSelectedProvider] =
    React.useState<string>(firstEnabledPayment);
  const [notes, setNotes] = React.useState("");

  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  // One stable idempotency key per checkout attempt prevents duplicate orders on retries/double-clicks
  const idempotencyKeyRef = React.useRef<string>("");
  React.useEffect(() => {
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = generateIdempotencyKey();
    }
  }, []);

  const handleRevalidateCart = async () => {
    setValidating(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/checkout/validate", { cache: "no-store" });
      if (res.ok) {
        const next = (await res.json()) as CheckoutValidationSummary;
        setValidation(next);
      }
    } finally {
      setValidating(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (submitting) return;
    setSubmitError(null);

    if (!selectedAddressId) {
      setSubmitError("Please select or add a delivery address first.");
      return;
    }

    if (!validation.canCheckout) {
      setSubmitError(
        validation.issues[0] ??
          "Please resolve cart availability issues before placing your order."
      );
      return;
    }

    const key = idempotencyKeyRef.current || generateIdempotencyKey();
    idempotencyKeyRef.current = key;

    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout/place-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          addressId: selectedAddressId,
          paymentProvider: selectedProvider,
          idempotencyKey: key,
          notes: notes.trim() || undefined,
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        issues?: string[];
        orderNumber?: string;
      };

      if (!res.ok || !data.orderNumber) {
        setSubmitError(data.error ?? "Could not place your order. Please retry.");
        // If conflict (stock/price changed), re-fetch live cart validation immediately
        if (res.status === 409) {
          void handleRevalidateCart();
        }
        return;
      }

      // Sync empty cart state into Header/Provider and redirect to Order Confirmation
      await refreshCustomerSync();
      router.push(
        `/checkout/success?order=${encodeURIComponent(data.orderNumber)}`
      );
      router.refresh();
    } catch {
      setSubmitError(
        "Network interruption while placing your order. Click Place Order again — duplicate orders are automatically prevented."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (validation.items.length === 0) {
    return (
      <Card className="flex flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-subtle text-brand-primary">
          <ShoppingCart className="h-7 w-7" aria-hidden="true" />
        </span>
        <div className="max-w-md space-y-1.5">
          <h2 className="font-display text-xl font-bold text-ink-primary">
            Your cart is empty
          </h2>
          <p className="text-sm text-ink-secondary">
            Add at least one available appliance to your cart before proceeding
            to checkout.
          </p>
        </div>
        <Button asChild size="lg" variant="accent">
          <Link href="/products">
            <span>Browse Appliances</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </Card>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
      {/* Left 7 Columns: Delivery Address, Payment Method, Notes */}
      <div className="space-y-6 lg:col-span-7">
        {/* Validation Alerts */}
        {validation.issues.length > 0 && (
          <div
            role="alert"
            className="space-y-2.5 rounded-token-lg border border-status-danger/40 bg-status-danger-bg p-4 text-sm text-status-danger"
          >
            <div className="flex items-start gap-2.5 font-semibold">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Please update your cart before placing this order:</span>
            </div>
            <ul className="list-disc space-y-1 pl-8 text-xs sm:text-sm">
              {validation.issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2 pl-7 pt-1">
              <Button asChild size="sm" variant="outline" className="bg-surface text-ink-primary">
                <Link href="/cart">Review &amp; Update Cart</Link>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={validating}
                onClick={handleRevalidateCart}
                className="bg-surface text-ink-primary"
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", validating && "animate-spin")}
                />
                <span>Re-check Availability</span>
              </Button>
            </div>
          </div>
        )}

        {/* Step 1: Delivery Address */}
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
            <CardTitle className="flex items-center gap-2 text-lg">
              <MapPin className="h-5 w-5 text-brand-primary" aria-hidden="true" />
              <span>1. Delivery Address</span>
            </CardTitle>
            {!showAddAddress && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowAddAddress(true)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add New Address</span>
              </Button>
            )}
          </CardHeader>

          <CardContent className="space-y-4 pt-5">
            {initialAddresses.length > 0 && (
              <div className="space-y-3" role="radiogroup" aria-label="Saved delivery addresses">
                {initialAddresses.map((addr) => {
                  const selected = selectedAddressId === addr.id;
                  return (
                    <label
                      key={addr.id}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-token-md border p-4 transition-colors",
                        selected
                          ? "border-brand-primary bg-brand-primary/[0.04]"
                          : "border-line bg-canvas hover:border-brand-primary/40"
                      )}
                    >
                      <input
                        type="radio"
                        name="deliveryAddress"
                        value={addr.id}
                        checked={selected}
                        onChange={() => setSelectedAddressId(addr.id)}
                        className="mt-1 h-4 w-4 accent-brand-primary"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="subtle">{addr.label}</Badge>
                          <span className="font-display text-sm font-bold text-ink-primary">
                            {addr.recipientName}
                          </span>
                          {addr.isDefault && (
                            <Badge variant="primary">Default</Badge>
                          )}
                        </div>
                        <p className="text-sm text-ink-primary">
                          {addr.line1}
                          {addr.line2 ? `, ${addr.line2}` : ""}
                        </p>
                        {addr.landmark && (
                          <p className="text-xs text-ink-secondary">
                            Landmark: {addr.landmark}
                          </p>
                        )}
                        <p className="text-sm text-ink-secondary">
                          {addr.city}, {addr.state} –{" "}
                          <span className="price-numeric font-semibold text-ink-primary">
                            {addr.pincode}
                          </span>
                        </p>
                        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{addr.phone}</span>
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            {/* Inline Add New Address Form */}
            {showAddAddress && (
              <div className="rounded-token-md border border-brand-primary/30 bg-subtle/40 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-ink-primary">
                    Add Delivery Address
                  </h3>
                  {initialAddresses.length > 0 && (
                    <button
                      type="button"
                      aria-label="Close new address form"
                      onClick={() => setShowAddAddress(false)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-secondary hover:bg-subtle"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {addressFormState.error && (
                  <div
                    role="alert"
                    className="mb-3 flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-xs text-status-danger"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{addressFormState.error}</span>
                  </div>
                )}

                <form action={addressFormAction} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <label htmlFor="chk-label" className="block text-xs font-semibold text-ink-primary">
                        Label *
                      </label>
                      <Input id="chk-label" name="label" required defaultValue="Home" placeholder="Home / Work" />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="chk-recipient" className="block text-xs font-semibold text-ink-primary">
                        Recipient Name *
                      </label>
                      <Input
                        id="chk-recipient"
                        name="recipientName"
                        required
                        defaultValue={customerName ?? ""}
                        placeholder="Full name"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="chk-phone" className="block text-xs font-semibold text-ink-primary">
                        Phone Number *
                      </label>
                      <Input
                        id="chk-phone"
                        name="phone"
                        type="tel"
                        required
                        defaultValue={customerPhone ?? ""}
                        placeholder="10-digit mobile"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="chk-line1" className="block text-xs font-semibold text-ink-primary">
                      House / Flat No., Building, Street *
                    </label>
                    <Input id="chk-line1" name="line1" required placeholder="House 14, Main Road" />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label htmlFor="chk-line2" className="block text-xs font-semibold text-ink-primary">
                        Area / Locality (optional)
                      </label>
                      <Input id="chk-line2" name="line2" placeholder="Colony or village" />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="chk-landmark" className="block text-xs font-semibold text-ink-primary">
                        Landmark (optional)
                      </label>
                      <Input id="chk-landmark" name="landmark" placeholder="Near bus stand" />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <label htmlFor="chk-city" className="block text-xs font-semibold text-ink-primary">
                        City / Town *
                      </label>
                      <Input id="chk-city" name="city" required placeholder="Pune" />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="chk-state" className="block text-xs font-semibold text-ink-primary">
                        State *
                      </label>
                      <Input id="chk-state" name="state" required placeholder="Maharashtra" />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="chk-pincode" className="block text-xs font-semibold text-ink-primary">
                        6-Digit PIN *
                      </label>
                      <Input
                        id="chk-pincode"
                        name="pincode"
                        required
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        placeholder="411001"
                      />
                    </div>
                  </div>

                  <label className="flex min-h-[34px] cursor-pointer items-center gap-2 text-xs font-medium text-ink-primary">
                    <input
                      type="checkbox"
                      name="isDefault"
                      defaultChecked={initialAddresses.length === 0}
                      className="h-4 w-4 rounded border-line accent-brand-primary"
                    />
                    <span>Save as default delivery address</span>
                  </label>

                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" size="sm" variant="primary" disabled={isSavingAddress}>
                      {isSavingAddress ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Saving…</span>
                        </>
                      ) : (
                        <span>Save &amp; Use This Address</span>
                      )}
                    </Button>
                    {initialAddresses.length > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setShowAddAddress(false)}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                </form>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Step 2: Payment Method */}
        <Card>
          <CardHeader className="border-b border-line pb-4">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Banknote className="h-5 w-5 text-brand-primary" aria-hidden="true" />
              <span>2. Payment Method</span>
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-3 pt-5">
            {paymentOptions.map((option) => {
              const selected = selectedProvider === option.id && option.enabled;
              return (
                <label
                  key={option.id}
                  className={cn(
                    "flex items-start gap-3 rounded-token-md border p-4 transition-colors",
                    !option.enabled
                      ? "cursor-not-allowed border-line bg-subtle/40 opacity-70"
                      : selected
                        ? "cursor-pointer border-brand-primary bg-brand-primary/[0.04]"
                        : "cursor-pointer border-line bg-canvas hover:border-brand-primary/40"
                  )}
                >
                  <input
                    type="radio"
                    name="paymentProvider"
                    value={option.id}
                    disabled={!option.enabled}
                    checked={selected}
                    onChange={() => setSelectedProvider(option.id)}
                    className="mt-1 h-4 w-4 accent-brand-primary"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {option.method === "cod" ? (
                        <Banknote className="h-4 w-4 text-brand-primary" aria-hidden="true" />
                      ) : (
                        <Smartphone className="h-4 w-4 text-brand-primary" aria-hidden="true" />
                      )}
                      <span className="font-display text-sm font-bold text-ink-primary">
                        {option.label}
                      </span>
                      <Badge variant={option.enabled ? "success" : "subtle"}>
                        {option.badge}
                      </Badge>
                    </div>
                    <p className="text-xs leading-relaxed text-ink-secondary">
                      {option.description}
                    </p>
                    {!option.enabled && option.disabledReason && (
                      <p className="text-xs font-medium text-ink-secondary">
                        {option.disabledReason}
                      </p>
                    )}
                  </div>
                </label>
              );
            })}
          </CardContent>
        </Card>

        {/* Step 3: Delivery Notes */}
        <Card>
          <CardHeader className="border-b border-line pb-4">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Truck className="h-5 w-5 text-brand-primary" aria-hidden="true" />
              <span>3. Delivery &amp; Installation Notes (Optional)</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            <textarea
              id="checkout-notes"
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Preferred delivery time, floor/elevator note, or installation request..."
              className="w-full rounded-token-md border border-line bg-canvas px-3 py-2.5 text-sm text-ink-primary placeholder:text-ink-secondary/70 focus:border-brand-primary focus:outline-none"
            />
          </CardContent>
        </Card>
      </div>

      {/* Right 5 Columns: Live Server-Verified Order Summary */}
      <div className="lg:col-span-5">
        <Card className="sticky top-24 space-y-5 p-6">
          <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
            <h2 className="font-display text-lg font-bold text-ink-primary">
              Order Summary ({validation.itemCount})
            </h2>
            <button
              type="button"
              onClick={handleRevalidateCart}
              disabled={validating}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary hover:underline"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", validating && "animate-spin")}
                aria-hidden="true"
              />
              <span>Refresh Prices</span>
            </button>
          </div>

          {/* Itemized Cart Preview */}
          <ul className="max-h-72 divide-y divide-line overflow-y-auto pr-1">
            {validation.items.map((item) => (
              <li
                key={item.productId}
                className={cn(
                  "flex gap-3 py-3 first:pt-0 last:pb-0",
                  !item.isValid && "opacity-75"
                )}
              >
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-token-sm border border-line bg-product-stage">
                  {item.imageUrl ? (
                    <Image
                      src={item.imageUrl}
                      alt={item.title}
                      fill
                      sizes="64px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-ink-secondary">
                      <ImageIcon className="h-5 w-5" aria-hidden="true" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="truncate font-display text-sm font-semibold text-ink-primary">
                    {item.title}
                  </p>
                  <p className="text-xs text-ink-secondary">
                    {item.brandName} · Qty {item.quantity} ·{" "}
                    <span
                      className={cn(
                        "font-semibold",
                        item.isValid
                          ? "text-status-success"
                          : "text-status-danger"
                      )}
                    >
                      {item.stockLabel}
                    </span>
                  </p>
                  {item.deliveryInfo && (
                    <p className="truncate text-[11px] text-ink-secondary">
                      {item.deliveryInfo}
                    </p>
                  )}
                  {item.issue && (
                    <p className="text-xs font-medium text-status-danger">
                      {item.issue}
                    </p>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <p className="price-numeric text-sm font-bold text-ink-primary">
                    {formatINR(item.lineTotal)}
                  </p>
                  {item.unitMrp > item.unitPrice && (
                    <p className="price-numeric text-[11px] text-ink-secondary line-through">
                      {formatINR(item.unitMrp * item.quantity)}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {/* Price Breakdown */}
          <div className="space-y-2 border-y border-line py-4 text-sm">
            <div className="flex justify-between">
              <span className="text-ink-secondary">
                Subtotal ({validation.itemCount} item
                {validation.itemCount === 1 ? "" : "s"})
              </span>
              <span className="price-numeric font-semibold text-ink-primary">
                {formatINR(validation.subtotal)}
              </span>
            </div>
            {validation.totalSavings > 0 && (
              <div className="flex justify-between text-status-success">
                <span>MRP Savings</span>
                <span className="price-numeric font-semibold">
                  −{formatINR(validation.totalSavings)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-ink-secondary">Showroom Local Delivery</span>
              <span className="font-semibold text-status-success">
                {validation.deliveryFee === 0
                  ? "FREE"
                  : formatINR(validation.deliveryFee)}
              </span>
            </div>
            <div className="flex justify-between border-t border-line pt-3 text-base font-bold text-ink-primary">
              <span>Final Payable Amount</span>
              <span className="price-numeric font-display text-xl">
                {formatINR(validation.payableTotal)}
              </span>
            </div>
          </div>

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-sm text-status-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <Button
            type="button"
            size="lg"
            variant="accent"
            disabled={
              submitting || !validation.canCheckout || !selectedAddressId
            }
            onClick={handlePlaceOrder}
            className="w-full"
          >
            {submitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>Verifying Stock &amp; Placing Order…</span>
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>
                  Place Order · {formatINR(validation.payableTotal)}
                </span>
              </>
            )}
          </Button>

          <div className="space-y-1.5 rounded-token-md bg-subtle p-3 text-xs text-ink-secondary">
            <p className="flex items-center gap-2 font-semibold text-ink-primary">
              <ShieldCheck
                className="h-4 w-4 shrink-0 text-brand-primary"
                aria-hidden="true"
              />
              <span>Server-Verified Pricing &amp; Duplicate Protection</span>
            </p>
            <p className="flex items-start gap-2">
              <CheckCircle2
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-success"
                aria-hidden="true"
              />
              <span>
                Final stock and selling prices are atomically verified on our
                server before confirming your order.
              </span>
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
