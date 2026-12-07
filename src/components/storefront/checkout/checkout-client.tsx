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
  Store,
  Truck,
  UserCheck,
  X,
} from "lucide-react";
import type { CustomerAddress } from "@/lib/account/server";
import type { CheckoutValidationSummary } from "@/lib/checkout/server";
import {
  DEFAULT_DELIVERY_SETTINGS,
  type FulfillmentType,
} from "@/lib/delivery/types";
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
  delivery: {
    fulfillmentType: "delivery",
    pincode: null,
    pincodeEntered: false,
    serviceable: false,
    zoneId: null,
    zoneName: null,
    zoneType: null,
    areaLabel: null,
    deliveryFee: 0,
    pricingSource: "area_rate",
    pricingLabel: "Enter 6-digit PIN to check delivery",
    freeDeliveryThreshold: null,
    etaLabel: null,
    codAllowed: true,
    blockingReason: null,
    statusMessage:
      "Enter your 6-digit delivery PIN code to check delivery availability and charges.",
    storePickupEnabled: DEFAULT_DELIVERY_SETTINGS.storePickupEnabled,
    storePickupLabel: DEFAULT_DELIVERY_SETTINGS.storePickupLabel,
    storePickupAddress: DEFAULT_DELIVERY_SETTINGS.storePickupAddress,
    storePickupInstructions: DEFAULT_DELIVERY_SETTINGS.storePickupInstructions,
  },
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

function validateGuestFormFields(
  form: GuestFormState,
  fulfillmentType: FulfillmentType
): Partial<Record<keyof GuestFormState, string>> {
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

  if (fulfillmentType === "delivery") {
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
  }

  return errors;
}

export function CheckoutClient({
  isGuest,
  customerName,
  customerPhone,
  initialWhatsappOptIn = true,
  initialEmailOptIn = true,
  initialAddresses,
  initialValidation,
  paymentOptions,
}: {
  isGuest: boolean;
  customerName: string | null;
  customerPhone: string | null;
  initialWhatsappOptIn?: boolean;
  initialEmailOptIn?: boolean;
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

  const [fulfillmentType, setFulfillmentType] =
    React.useState<FulfillmentType>("delivery");
  const [pickupContactName, setPickupContactName] = React.useState(
    customerName ?? ""
  );
  const [pickupContactPhone, setPickupContactPhone] = React.useState(
    customerPhone ?? ""
  );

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
  const [whatsappOptIn, setWhatsappOptIn] =
    React.useState<boolean>(initialWhatsappOptIn);
  const [emailOptIn, setEmailOptIn] =
    React.useState<boolean>(initialEmailOptIn);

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
          fulfillmentType?: FulfillmentType;
        };
        if (
          parsed.fulfillmentType === "delivery" ||
          parsed.fulfillmentType === "store_pickup"
        ) {
          setFulfillmentType(parsed.fulfillmentType);
        }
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
      if (hasAnyValue || fulfillmentType === "store_pickup") {
        window.sessionStorage.setItem(
          GUEST_CHECKOUT_DRAFT_KEY,
          JSON.stringify({ guestForm, notes, selectedProvider, fulfillmentType })
        );
      } else {
        window.sessionStorage.removeItem(GUEST_CHECKOUT_DRAFT_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [isGuest, draftLoaded, guestForm, notes, selectedProvider, fulfillmentType]);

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

  const activePincode = React.useMemo(() => {
    if (fulfillmentType === "store_pickup") return "";
    if (isGuest) {
      const digits = guestForm.pincode.replace(/\D/g, "");
      return digits.length === 6 ? digits : "";
    }
    const addr = initialAddresses.find((a) => a.id === selectedAddressId);
    return addr?.pincode ?? "";
  }, [fulfillmentType, isGuest, guestForm.pincode, initialAddresses, selectedAddressId]);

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
          body: JSON.stringify({
            items: guestValidCartPayload,
            fulfillmentType,
            pincode: activePincode || null,
          }),
        });
        if (res.ok) {
          const next = (await res.json()) as CheckoutValidationSummary;
          setValidation(next);
        }
        setGuestValidationLoaded(true);
      } else {
        const params = new URLSearchParams({
          fulfillmentType,
        });
        if (activePincode) params.set("pincode", activePincode);
        const res = await fetch(`/api/checkout/validate?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const next = (await res.json()) as CheckoutValidationSummary;
          setValidation(next);
        }
      }
    } finally {
      setValidating(false);
    }
  }, [isGuest, guestValidCartPayload, fulfillmentType, activePincode]);

  // Trigger live DB validation when cart, fulfillment type, or 6-digit PIN changes
  React.useEffect(() => {
    if (isGuest && !hydrated) return;
    void runLiveValidation();
  }, [isGuest, hydrated, guestCartKey, fulfillmentType, activePincode, runLiveValidation]);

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

    if (validation.items.length === 0 || validation.issues.length > 0) {
      setSubmitError(
        validation.issues[0] ??
          "Please resolve cart availability issues before placing your order."
      );
      return;
    }

    if (isGuest) {
      const errors = validateGuestFormFields(guestForm, fulfillmentType);
      const firstInvalidKey = Object.keys(errors)[0] as
        | keyof GuestFormState
        | undefined;
      if (firstInvalidKey) {
        setGuestFieldErrors(errors);
        setSubmitError(
          errors[firstInvalidKey] ??
            "Please complete all required checkout details."
        );
        const invalidEl = document.getElementById(`guest-${firstInvalidKey}`);
        if (invalidEl) {
          invalidEl.scrollIntoView({ behavior: "smooth", block: "center" });
          invalidEl.focus();
        }
        return;
      }
    } else if (fulfillmentType === "delivery" && !selectedAddressId) {
      setSubmitError(
        "Please select or add a delivery address, or switch to Free Showroom Pickup."
      );
      return;
    } else if (fulfillmentType === "store_pickup") {
      if (pickupContactName.trim().length < 2) {
        setSubmitError("Enter the name of the person collecting the order.");
        return;
      }
      if (!normalizeClientIndianMobile(pickupContactPhone)) {
        setSubmitError(
          "Enter a valid 10-digit Indian mobile number for showroom pickup updates."
        );
        return;
      }
    }

    if (!validation.delivery.serviceable) {
      setSubmitError(
        validation.delivery.blockingReason ??
          validation.delivery.statusMessage
      );
      return;
    }

    const key = idempotencyKeyRef.current || generateIdempotencyKey();
    idempotencyKeyRef.current = key;

    setSubmitting(true);
    try {
      const payload = isGuest
        ? {
            fulfillmentType,
            guest: {
              fullName: guestForm.fullName.trim(),
              phone: guestForm.phone.trim(),
              email: guestForm.email.trim() || undefined,
              line1:
                fulfillmentType === "delivery" ? guestForm.line1.trim() : "",
              line2:
                fulfillmentType === "delivery"
                  ? guestForm.line2.trim() || undefined
                  : undefined,
              landmark:
                fulfillmentType === "delivery"
                  ? guestForm.landmark.trim() || undefined
                  : undefined,
              city: fulfillmentType === "delivery" ? guestForm.city.trim() : "",
              state:
                fulfillmentType === "delivery" ? guestForm.state.trim() : "",
              pincode:
                fulfillmentType === "delivery" ? guestForm.pincode.trim() : "",
            },
            items: guestValidCartPayload,
            paymentProvider: selectedProvider,
            idempotencyKey: key,
            notes: notes.trim() || undefined,
            whatsappOptIn,
            emailOptIn,
          }
        : {
            fulfillmentType,
            addressId:
              fulfillmentType === "delivery" ? selectedAddressId : null,
            pickupContactName:
              fulfillmentType === "store_pickup"
                ? pickupContactName.trim()
                : undefined,
            pickupContactPhone:
              fulfillmentType === "store_pickup"
                ? pickupContactPhone.trim()
                : undefined,
            paymentProvider: selectedProvider,
            idempotencyKey: key,
            notes: notes.trim() || undefined,
            whatsappOptIn,
            emailOptIn,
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
            <p className="text-[11px] font-medium text-status-success">
              {fulfillmentType === "store_pickup"
                ? "FREE Showroom Pickup (Sakoli)"
                : !validation.delivery.pincodeEntered
                  ? "Enter PIN to check delivery"
                  : !validation.delivery.serviceable
                    ? "Delivery confirmation needed"
                    : validation.deliveryFee === 0
                      ? `FREE Delivery (${validation.delivery.zoneName ?? "Local"})`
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

          {/* Fulfillment Selector: Home Delivery vs Free Sakoli Showroom Pickup */}
          <Card>
            <CardHeader className="border-b border-line pb-3.5">
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <Truck
                  className="h-5 w-5 text-brand-primary"
                  aria-hidden="true"
                />
                <span>Choose Delivery or Showroom Pickup</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 pt-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setFulfillmentType("delivery")}
                aria-pressed={fulfillmentType === "delivery"}
                className={cn(
                  "flex items-start gap-3 rounded-token-md border p-3.5 text-left transition-colors",
                  fulfillmentType === "delivery"
                    ? "border-brand-primary bg-brand-primary/[0.05] ring-1 ring-brand-primary/20"
                    : "border-line bg-canvas hover:border-brand-primary/40"
                )}
              >
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-token-sm bg-subtle text-brand-primary">
                  <Truck className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <p className="font-display text-sm font-bold text-ink-primary">
                    Home Delivery
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Porter delivery based on your 6-digit PIN code
                  </p>
                </div>
              </button>

              {validation.delivery.storePickupEnabled && (
                <button
                  type="button"
                  onClick={() => setFulfillmentType("store_pickup")}
                  aria-pressed={fulfillmentType === "store_pickup"}
                  className={cn(
                    "flex items-start gap-3 rounded-token-md border p-3.5 text-left transition-colors",
                    fulfillmentType === "store_pickup"
                      ? "border-brand-primary bg-brand-primary/[0.05] ring-1 ring-brand-primary/20"
                      : "border-line bg-canvas hover:border-brand-primary/40"
                  )}
                >
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-token-sm bg-status-success/12 text-status-success">
                    <Store className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-display text-sm font-bold text-ink-primary">
                        Showroom Pickup
                      </p>
                      <Badge variant="success" className="text-[10px]">
                        FREE (₹0)
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-secondary">
                      Collect from Gonal showroom, Sakoli
                    </p>
                  </div>
                </button>
              )}
            </CardContent>
          </Card>

          {/* Step 1: Guest Contact/Address OR Signed-In Saved Addresses / Pickup */}
          {isGuest ? (
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
                <CardTitle className="flex items-center gap-2 text-lg">
                  {fulfillmentType === "store_pickup" ? (
                    <Store
                      className="h-5 w-5 text-brand-primary"
                      aria-hidden="true"
                    />
                  ) : (
                    <MapPin
                      className="h-5 w-5 text-brand-primary"
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    {fulfillmentType === "store_pickup"
                      ? "1. Pickup Contact Details"
                      : "1. Contact & Delivery Address"}
                  </span>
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

                {fulfillmentType === "store_pickup" ? (
                  <div className="rounded-token-md border border-status-success/30 bg-status-success-bg/60 p-4 text-xs sm:text-sm">
                    <p className="font-bold text-ink-primary">
                      {validation.delivery.storePickupLabel}
                    </p>
                    <p className="mt-1 text-ink-secondary">
                      {validation.delivery.storePickupAddress}
                    </p>
                    <p className="mt-1.5 text-xs text-ink-secondary">
                      {validation.delivery.storePickupInstructions}
                    </p>
                  </div>
                ) : (
                  <>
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
                    placeholder="House 14, Main Road, Sakoli"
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
                      placeholder="Sakoli / Bhandara / Nagpur"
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
                      placeholder="6-digit PIN"
                      aria-invalid={Boolean(guestFieldErrors.pincode)}
                    />
                    {guestFieldErrors.pincode && (
                      <p className="text-xs text-status-danger">
                        {guestFieldErrors.pincode}
                      </p>
                    )}
                  </div>
                </div>

                {/* Live PIN Serviceability & Porter Charge Feedback */}
                {validation.delivery.pincodeEntered && (
                  <div
                    role="status"
                    className={cn(
                      "space-y-2 rounded-token-md border p-3.5 text-xs sm:text-sm",
                      validation.delivery.serviceable
                        ? "border-status-success/30 bg-status-success-bg/70 text-ink-primary"
                        : "border-status-warning/40 bg-status-warning-bg/70 text-ink-primary"
                    )}
                  >
                    <div className="flex items-start gap-2">
                      {validation.delivery.serviceable ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-success" />
                      ) : (
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-status-warning" />
                      )}
                      <div className="space-y-1">
                        <p className="font-semibold">
                          {validation.delivery.statusMessage}
                        </p>
                        {validation.delivery.serviceable && (
                          <p className="text-xs text-ink-secondary">
                            {validation.delivery.pricingLabel}:{" "}
                            <strong className="price-numeric text-ink-primary">
                              {validation.deliveryFee === 0
                                ? "FREE (₹0)"
                                : formatINR(validation.deliveryFee)}
                            </strong>
                          </p>
                        )}
                      </div>
                    </div>
                    {!validation.delivery.serviceable && (
                      <div className="flex flex-wrap gap-2 pl-6 pt-1">
                        {validation.delivery.storePickupEnabled && (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            onClick={() => setFulfillmentType("store_pickup")}
                          >
                            <Store className="h-3.5 w-3.5" />
                            <span>Switch to Free Showroom Pickup (₹0)</span>
                          </Button>
                        )}
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className="bg-surface"
                        >
                          <Link href="/support">Contact Sakoli Showroom</Link>
                        </Button>
                      </div>
                    )}
                  </div>
                )}
                  </>
                )}
              </CardContent>
            </Card>
          ) : fulfillmentType === "store_pickup" ? (
            <Card>
              <CardHeader className="border-b border-line pb-4">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Store
                    className="h-5 w-5 text-brand-primary"
                    aria-hidden="true"
                  />
                  <span>1. Showroom Pickup Details (Sakoli)</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-5">
                <div className="rounded-token-md border border-status-success/30 bg-status-success-bg/60 p-4 text-xs sm:text-sm">
                  <p className="font-bold text-ink-primary">
                    {validation.delivery.storePickupLabel}
                  </p>
                  <p className="mt-1 text-ink-secondary">
                    {validation.delivery.storePickupAddress}
                  </p>
                  <p className="mt-1.5 text-xs text-ink-secondary">
                    {validation.delivery.storePickupInstructions}
                  </p>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="pickup-name"
                      className="block text-xs font-semibold text-ink-primary"
                    >
                      Collector Full Name *
                    </label>
                    <Input
                      id="pickup-name"
                      value={pickupContactName}
                      onChange={(e) => setPickupContactName(e.target.value)}
                      placeholder="Full name"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="pickup-phone"
                      className="block text-xs font-semibold text-ink-primary"
                    >
                      Mobile Number (10-digit) *
                    </label>
                    <Input
                      id="pickup-phone"
                      type="tel"
                      inputMode="numeric"
                      value={pickupContactPhone}
                      onChange={(e) => setPickupContactPhone(e.target.value)}
                      placeholder="9876543210"
                    />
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

                {/* Signed-in Saved Address PIN Serviceability Banner */}
                {selectedAddressId && validation.delivery.pincodeEntered && (
                  <div
                    role="status"
                    className={cn(
                      "space-y-2 rounded-token-md border p-3.5 text-xs sm:text-sm",
                      validation.delivery.serviceable
                        ? "border-status-success/30 bg-status-success-bg/70 text-ink-primary"
                        : "border-status-warning/40 bg-status-warning-bg/70 text-ink-primary"
                    )}
                  >
                    <div className="flex items-start gap-2">
                      {validation.delivery.serviceable ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-success" />
                      ) : (
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-status-warning" />
                      )}
                      <div className="space-y-1">
                        <p className="font-semibold">
                          {validation.delivery.statusMessage}
                        </p>
                        {validation.delivery.serviceable && (
                          <p className="text-xs text-ink-secondary">
                            {validation.delivery.pricingLabel}:{" "}
                            <strong className="price-numeric text-ink-primary">
                              {validation.deliveryFee === 0
                                ? "FREE (₹0)"
                                : formatINR(validation.deliveryFee)}
                            </strong>
                          </p>
                        )}
                      </div>
                    </div>
                    {!validation.delivery.serviceable && (
                      <div className="flex flex-wrap gap-2 pl-6 pt-1">
                        {validation.delivery.storePickupEnabled && (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            onClick={() => setFulfillmentType("store_pickup")}
                          >
                            <Store className="h-3.5 w-3.5" />
                            <span>Switch to Free Showroom Pickup (₹0)</span>
                          </Button>
                        )}
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className="bg-surface"
                        >
                          <Link href="/support">Contact Sakoli Showroom</Link>
                        </Button>
                      </div>
                    )}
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
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-ink-secondary">
                    {fulfillmentType === "store_pickup"
                      ? "Showroom Pickup (Sakoli)"
                      : validation.delivery.pricingLabel}
                  </span>
                </div>
                <span
                  className={cn(
                    "price-numeric shrink-0 font-semibold",
                    fulfillmentType === "store_pickup" ||
                      (validation.delivery.serviceable &&
                        validation.deliveryFee === 0)
                      ? "text-status-success"
                      : validation.delivery.serviceable
                        ? "text-ink-primary"
                        : "text-status-warning"
                  )}
                >
                  {fulfillmentType === "store_pickup"
                    ? "FREE (₹0)"
                    : !validation.delivery.pincodeEntered
                      ? "Enter PIN"
                      : !validation.delivery.serviceable
                        ? "Confirm with Store"
                        : validation.deliveryFee === 0
                          ? "FREE (₹0)"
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

            {/* Transactional Notification Consent */}
            <div className="space-y-2 rounded-token-md border border-line bg-subtle/40 p-3.5">
              <label className="flex cursor-pointer items-start gap-2.5 text-xs text-ink-primary">
                <input
                  id="checkout-whatsapp-opt-in"
                  type="checkbox"
                  checked={whatsappOptIn}
                  onChange={(e) => setWhatsappOptIn(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-line accent-brand-primary"
                />
                <span>
                  <strong className="font-semibold">
                    Send WhatsApp order &amp; delivery updates
                  </strong>
                  <span className="block text-[11px] text-ink-secondary">
                    Confirmation, dispatch, delivery &amp; pickup status only — no promotional messages.
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5 text-xs text-ink-primary">
                <input
                  id="checkout-email-opt-in"
                  type="checkbox"
                  checked={emailOptIn}
                  onChange={(e) => setEmailOptIn(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-line accent-brand-primary"
                />
                <span className="text-[11px] text-ink-secondary">
                  Also send email order summary &amp; status updates (if email provided)
                </span>
              </label>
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
                validating ||
                validation.items.length === 0 ||
                validation.issues.length > 0 ||
                !validation.delivery.serviceable ||
                (!isGuest &&
                  fulfillmentType === "delivery" &&
                  !selectedAddressId)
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
                    {fulfillmentType === "store_pickup"
                      ? isGuest
                        ? "Confirm Pickup Order (Guest)"
                        : "Confirm Pickup Order"
                      : isGuest
                        ? "Place Guest Order"
                        : "Place Order"}{" "}
                    · {formatINR(validation.payableTotal)}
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
