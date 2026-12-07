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
  LogIn,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Truck,
  UserCheck,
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
import { GuestSignInPrompt } from "@/components/storefront/checkout/guest-signin-prompt";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn, formatINR } from "@/lib/utils";

const INITIAL_ADDR_STATE: AccountActionResult = { error: null, success: null };
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GUEST_CHECKOUT_DRAFT_KEY = "gonal_guest_checkout_draft_v1";
const CHECKOUT_IDEM_KEY = "gonal_checkout_idem_v1";

const EMPTY_VALIDATION: CheckoutValidationSummary = {
  items: [],
  itemCount: 0,
  subtotal: 0,
  mrpTotal: 0,
  totalSavings: 0,
  deliveryFee: 0,
  payableTotal: 0,
  canCheckout: false,
  issues: [],
};

interface GuestFormState {
  fullName: string;
  phone: string;
  email: string;
  line1: string;
  line2: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
}

const INITIAL_GUEST_FORM: GuestFormState = {
  fullName: "",
  phone: "",
  email: "",
  line1: "",
  line2: "",
  landmark: "",
  city: "",
  state: "",
  pincode: "",
};

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function normalizeClientIndianMobile(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10 && /^[6-9]/.test(digits)) return digits;
  if (digits.length === 11 && digits.startsWith("0") && /^[6-9]/.test(digits.slice(1))) {
    return digits.slice(1);
  }
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  return null;
}

function validateGuestFormFields(form: GuestFormState): Partial<Record<keyof GuestFormState, string>> {
  const errors: Partial<Record<keyof GuestFormState, string>> = {};

  if (form.fullName.trim().length < 2) {
    errors.fullName = "Enter your full name (at least 2 characters).";
  }
  if (!normalizeClientIndianMobile(form.phone)) {
    errors.phone = "Enter a valid 10-digit Indian mobile number (starts with 6–9).";
  }
  if (
    form.email.trim().length > 0 &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())
  ) {
    errors.email = "Enter a valid email address or leave this blank.";
  }
  if (form.line1.trim().length < 4) {
    errors.line1 = "Enter house/flat number, building, and street address.";
  }
  if (form.city.trim().length < 2) {
    errors.city = "Enter your city or town.";
  }
  if (form.state.trim().length < 2) {
    errors.state = "Enter your state.";
  }
  if (!/^[0-9]{6}$/.test(form.pincode.trim())) {
    errors.pincode = "PIN code must be exactly 6 digits.";
  }

  return errors;
}

export function CheckoutClient({
  isGuest,
  customerName,
  customerPhone,
  initialAddresses,
  initialValidation,
  paymentOptions,
}: {
  isGuest: boolean;
  customerName: string | null;
  customerPhone: string | null;
  initialAddresses: CustomerAddress[];
  initialValidation: CheckoutValidationSummary | null;
  paymentOptions: PaymentOptionPublic[];
}) {
  const router = useRouter();
  const { cartItems, hydrated, clearCart, refreshCustomerSync } =
    useStorefrontState();

  const [validation, setValidation] =
    React.useState<CheckoutValidationSummary>(
      initialValidation ?? EMPTY_VALIDATION
    );
  const [validating, setValidating] = React.useState(isGuest);
  const [guestValidationLoaded, setGuestValidationLoaded] =
    React.useState(!isGuest);

  // Guest form state + automatic sessionStorage progress preservation
  const [guestForm, setGuestForm] =
    React.useState<GuestFormState>(INITIAL_GUEST_FORM);
  const [draftLoaded, setDraftLoaded] = React.useState(!isGuest);
  const [draftRestored, setDraftRestored] = React.useState(false);
  const [guestFieldErrors, setGuestFieldErrors] = React.useState<
    Partial<Record<keyof GuestFormState, string>>
  >({});

  // Signed-in address selection state
  const defaultAddr =
    initialAddresses.find((a) => a.isDefault) ?? initialAddresses[0] ?? null;
  const [selectedAddressId, setSelectedAddressId] = React.useState<string>(
    defaultAddr?.id ?? ""
  );
  const [showAddAddress, setShowAddAddress] = React.useState(
    !isGuest && initialAddresses.length === 0
  );

  React.useEffect(() => {
    if (
      !isGuest &&
      initialAddresses.length > 0 &&
      !initialAddresses.some((a) => a.id === selectedAddressId)
    ) {
      const next =
        initialAddresses.find((a) => a.isDefault) ?? initialAddresses[0];
      setSelectedAddressId(next.id);
    }
  }, [isGuest, initialAddresses, selectedAddressId]);

  const [addressFormState, addressFormAction, isSavingAddress] =
    React.useActionState(saveAddressAction, INITIAL_ADDR_STATE);

  React.useEffect(() => {
    if (addressFormState.success) {
      setShowAddAddress(false);
      router.refresh();
    }
  }, [addressFormState, router]);

  const firstEnabledPayment =
    paymentOptions.find((p) => p.enabled)?.id ?? "cod";
  const [selectedProvider, setSelectedProvider] =
    React.useState<string>(firstEnabledPayment);
  const [notes, setNotes] = React.useState("");

  // Restore saved guest checkout draft on mount (survives page refresh & back-navigation)
  React.useEffect(() => {
    if (!isGuest) {
      setDraftLoaded(true);
      return;
    }
    try {
      const raw = window.sessionStorage.getItem(GUEST_CHECKOUT_DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          guestForm?: Partial<GuestFormState>;
          notes?: string;
          selectedProvider?: string;
        };
        if (parsed.guestForm && typeof parsed.guestForm === "object") {
          const merged: GuestFormState = {
            ...INITIAL_GUEST_FORM,
            fullName: String(parsed.guestForm.fullName ?? ""),
            phone: String(parsed.guestForm.phone ?? ""),
            email: String(parsed.guestForm.email ?? ""),
            line1: String(parsed.guestForm.line1 ?? ""),
            line2: String(parsed.guestForm.line2 ?? ""),
            landmark: String(parsed.guestForm.landmark ?? ""),
            city: String(parsed.guestForm.city ?? ""),
            state: String(parsed.guestForm.state ?? ""),
            pincode: String(parsed.guestForm.pincode ?? ""),
          };
          const hasAnyValue = Object.values(merged).some(
            (v) => v.trim().length > 0
          );
          if (hasAnyValue) {
            setGuestForm(merged);
            setDraftRestored(true);
          }
        }
        if (typeof parsed.notes === "string" && parsed.notes.length > 0) {
          setNotes(parsed.notes);
        }
        if (
          typeof parsed.selectedProvider === "string" &&
          paymentOptions.some(
            (opt) => opt.id === parsed.selectedProvider && opt.enabled
          )
        ) {
          setSelectedProvider(parsed.selectedProvider);
        }
      }
    } catch {
      // Ignore malformed session draft
    } finally {
      setDraftLoaded(true);
    }
  }, [isGuest, paymentOptions]);

  // Persist guest form & delivery notes in sessionStorage on every edit
  React.useEffect(() => {
    if (!isGuest || !draftLoaded) return;
    try {
      const hasAnyValue =
        Object.values(guestForm).some((v) => v.trim().length > 0) ||
        notes.trim().length > 0;
      if (hasAnyValue) {
        window.sessionStorage.setItem(
          GUEST_CHECKOUT_DRAFT_KEY,
          JSON.stringify({ guestForm, notes, selectedProvider })
        );
      } else {
        window.sessionStorage.removeItem(GUEST_CHECKOUT_DRAFT_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [isGuest, draftLoaded, guestForm, notes, selectedProvider]);

  const handleClearGuestDraft = () => {
    setGuestForm(INITIAL_GUEST_FORM);
    setNotes("");
    setGuestFieldErrors({});
    setDraftRestored(false);
    setSubmitError(null);
    try {
      window.sessionStorage.removeItem(GUEST_CHECKOUT_DRAFT_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  // Build live guest cart items payload (only real DB UUIDs)
  const guestValidCartPayload = React.useMemo(
    () =>
      cartItems
        .filter(
          (line) =>
            !line.product.isDemoFixture &&
            UUID_REGEX.test(line.product.id) &&
            line.quantity > 0
        )
        .map((line) => ({
          productId: line.product.id,
          quantity: Math.min(20, Math.floor(line.quantity)),
        })),
    [cartItems]
  );

  const guestCartKey = React.useMemo(
    () => JSON.stringify(guestValidCartPayload),
    [guestValidCartPayload]
  );

  // Cart-fingerprinted idempotency key survives refreshes/interrupted checkout for the
  // same cart (preventing duplicate orders) while generating a fresh key if cart changes.
  const idempotencyKeyRef = React.useRef<string>("");
  const cartFingerprint = isGuest
    ? `guest:${guestCartKey}`
    : `user:${validation.items.map((i) => `${i.productId}:${i.quantity}`).join(",")}`;

  React.useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(CHECKOUT_IDEM_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { sig?: string; key?: string };
        if (parsed.sig === cartFingerprint && parsed.key) {
          idempotencyKeyRef.current = parsed.key;
          return;
        }
      }
      const nextKey = generateIdempotencyKey();
      idempotencyKeyRef.current = nextKey;
      window.sessionStorage.setItem(
        CHECKOUT_IDEM_KEY,
        JSON.stringify({ sig: cartFingerprint, key: nextKey })
      );
    } catch {
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current = generateIdempotencyKey();
      }
    }
  }, [cartFingerprint]);

  const runLiveValidation = React.useCallback(async () => {
    setValidating(true);
    setSubmitError(null);
    try {
      if (isGuest) {
        if (guestValidCartPayload.length === 0) {
          setValidation(EMPTY_VALIDATION);
          setGuestValidationLoaded(true);
          return;
        }
        const res = await fetch("/api/checkout/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ items: guestValidCartPayload }),
        });
        if (res.ok) {
          const next = (await res.json()) as CheckoutValidationSummary;
          setValidation(next);
        }
        setGuestValidationLoaded(true);
      } else {
        const res = await fetch("/api/checkout/validate", { cache: "no-store" });
        if (res.ok) {
          const next = (await res.json()) as CheckoutValidationSummary;
          setValidation(next);
        }
      }
    } finally {
      setValidating(false);
    }
  }, [isGuest, guestValidCartPayload]);

  // Trigger live DB validation for guest cart once localStorage finishes hydrating
  React.useEffect(() => {
    if (!isGuest || !hydrated) return;
    void runLiveValidation();
  }, [isGuest, hydrated, guestCartKey, runLiveValidation]);

  const updateGuestField = <K extends keyof GuestFormState>(
    field: K,
    value: GuestFormState[K]
  ) => {
    setGuestForm((prev) => ({ ...prev, [field]: value }));
    if (guestFieldErrors[field]) {
      setGuestFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handlePlaceOrder = async () => {
    if (submitting) return;
    setSubmitError(null);

    if (!validation.canCheckout) {
      setSubmitError(
        validation.issues[0] ??
          "Please resolve cart availability issues before placing your order."
      );
      return;
    }

    if (isGuest) {
      const errors = validateGuestFormFields(guestForm);
      const firstInvalidKey = Object.keys(errors)[0] as
        | keyof GuestFormState
        | undefined;
      if (firstInvalidKey) {
        setGuestFieldErrors(errors);
        setSubmitError(
          errors[firstInvalidKey] ??
            "Please complete all required delivery details."
        );
        const invalidEl = document.getElementById(`guest-${firstInvalidKey}`);
        if (invalidEl) {
          invalidEl.scrollIntoView({ behavior: "smooth", block: "center" });
          invalidEl.focus();
        }
        return;
      }
    } else if (!selectedAddressId) {
      setSubmitError("Please select or add a delivery address first.");
      return;
    }

    const key = idempotencyKeyRef.current || generateIdempotencyKey();
    idempotencyKeyRef.current = key;

    setSubmitting(true);
    try {
      const payload = isGuest
        ? {
            guest: {
              fullName: guestForm.fullName.trim(),
              phone: guestForm.phone.trim(),
              email: guestForm.email.trim() || undefined,
              line1: guestForm.line1.trim(),
              line2: guestForm.line2.trim() || undefined,
              landmark: guestForm.landmark.trim() || undefined,
              city: guestForm.city.trim(),
              state: guestForm.state.trim(),
              pincode: guestForm.pincode.trim(),
            },
            items: guestValidCartPayload,
            paymentProvider: selectedProvider,
            idempotencyKey: key,
            notes: notes.trim() || undefined,
          }
        : {
            addressId: selectedAddressId,
            paymentProvider: selectedProvider,
            idempotencyKey: key,
            notes: notes.trim() || undefined,
          };

      const res = await fetch("/api/checkout/place-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        error?: string;
        issues?: string[];
        orderNumber?: string;
      };

      if (!res.ok || !data.orderNumber) {
        setSubmitError(
          data.error ?? "Could not place your order. Please retry."
        );
        if (res.status === 409) {
          void runLiveValidation();
        }
        return;
      }

      // Clear saved checkout draft, idempotency token, and local/account cart on success
      try {
        window.sessionStorage.removeItem(GUEST_CHECKOUT_DRAFT_KEY);
        window.sessionStorage.removeItem(CHECKOUT_IDEM_KEY);
      } catch {
        // Ignore storage cleanup errors
      }

      if (isGuest) {
        clearCart();
      } else {
        await refreshCustomerSync();
      }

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

  // Loading state while guest cart hydrates & validates against live DB
  if (isGuest && (!hydrated || !guestValidationLoaded)) {
    return (
      <Card className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
        <Loader2
          className="h-8 w-8 animate-spin text-brand-primary"
          aria-hidden="true"
        />
        <p className="font-display text-base font-bold text-ink-primary">
          Verifying live prices &amp; stock…
        </p>
        <p className="text-sm text-ink-secondary">
          Checking your cart against current showroom availability.
        </p>
      </Card>
    );
  }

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
    <>
      {/* Optional Sign-In Prompt for Guest Shoppers (shown at most once per session) */}
      <GuestSignInPrompt enabled={isGuest && validation.items.length > 0} />

      <div className="grid gap-6 sm:gap-8 lg:grid-cols-12 lg:items-start">
        {/* Compact Mobile Order Payable Strip (visible above delivery form on <lg) */}
        <div className="flex items-center justify-between gap-3 rounded-token-md border border-line bg-surface px-4 py-3 lg:hidden">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink-secondary">
              Order Summary ({validation.itemCount} item
              {validation.itemCount === 1 ? "" : "s"})
            </p>
            <p className="text-[11px] text-status-success font-medium">
              {validation.deliveryFee === 0
                ? "FREE Showroom Delivery"
                : `Delivery ${formatINR(validation.deliveryFee)}`}
            </p>
          </div>
          <p className="price-numeric shrink-0 font-display text-lg font-bold text-ink-primary">
            {formatINR(validation.payableTotal)}
          </p>
        </div>

        {/* Left 7 Columns: Delivery Address, Payment Method, Notes */}
        <div className="min-w-0 space-y-5 sm:space-y-6 lg:col-span-7">
          {/* Guest Convenience Strip */}
          {isGuest && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-token-lg border border-brand-primary/25 bg-brand-primary/[0.04] px-4 py-3 text-sm">
              <div className="flex items-center gap-2.5 text-ink-primary">
                <UserCheck
                  className="h-4 w-4 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <span>
                  <strong>Checking out as Guest</strong> — no account needed.
                </span>
              </div>
              <Link
                href="/login?next=/checkout"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-primary hover:underline"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Have an account? Sign in</span>
              </Link>
            </div>
          )}

          {/* Validation Alerts */}
          {validation.issues.length > 0 && (
            <div
              role="alert"
              className="space-y-2.5 rounded-token-lg border border-status-danger/40 bg-status-danger-bg p-4 text-sm text-status-danger"
            >
              <div className="flex items-start gap-2.5 font-semibold">
                <AlertCircle
                  className="mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
                <span>Please update your cart before placing this order:</span>
              </div>
              <ul className="list-disc space-y-1 pl-8 text-xs sm:text-sm">
                {validation.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2 pl-7 pt-1">
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="bg-surface text-ink-primary"
                >
                  <Link href="/cart">Review &amp; Update Cart</Link>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={validating}
                  onClick={runLiveValidation}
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

          {/* Step 1: Guest Delivery Form OR Signed-In Saved Addresses */}
          {isGuest ? (
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <MapPin
                    className="h-5 w-5 text-brand-primary"
                    aria-hidden="true"
                  />
                  <span>1. Contact &amp; Delivery Address</span>
                </CardTitle>
                {(draftRestored ||
                  Object.values(guestForm).some((v) => v.trim().length > 0)) && (
                  <div className="flex items-center gap-2">
                    <Badge variant="success" className="text-[11px]">
                      Progress Saved
                    </Badge>
                    <button
                      type="button"
                      onClick={handleClearGuestDraft}
                      className="text-xs font-semibold text-ink-secondary hover:text-status-danger hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </CardHeader>

              <CardContent className="space-y-4 pt-5">
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="guest-fullName"
                      className="block text-xs font-semibold text-ink-primary"
                    >
                      Full Name *
                    </label>
                    <Input
                      id="guest-fullName"
                      name="fullName"
                      autoComplete="name"
                      required
                      value={guestForm.fullName}
                      onChange={(e) =>
                        updateGuestField("fullName", e.target.value)
                      }
                      placeholder="e.g. Rajesh Deshmukh"
                      aria-invalid={Boolean(guestFieldErrors.fullName)}
                    />
                    {guestFieldErrors.fullName && (
                      <p className="text-xs text-status-danger">
                        {guestFieldErrors.fullName}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="guest-phone"
                      className="block text-xs font-semibold text-ink-primary"
                    >
                      Mobile Number (10-digit) *
                    </label>
                    <Input
                      id="guest-phone"
                      name="phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      required
                      value={guestForm.phone}
                      onChange={(e) =>
                        updateGuestField("phone", e.target.value)
                      }
                      placeholder="9876543210"
                      aria-invalid={Boolean(guestFieldErrors.phone)}
                    />
                    {guestFieldErrors.phone ? (
                      <p className="text-xs text-status-danger">
                        {guestFieldErrors.phone}
                      </p>
                    ) : (
                      <p className="text-[11px] text-ink-secondary">
                        Used for delivery coordination &amp; order tracking.
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="guest-email"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    Email Address (Optional)
                  </label>
                  <Input
                    id="guest-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={guestForm.email}
                    onChange={(e) => updateGuestField("email", e.target.value)}
                    placeholder="you@example.com (optional — helps link order later)"
                    aria-invalid={Boolean(guestFieldErrors.email)}
                  />
                  {guestFieldErrors.email && (
                    <p className="text-xs text-status-danger">
                      {guestFieldErrors.email}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="guest-line1"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    House / Flat No., Building, Street *
                  </label>
                  <Input
                    id="guest-line1"
                    name="line1"
                    autoComplete="address-line1"
                    required
                    value={guestForm.line1}
                    onChange={(e) => updateGuestField("line1", e.target.value)}
                    placeholder="House 14, MG Road, Near Central Market"
                    aria-invalid={Boolean(guestFieldErrors.line1)}
                  />
                  {guestFieldErrors.line1 && (
                    <p className="text-xs text-status-danger">
                      {guestFieldErrors.line1}
                    </p>
                  )}
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="guest-line2"
                      className="block text-xs font-semibold text-ink-primary"
                    >
                      Area / Locality (Optional)
                    </label>
                    <Input
                      id="guest-line2"
                      name="line2"
                      autoComplete="address-line2"
                      value={guestForm.line2}
                      onChange={(e) =>
                        updateGuestField("line2", e.target.value)
                      }
                      placeholder="Colony, sector, or village"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="guest-landmark"
                      className="block text-xs font-semibold text-ink-primary"
                    >
                      Landmark (Optional)
                    </label>
                    <Input
                      id="guest-landmark"
                      name="landmark"
                      value={guestForm.landmark}
                      onChange={(e) =>
                        updateGuestField("landmark", e.target.value)
                      }
                      placeholder="Opposite bus stand / near school"
                    />
                  </div>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="guest-city"
                      className="block text-xs font-semibold text-ink-primary"
                    >
                      City / Town *
                    </label>
                    <Input
                      id="guest-city"
                      name="city"
                      autoComplete="address-level2"
                      required
                      value={guestForm.city}
                      onChange={(e) => updateGuestField("city", e.target.value)}
                      placeholder="Pune"
                      aria-invalid={Boolean(guestFieldErrors.city)}
                    />
                    {guestFieldErrors.city && (
                      <p className="text-xs text-status-danger">
                        {guestFieldErrors.city}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="guest-state"
                      className="block text-xs font-semibold text-ink-primary"
                    >
                      State *
                    </label>
                    <Input
                      id="guest-state"
                      name="state"
                      autoComplete="address-level1"
                      required
                      value={guestForm.state}
                      onChange={(e) =>
                        updateGuestField("state", e.target.value)
                      }
                      placeholder="Maharashtra"
                      aria-invalid={Boolean(guestFieldErrors.state)}
                    />
                    {guestFieldErrors.state && (
                      <p className="text-xs text-status-danger">
                        {guestFieldErrors.state}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="guest-pincode"
                      className="block text-xs font-semibold text-ink-primary"
                    >
                      6-Digit PIN Code *
                    </label>
                    <Input
                      id="guest-pincode"
                      name="pincode"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      required
                      maxLength={6}
                      value={guestForm.pincode}
                      onChange={(e) =>
                        updateGuestField(
                          "pincode",
                          e.target.value.replace(/\D/g, "").slice(0, 6)
                        )
                      }
                      placeholder="411001"
                      aria-invalid={Boolean(guestFieldErrors.pincode)}
                    />
                    {guestFieldErrors.pincode && (
                      <p className="text-xs text-status-danger">
                        {guestFieldErrors.pincode}
                      </p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <MapPin
                    className="h-5 w-5 text-brand-primary"
                    aria-hidden="true"
                  />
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
                  <div
                    className="space-y-3"
                    role="radiogroup"
                    aria-label="Saved delivery addresses"
                  >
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
                              <Phone
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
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
                          <label
                            htmlFor="chk-label"
                            className="block text-xs font-semibold text-ink-primary"
                          >
                            Label *
                          </label>
                          <Input
                            id="chk-label"
                            name="label"
                            required
                            defaultValue="Home"
                            placeholder="Home / Work"
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor="chk-recipient"
                            className="block text-xs font-semibold text-ink-primary"
                          >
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
                          <label
                            htmlFor="chk-phone"
                            className="block text-xs font-semibold text-ink-primary"
                          >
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
                        <label
                          htmlFor="chk-line1"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          House / Flat No., Building, Street *
                        </label>
                        <Input
                          id="chk-line1"
                          name="line1"
                          required
                          placeholder="House 14, Main Road"
                        />
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <label
                            htmlFor="chk-line2"
                            className="block text-xs font-semibold text-ink-primary"
                          >
                            Area / Locality (optional)
                          </label>
                          <Input
                            id="chk-line2"
                            name="line2"
                            placeholder="Colony or village"
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor="chk-landmark"
                            className="block text-xs font-semibold text-ink-primary"
                          >
                            Landmark (optional)
                          </label>
                          <Input
                            id="chk-landmark"
                            name="landmark"
                            placeholder="Near bus stand"
                          />
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1">
                          <label
                            htmlFor="chk-city"
                            className="block text-xs font-semibold text-ink-primary"
                          >
                            City / Town *
                          </label>
                          <Input
                            id="chk-city"
                            name="city"
                            required
                            placeholder="Pune"
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor="chk-state"
                            className="block text-xs font-semibold text-ink-primary"
                          >
                            State *
                          </label>
                          <Input
                            id="chk-state"
                            name="state"
                            required
                            placeholder="Maharashtra"
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor="chk-pincode"
                            className="block text-xs font-semibold text-ink-primary"
                          >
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
                        <Button
                          type="submit"
                          size="sm"
                          variant="primary"
                          disabled={isSavingAddress}
                        >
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
          )}

          {/* Step 2: Payment Method */}
          <Card>
            <CardHeader className="border-b border-line pb-4">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Banknote
                  className="h-5 w-5 text-brand-primary"
                  aria-hidden="true"
                />
                <span>2. Payment Method</span>
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-3 pt-5">
              {paymentOptions.map((option) => {
                const selected =
                  selectedProvider === option.id && option.enabled;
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
                          <Banknote
                            className="h-4 w-4 text-brand-primary"
                            aria-hidden="true"
                          />
                        ) : (
                          <Smartphone
                            className="h-4 w-4 text-brand-primary"
                            aria-hidden="true"
                          />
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
                <Truck
                  className="h-5 w-5 text-brand-primary"
                  aria-hidden="true"
                />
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
                onClick={runLiveValidation}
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
                <span className="text-ink-secondary">
                  Showroom Local Delivery
                </span>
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
                submitting ||
                !validation.canCheckout ||
                (!isGuest && !selectedAddressId)
              }
              onClick={handlePlaceOrder}
              className="w-full"
            >
              {submitting ? (
                <>
                  <Loader2
                    className="h-5 w-5 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Verifying Stock &amp; Placing Order…</span>
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isGuest ? "Place Guest Order" : "Place Order"} ·{" "}
                    {formatINR(validation.payableTotal)}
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
    </>
  );
}
