"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Heart,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Package,
  Phone,
  Plus,
  Scale,
  ShieldCheck,
  ShoppingCart,
  Star,
  Trash2,
  User,
  X,
} from "lucide-react";
import type {
  CustomerAccountData,
  CustomerAddress,
} from "@/lib/account/server";
import {
  deleteAddressAction,
  saveAddressAction,
  setDefaultAddressAction,
  updateCustomerProfileAction,
  type AccountActionResult,
} from "@/app/(storefront)/account/actions";
import { signOutCustomerAction } from "@/app/(storefront)/(auth)/actions";
import { useStorefrontState } from "@/components/storefront/storefront-state-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const INITIAL_RESULT: AccountActionResult = { error: null, success: null };

export function AccountDashboardClient({
  account,
  adminRole = null,
  notice,
  verified,
}: {
  account: CustomerAccountData;
  adminRole?: "owner" | "manager" | "staff" | null;
  notice?: string;
  verified?: boolean;
}) {
  const { cartCount, wishlistIds, compareIds } = useStorefrontState();

  const [profileState, profileAction, isSavingProfile] = React.useActionState(
    updateCustomerProfileAction,
    INITIAL_RESULT
  );

  const [addressFormOpen, setAddressFormOpen] = React.useState(false);
  const [editingAddress, setEditingAddress] =
    React.useState<CustomerAddress | null>(null);
  const [addressActionMsg, setAddressActionMsg] =
    React.useState<AccountActionResult>(INITIAL_RESULT);
  const [busyAddressId, setBusyAddressId] = React.useState<string | null>(null);

  const [addressFormState, addressFormAction, isSavingAddress] =
    React.useActionState(saveAddressAction, INITIAL_RESULT);

  React.useEffect(() => {
    if (addressFormState.success) {
      setAddressFormOpen(false);
      setEditingAddress(null);
      setAddressActionMsg(addressFormState);
    }
  }, [addressFormState]);

  const openAddAddress = () => {
    setEditingAddress(null);
    setAddressActionMsg(INITIAL_RESULT);
    setAddressFormOpen(true);
  };

  const openEditAddress = (address: CustomerAddress) => {
    setEditingAddress(address);
    setAddressActionMsg(INITIAL_RESULT);
    setAddressFormOpen(true);
  };

  const handleSetDefault = async (addressId: string) => {
    setBusyAddressId(addressId);
    setAddressActionMsg(INITIAL_RESULT);
    try {
      const res = await setDefaultAddressAction(addressId);
      setAddressActionMsg(res);
    } finally {
      setBusyAddressId(null);
    }
  };

  const handleDeleteAddress = async (addressId: string) => {
    setBusyAddressId(addressId);
    setAddressActionMsg(INITIAL_RESULT);
    try {
      const res = await deleteAddressAction(addressId);
      setAddressActionMsg(res);
    } finally {
      setBusyAddressId(null);
    }
  };

  const effectiveCartCount = Math.max(cartCount, account.savedCartItemCount);
  const effectiveWishlistCount = Math.max(
    wishlistIds.length,
    account.savedWishlistCount
  );

  return (
    <div className="mx-auto max-w-[1360px] space-y-6 px-3.5 py-5 sm:space-y-8 sm:px-4 sm:py-10 lg:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5 sm:pb-6">
        <div className="min-w-0 space-y-1.5">
          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-primary">
            <span className="inline-block h-[2px] w-5 rounded-full bg-brand-accent" />
            <span>Customer Account</span>
          </p>
          <h1 className="font-display text-2xl font-extrabold tracking-[-0.025em] text-ink-primary sm:text-3xl">
            Welcome{account.profile.fullName ? `, ${account.profile.fullName}` : ""}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary sm:text-sm">
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="break-all">{account.profile.email}</span>
            </span>
            {account.profile.emailVerified ? (
              <Badge variant="success">Verified Email</Badge>
            ) : (
              <Badge variant="warning">Email Unverified</Badge>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {adminRole && (
            <Button asChild variant="accent">
              <Link href="/admin">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Admin Panel</span>
              </Link>
            </Button>
          )}
          <form action={signOutCustomerAction}>
            <Button type="submit" variant="outline">
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign Out</span>
            </Button>
          </form>
        </div>
      </div>

      {/* Banners */}
      {verified && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-token-md border border-status-success/30 bg-status-success-bg px-4 py-3 text-sm font-medium text-status-success"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Your email address has been verified. Welcome to Gonal!</span>
        </div>
      )}

      {notice === "password-updated" && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-token-md border border-status-success/30 bg-status-success-bg px-4 py-3 text-sm font-medium text-status-success"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Your password has been updated securely.</span>
        </div>
      )}

      {/* Quick Account Shortcuts */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link
          href="/account/orders"
          className="flex items-center justify-between rounded-token-lg border border-line bg-surface p-4 transition-colors hover:border-brand-primary/50"
        >
          <div className="space-y-0.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
              My Orders
            </p>
            <p className="price-numeric font-display text-2xl font-bold text-ink-primary">
              {account.ordersCount}
            </p>
          </div>
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-token-md bg-subtle text-brand-primary">
            <Package className="h-5 w-5" aria-hidden="true" />
          </span>
        </Link>

        <Link
          href="/account/after-sales"
          className="flex items-center justify-between rounded-token-lg border border-line bg-surface p-4 transition-colors hover:border-brand-primary/50"
        >
          <div className="space-y-0.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
              Warranties &amp; Care
            </p>
            <p className="font-display text-sm font-bold text-ink-primary">
              Returns &amp; Service
            </p>
          </div>
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-token-md bg-subtle text-brand-primary">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
        </Link>

        <Link
          href="/account/support"
          className="flex items-center justify-between rounded-token-lg border border-line bg-surface p-4 transition-colors hover:border-brand-primary/50"
        >
          <div className="space-y-0.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
              Support Tickets
            </p>
            <p className="font-display text-sm font-bold text-ink-primary">
              Help &amp; Replies
            </p>
          </div>
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-token-md bg-subtle text-brand-primary">
            <Mail className="h-5 w-5" aria-hidden="true" />
          </span>
        </Link>

        <Link
          href="/cart"
          className="flex items-center justify-between rounded-token-lg border border-line bg-surface p-4 transition-colors hover:border-brand-primary/50"
        >
          <div className="space-y-0.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
              Synced Cart
            </p>
            <p className="price-numeric font-display text-2xl font-bold text-ink-primary">
              {effectiveCartCount}
            </p>
          </div>
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-token-md bg-subtle text-brand-primary">
            <ShoppingCart className="h-5 w-5" aria-hidden="true" />
          </span>
        </Link>

        <Link
          href="/wishlist"
          className="flex items-center justify-between rounded-token-lg border border-line bg-surface p-4 transition-colors hover:border-brand-primary/50"
        >
          <div className="space-y-0.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
              Saved Wishlist
            </p>
            <p className="price-numeric font-display text-2xl font-bold text-ink-primary">
              {effectiveWishlistCount}
            </p>
          </div>
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-token-md bg-subtle text-brand-primary">
            <Heart className="h-5 w-5" aria-hidden="true" />
          </span>
        </Link>

        <Link
          href="/compare"
          className="flex items-center justify-between rounded-token-lg border border-line bg-surface p-4 transition-colors hover:border-brand-primary/50"
        >
          <div className="space-y-0.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
              Compare List
            </p>
            <p className="price-numeric font-display text-2xl font-bold text-ink-primary">
              {compareIds.length}/3
            </p>
          </div>
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-token-md bg-subtle text-brand-primary">
            <Scale className="h-5 w-5" aria-hidden="true" />
          </span>
        </Link>
      </div>

      {/* Main Two-Column Grid: Profile Left | Addresses Right */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Profile Card */}
        <section
          aria-labelledby="profile-heading"
          className="space-y-4 lg:col-span-5"
        >
          <Card>
            <CardHeader className="border-b border-line pb-4">
              <CardTitle
                id="profile-heading"
                className="flex items-center gap-2 text-lg"
              >
                <User className="h-5 w-5 text-brand-primary" aria-hidden="true" />
                <span>Profile Details</span>
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-4 pt-5">
              {profileState.error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-sm text-status-danger"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{profileState.error}</span>
                </div>
              )}

              {profileState.success && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-token-md border border-status-success/30 bg-status-success-bg p-3 text-sm text-status-success"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{profileState.success}</span>
                </div>
              )}

              <form action={profileAction} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-full-name"
                    className="block text-sm font-medium text-ink-primary"
                  >
                    Full Name
                  </label>
                  <Input
                    id="profile-full-name"
                    name="fullName"
                    type="text"
                    required
                    minLength={2}
                    defaultValue={account.profile.fullName ?? ""}
                    placeholder="Your full name"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-email"
                    className="block text-sm font-medium text-ink-primary"
                  >
                    Email Address
                  </label>
                  <Input
                    id="profile-email"
                    type="email"
                    value={account.profile.email}
                    disabled
                    readOnly
                    className="opacity-75"
                  />
                  <p className="text-xs text-ink-secondary">
                    Email is linked to your verified login credentials.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-phone"
                    className="block text-sm font-medium text-ink-primary"
                  >
                    Phone Number
                  </label>
                  <Input
                    id="profile-phone"
                    name="phone"
                    type="tel"
                    defaultValue={account.profile.phone ?? ""}
                    placeholder="+91 98765 43210"
                  />
                </div>

                <div className="space-y-2.5 rounded-token-md border border-line bg-subtle/40 p-3.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                    Order Update Preferences (Transactional Only)
                  </p>
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs sm:text-sm text-ink-primary">
                    <input
                      type="checkbox"
                      name="whatsappOptIn"
                      defaultChecked={account.profile.whatsappOptIn}
                      className="mt-0.5 h-4 w-4 rounded border-line accent-brand-primary"
                    />
                    <span>
                      <strong className="font-semibold">WhatsApp order &amp; delivery updates</strong>
                      <span className="block text-xs text-ink-secondary">
                        Order confirmation, dispatch, delivery &amp; pickup alerts. No marketing spam.
                      </span>
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs sm:text-sm text-ink-primary">
                    <input
                      type="checkbox"
                      name="emailOptIn"
                      defaultChecked={account.profile.emailOptIn}
                      className="mt-0.5 h-4 w-4 rounded border-line accent-brand-primary"
                    />
                    <span>
                      <strong className="font-semibold">Email order summaries</strong>
                      <span className="block text-xs text-ink-secondary">
                        Receive order receipts and status updates on your email address.
                      </span>
                    </span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <Button
                    type="submit"
                    variant="accent"
                    disabled={isSavingProfile}
                  >
                    {isSavingProfile ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Saving…</span>
                      </>
                    ) : (
                      <span>Save Profile</span>
                    )}
                  </Button>

                  <Button asChild variant="outline" size="sm">
                    <Link href="/reset-password">
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      <span>Change Password</span>
                    </Link>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </section>

        {/* Saved Delivery Addresses */}
        <section
          aria-labelledby="addresses-heading"
          className="space-y-4 lg:col-span-7"
        >
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
              <CardTitle
                id="addresses-heading"
                className="flex items-center gap-2 text-lg"
              >
                <MapPin
                  className="h-5 w-5 text-brand-primary"
                  aria-hidden="true"
                />
                <span>Saved Delivery Addresses</span>
              </CardTitle>

              {!addressFormOpen && (
                <Button size="sm" variant="primary" onClick={openAddAddress}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add Address</span>
                </Button>
              )}
            </CardHeader>

            <CardContent className="space-y-4 pt-5">
              {addressActionMsg.error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-sm text-status-danger"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{addressActionMsg.error}</span>
                </div>
              )}

              {addressActionMsg.success && !addressFormOpen && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-token-md border border-status-success/30 bg-status-success-bg p-3 text-sm text-status-success"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{addressActionMsg.success}</span>
                </div>
              )}

              {/* Add / Edit Address Form */}
              {addressFormOpen && (
                <div className="rounded-token-md border border-brand-primary/30 bg-subtle/40 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-ink-primary">
                      {editingAddress
                        ? "Edit Delivery Address"
                        : "Add New Delivery Address"}
                    </h3>
                    <button
                      type="button"
                      aria-label="Cancel address form"
                      onClick={() => {
                        setAddressFormOpen(false);
                        setEditingAddress(null);
                      }}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-secondary hover:bg-subtle hover:text-ink-primary"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {addressFormState.error && (
                    <div
                      role="alert"
                      className="mb-3 flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-sm text-status-danger"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{addressFormState.error}</span>
                    </div>
                  )}

                  <form
                    key={editingAddress?.id ?? "new-address"}
                    action={addressFormAction}
                    className="space-y-3"
                  >
                    {editingAddress && (
                      <input type="hidden" name="id" value={editingAddress.id} />
                    )}

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="addr-label"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Address Label *
                        </label>
                        <Input
                          id="addr-label"
                          name="label"
                          required
                          defaultValue={editingAddress?.label ?? "Home"}
                          placeholder="Home / Work"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="addr-recipient"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Recipient Name *
                        </label>
                        <Input
                          id="addr-recipient"
                          name="recipientName"
                          required
                          defaultValue={
                            editingAddress?.recipientName ??
                            account.profile.fullName ??
                            ""
                          }
                          placeholder="Full name"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="addr-phone"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Phone Number *
                        </label>
                        <Input
                          id="addr-phone"
                          name="phone"
                          type="tel"
                          required
                          defaultValue={
                            editingAddress?.phone ?? account.profile.phone ?? ""
                          }
                          placeholder="10-digit mobile"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="addr-line1"
                        className="block text-xs font-semibold text-ink-primary"
                      >
                        House / Flat No., Building, Street *
                      </label>
                      <Input
                        id="addr-line1"
                        name="line1"
                        required
                        defaultValue={editingAddress?.line1 ?? ""}
                        placeholder="e.g. House 14, Main Bazaar Road"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label
                          htmlFor="addr-line2"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Area / Locality (optional)
                        </label>
                        <Input
                          id="addr-line2"
                          name="line2"
                          defaultValue={editingAddress?.line2 ?? ""}
                          placeholder="Colony or village name"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="addr-landmark"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Landmark (optional)
                        </label>
                        <Input
                          id="addr-landmark"
                          name="landmark"
                          defaultValue={editingAddress?.landmark ?? ""}
                          placeholder="Near bus stand / temple"
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="addr-city"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          City / Town *
                        </label>
                        <Input
                          id="addr-city"
                          name="city"
                          required
                          defaultValue={editingAddress?.city ?? ""}
                          placeholder="e.g. Pune"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="addr-state"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          State *
                        </label>
                        <Input
                          id="addr-state"
                          name="state"
                          required
                          defaultValue={editingAddress?.state ?? ""}
                          placeholder="e.g. Maharashtra"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="addr-pincode"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          6-Digit PIN Code *
                        </label>
                        <Input
                          id="addr-pincode"
                          name="pincode"
                          required
                          inputMode="numeric"
                          pattern="[0-9]{6}"
                          maxLength={6}
                          defaultValue={editingAddress?.pincode ?? ""}
                          placeholder="411001"
                        />
                      </div>
                    </div>

                    <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-sm text-ink-primary">
                      <input
                        type="checkbox"
                        name="isDefault"
                        defaultChecked={
                          editingAddress?.isDefault ??
                          account.addresses.length === 0
                        }
                        className="h-4 w-4 rounded border-line accent-brand-primary"
                      />
                      <span>Set as my default delivery address</span>
                    </label>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        type="submit"
                        variant="accent"
                        disabled={isSavingAddress}
                      >
                        {isSavingAddress ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Saving…</span>
                          </>
                        ) : (
                          <span>
                            {editingAddress ? "Update Address" : "Save Address"}
                          </span>
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setAddressFormOpen(false);
                          setEditingAddress(null);
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                </div>
              )}

              {/* Saved Address List */}
              {account.addresses.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-token-md border border-dashed border-line px-6 py-10 text-center">
                  <MapPin
                    className="h-8 w-8 text-ink-secondary"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <p className="font-display text-base font-bold text-ink-primary">
                      No saved delivery addresses yet
                    </p>
                    <p className="max-w-sm text-sm text-ink-secondary">
                      Add your home or showroom delivery address so appliance
                      delivery and installation scheduling is faster.
                    </p>
                  </div>
                  {!addressFormOpen && (
                    <Button size="sm" variant="accent" onClick={openAddAddress}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Add Your First Address</span>
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {account.addresses.map((address) => {
                    const isBusy = busyAddressId === address.id;
                    return (
                      <div
                        key={address.id}
                        className="rounded-token-md border border-line bg-canvas p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="subtle">{address.label}</Badge>
                              <span className="font-display text-sm font-bold text-ink-primary">
                                {address.recipientName}
                              </span>
                              {address.isDefault && (
                                <Badge variant="primary">Default</Badge>
                              )}
                            </div>
                            <p className="text-sm text-ink-primary">
                              {address.line1}
                              {address.line2 ? `, ${address.line2}` : ""}
                            </p>
                            {address.landmark && (
                              <p className="text-xs text-ink-secondary">
                                Landmark: {address.landmark}
                              </p>
                            )}
                            <p className="text-sm text-ink-secondary">
                              {address.city}, {address.state} –{" "}
                              <span className="price-numeric font-semibold text-ink-primary">
                                {address.pincode}
                              </span>
                            </p>
                            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{address.phone}</span>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {!address.isDefault && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isBusy}
                                onClick={() => handleSetDefault(address.id)}
                              >
                                <Star className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Set Default</span>
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => openEditAddress(address)}
                              aria-label={`Edit ${address.label} address`}
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isBusy}
                              onClick={() => handleDeleteAddress(address.id)}
                              aria-label={`Delete ${address.label} address`}
                              className="text-status-danger hover:bg-status-danger-bg"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>Delete</span>
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
