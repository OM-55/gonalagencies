"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  Loader2,
  ShieldCheck,
  Store,
  Truck,
} from "lucide-react";
import {
  overrideOrderDeliveryFeeAction,
  updateAdminOrderStatusAction,
  updateOrderDeliveryAction,
  verifyOrderPaymentAction,
  type AdminOrderActionResult,
} from "@/app/(admin)/admin/orders/actions";
import type { AdminRole } from "@/lib/auth/admin";
import type { OrderDeliveryRecord } from "@/lib/orders/server";
import {
  ALL_ORDER_STATUSES,
  ORDER_STATUS_META,
  STAFF_ALLOWED_ORDER_STATUSES,
  type OrderStatus,
  type PaymentStatus,
} from "@/lib/orders/constants";
import {
  DELIVERY_FULFILLMENT_STATUSES,
  DELIVERY_STATUS_META,
  PICKUP_FULFILLMENT_STATUSES,
  type FulfillmentType,
  type OrderDeliveryStatus,
} from "@/lib/delivery/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatINR } from "@/lib/utils";

const INITIAL_RESULT: AdminOrderActionResult = { error: null, success: null };

export function AdminOrderDetailControls({
  orderId,
  orderNumber,
  currentStatus,
  paymentStatus,
  paymentMethod,
  fulfillmentType,
  deliveryFee,
  inventoryState,
  delivery,
  adminRoles,
}: {
  orderId: string;
  orderNumber: string;
  currentStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  fulfillmentType: FulfillmentType;
  deliveryFee: number;
  inventoryState: "none" | "deducted" | "restocked";
  delivery: OrderDeliveryRecord | null;
  adminRoles: readonly AdminRole[];
}) {
  const isOwnerOrManager = adminRoles.some(
    (role) => role === "owner" || role === "manager"
  );
  const isTerminal = ["cancelled", "returned", "refunded"].includes(
    currentStatus
  );
  const isPickup = fulfillmentType === "store_pickup";

  const allowedStatuses = isOwnerOrManager
    ? ALL_ORDER_STATUSES
    : STAFF_ALLOWED_ORDER_STATUSES;

  const [selectedStatus, setSelectedStatus] =
    React.useState<OrderStatus>(currentStatus);

  const defaultDeliveryStatus: OrderDeliveryStatus =
    delivery?.deliveryStatus ??
    (isPickup ? "awaiting_pickup_prep" : "pending_dispatch");
  const [selectedDeliveryStatus, setSelectedDeliveryStatus] =
    React.useState<OrderDeliveryStatus>(defaultDeliveryStatus);

  React.useEffect(() => {
    setSelectedStatus(currentStatus);
  }, [currentStatus]);

  React.useEffect(() => {
    setSelectedDeliveryStatus(defaultDeliveryStatus);
  }, [defaultDeliveryStatus]);

  const [deliveryState, deliveryAction, isUpdatingDelivery] =
    React.useActionState(updateOrderDeliveryAction, INITIAL_RESULT);

  const [feeState, feeAction, isOverridingFee] = React.useActionState(
    overrideOrderDeliveryFeeAction,
    INITIAL_RESULT
  );

  const [statusState, statusAction, isUpdatingStatus] = React.useActionState(
    updateAdminOrderStatusAction,
    INITIAL_RESULT
  );

  const [paymentState, paymentAction, isVerifyingPayment] =
    React.useActionState(verifyOrderPaymentAction, INITIAL_RESULT);

  const deliveryStatusOptions = isPickup
    ? PICKUP_FULFILLMENT_STATUSES
    : DELIVERY_FULFILLMENT_STATUSES;

  return (
    <div className="space-y-5">
      {/* 1. Delivery / Showroom Pickup Operations */}
      {!isTerminal && (
        <Card>
          <CardHeader className="border-b border-line pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              {isPickup ? (
                <Store
                  className="h-4 w-4 text-brand-accent"
                  aria-hidden="true"
                />
              ) : (
                <Truck
                  className="h-4 w-4 text-brand-accent"
                  aria-hidden="true"
                />
              )}
              <span>
                {isPickup
                  ? "Sakoli Showroom Pickup"
                  : "Delivery & Dispatch Management"}
              </span>
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-3.5 pt-4">
            {deliveryState.error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-xs text-status-danger"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{deliveryState.error}</span>
              </div>
            )}
            {deliveryState.success && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-token-md border border-status-success/30 bg-status-success-bg p-3 text-xs text-status-success"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{deliveryState.success}</span>
              </div>
            )}

            <form action={deliveryAction} className="space-y-3">
              <input type="hidden" name="orderId" value={orderId} />

              <div className="space-y-1">
                <label
                  htmlFor="admin-delivery-status"
                  className="block text-xs font-semibold text-ink-primary"
                >
                  {isPickup ? "Pickup Status" : "Delivery Status"}
                </label>
                <select
                  id="admin-delivery-status"
                  name="deliveryStatus"
                  value={selectedDeliveryStatus}
                  onChange={(e) =>
                    setSelectedDeliveryStatus(
                      e.target.value as OrderDeliveryStatus
                    )
                  }
                  disabled={isUpdatingDelivery}
                  className="min-h-[42px] w-full rounded-token-md border border-line bg-canvas px-3 py-2 text-sm font-medium text-ink-primary focus:border-brand-accent focus:outline-none"
                >
                  {deliveryStatusOptions.map((st) => (
                    <option key={st} value={st}>
                      {DELIVERY_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>

              {!isPickup && (
                <>
                  <div className="space-y-1">
                    <label
                      htmlFor="admin-dispatch-mode"
                      className="block text-xs font-semibold text-ink-primary"
                    >
                      Dispatch Method
                    </label>
                    <select
                      id="admin-dispatch-mode"
                      name="dispatchMode"
                      defaultValue={delivery?.dispatchMode ?? "porter"}
                      disabled={isUpdatingDelivery}
                      className="min-h-[40px] w-full rounded-token-md border border-line bg-canvas px-3 text-sm text-ink-primary"
                    >
                      <option value="porter">Porter Transport</option>
                      <option value="showroom_vehicle">Showroom Vehicle</option>
                      <option value="local_courier">Local Courier</option>
                    </select>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label
                        htmlFor="admin-assigned-name"
                        className="block text-xs font-semibold text-ink-primary"
                      >
                        Delivery Person (optional)
                      </label>
                      <Input
                        id="admin-assigned-name"
                        name="assignedToName"
                        defaultValue={delivery?.assignedToName ?? ""}
                        placeholder="Driver / Staff name"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="admin-assigned-phone"
                        className="block text-xs font-semibold text-ink-primary"
                      >
                        Driver Mobile (optional)
                      </label>
                      <Input
                        id="admin-assigned-phone"
                        name="assignedToPhone"
                        defaultValue={delivery?.assignedToPhone ?? ""}
                        placeholder="10-digit mobile"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="admin-tracking-ref"
                      className="block text-xs font-semibold text-ink-primary"
                    >
                      Porter Booking / Vehicle / Slip Ref (optional)
                    </label>
                    <Input
                      id="admin-tracking-ref"
                      name="trackingReference"
                      defaultValue={delivery?.trackingReference ?? ""}
                      placeholder="e.g. PORTER-1234 / MH36-AB-1234"
                    />
                  </div>
                </>
              )}

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="admin-sched-date"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    {isPickup ? "Pickup Ready Date" : "Scheduled Date"}
                  </label>
                  <Input
                    id="admin-sched-date"
                    name="scheduledDate"
                    type="date"
                    defaultValue={delivery?.scheduledDate ?? ""}
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="admin-sched-slot"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    Time Slot (optional)
                  </label>
                  <Input
                    id="admin-sched-slot"
                    name="scheduledSlot"
                    defaultValue={delivery?.scheduledSlot ?? ""}
                    placeholder="e.g. 11 AM – 2 PM"
                  />
                </div>
              </div>

              {!isPickup && selectedDeliveryStatus === "failed_attempt" && (
                <div className="space-y-1">
                  <label
                    htmlFor="admin-fail-reason"
                    className="block text-xs font-semibold text-status-danger"
                  >
                    Failure Reason *
                  </label>
                  <Input
                    id="admin-fail-reason"
                    name="failureReason"
                    required
                    defaultValue={delivery?.failureReason ?? ""}
                    placeholder="e.g. Customer unavailable / address unreachable"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label
                  htmlFor="admin-internal-notes"
                  className="block text-xs font-semibold text-ink-primary"
                >
                  Internal Delivery Notes (Admin-only, never shown to customer)
                </label>
                <textarea
                  id="admin-internal-notes"
                  name="internalNotes"
                  rows={2}
                  maxLength={500}
                  defaultValue={delivery?.internalNotes ?? ""}
                  placeholder="Porter quote notes, helper needed, floor access..."
                  className="w-full rounded-token-md border border-line bg-canvas px-3 py-2 text-sm text-ink-primary placeholder:text-ink-secondary/70 focus:border-brand-accent focus:outline-none"
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                disabled={isUpdatingDelivery}
                className="w-full"
              >
                {isUpdatingDelivery ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving…</span>
                  </>
                ) : (
                  <span>
                    {isPickup ? "Save Pickup Status" : "Save Delivery Details"}
                  </span>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* 2. Owner/Manager Custom Porter Delivery Charge Override */}
      {isOwnerOrManager &&
        !isPickup &&
        !isTerminal &&
        currentStatus !== "delivered" &&
        paymentStatus !== "paid" && (
          <Card>
            <CardHeader className="border-b border-line pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <IndianRupee
                  className="h-4 w-4 text-brand-accent"
                  aria-hidden="true"
                />
                <span>Custom Porter Delivery Charge</span>
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-3 pt-4">
              {feeState.error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-xs text-status-danger"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{feeState.error}</span>
                </div>
              )}
              {feeState.success && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-token-md border border-status-success/30 bg-status-success-bg p-3 text-xs text-status-success"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{feeState.success}</span>
                </div>
              )}

              <p className="text-xs text-ink-secondary">
                Current charge:{" "}
                <strong className="price-numeric text-ink-primary">
                  {formatINR(deliveryFee)}
                </strong>
                . Entering a custom Porter quotation replaces the delivery
                charge cleanly (never added twice).
              </p>

              <form action={feeAction} className="space-y-3">
                <input type="hidden" name="orderId" value={orderId} />
                <div className="space-y-1">
                  <label
                    htmlFor="admin-custom-fee"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    New Delivery Charge (₹) *
                  </label>
                  <Input
                    id="admin-custom-fee"
                    name="newDeliveryFee"
                    type="number"
                    min={0}
                    step={1}
                    required
                    defaultValue={String(deliveryFee)}
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="admin-custom-fee-note"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    Porter Quote Reason / Note *
                  </label>
                  <Input
                    id="admin-custom-fee-note"
                    name="note"
                    required
                    placeholder="e.g. Updated per live Porter quote for Nagpur"
                  />
                </div>
                <Button
                  type="submit"
                  variant="outline"
                  disabled={isOverridingFee}
                  className="w-full"
                >
                  {isOverridingFee ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Updating Total…</span>
                    </>
                  ) : (
                    <span>Apply Custom Delivery Charge</span>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

      {/* 3. Update Order Status (with Exact-Once Cancellation Restock) */}
      <Card>
        <CardHeader className="border-b border-line pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck
              className="h-4 w-4 text-brand-accent"
              aria-hidden="true"
            />
            <span>Update Order Status</span>
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-4 pt-4">
          {statusState.error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-xs text-status-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{statusState.error}</span>
            </div>
          )}

          {statusState.success && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-token-md border border-status-success/30 bg-status-success-bg p-3 text-xs text-status-success"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{statusState.success}</span>
            </div>
          )}

          <form action={statusAction} className="space-y-3">
            <input type="hidden" name="orderId" value={orderId} />

            <div className="space-y-1">
              <label
                htmlFor="admin-order-status"
                className="block text-xs font-semibold text-ink-primary"
              >
                New Order Status
              </label>
              <select
                id="admin-order-status"
                name="nextStatus"
                value={selectedStatus}
                onChange={(e) =>
                  setSelectedStatus(e.target.value as OrderStatus)
                }
                disabled={isUpdatingStatus}
                className="min-h-[42px] w-full rounded-token-md border border-line bg-canvas px-3 py-2 text-sm font-medium text-ink-primary focus:border-brand-accent focus:outline-none"
              >
                {!allowedStatuses.includes(currentStatus) && (
                  <option value={currentStatus} disabled>
                    {ORDER_STATUS_META[currentStatus].label} (Current)
                  </option>
                )}
                {allowedStatuses.map((status) => (
                  <option key={status} value={status}>
                    {ORDER_STATUS_META[status].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="admin-status-note"
                className="block text-xs font-semibold text-ink-primary"
              >
                Status Note (shown in customer tracking timeline)
              </label>
              <textarea
                id="admin-status-note"
                name="note"
                rows={2}
                maxLength={500}
                disabled={isUpdatingStatus}
                placeholder="e.g. Dispatched via Porter, arriving 4–6 PM."
                className="w-full rounded-token-md border border-line bg-canvas px-3 py-2 text-sm text-ink-primary placeholder:text-ink-secondary/70 focus:border-brand-accent focus:outline-none"
              />
            </div>

            {isOwnerOrManager &&
              selectedStatus === "cancelled" &&
              currentStatus !== "cancelled" &&
              inventoryState === "deducted" && (
                <label className="flex min-h-[36px] cursor-pointer items-center gap-2 rounded-token-sm bg-subtle p-2.5 text-xs font-medium text-ink-primary">
                  <input
                    type="checkbox"
                    name="restockOnCancel"
                    defaultChecked
                    className="h-4 w-4 rounded border-line accent-brand-accent"
                  />
                  <span>
                    Restore cancelled item quantities back to stock (exact-once
                    guard active)
                  </span>
                </label>
              )}

            {inventoryState === "restocked" && (
              <p className="rounded-token-sm bg-subtle px-2.5 py-2 text-xs text-ink-secondary">
                Inventory for this order has already been restored. Duplicate
                restocking is automatically prevented.
              </p>
            )}

            <Button
              type="submit"
              variant="accent"
              disabled={isUpdatingStatus}
              className="w-full"
            >
              {isUpdatingStatus ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Updating…</span>
                </>
              ) : (
                <span>Save Status Update</span>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* 4. Owner/Manager-only Payment Verification (Independent of Delivery Status) */}
      {isOwnerOrManager &&
        (paymentStatus === "unpaid" || paymentStatus === "pending") && (
          <Card>
            <CardHeader className="border-b border-line pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <CreditCard
                  className="h-4 w-4 text-brand-accent"
                  aria-hidden="true"
                />
                <span>Verify &amp; Mark Payment Received</span>
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-3 pt-4">
              {paymentState.error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-xs text-status-danger"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{paymentState.error}</span>
                </div>
              )}

              {paymentState.success && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-token-md border border-status-success/30 bg-status-success-bg p-3 text-xs text-status-success"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{paymentState.success}</span>
                </div>
              )}

              <p className="text-xs leading-relaxed text-ink-secondary">
                Mark payment as <strong>Paid</strong> only after cash collection
                at delivery/pickup or verifying the UPI UTR directly in
                Gonal&apos;s bank statement.
              </p>

              <form action={paymentAction} className="space-y-3">
                <input type="hidden" name="orderId" value={orderId} />
                <div className="space-y-1">
                  <label
                    htmlFor="admin-payment-ref"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    {paymentMethod === "upi"
                      ? "Bank / UPI UTR Reference *"
                      : "Receipt / Collection Reference (optional)"}
                  </label>
                  <Input
                    id="admin-payment-ref"
                    name="providerReference"
                    required={paymentMethod === "upi"}
                    placeholder={
                      paymentMethod === "upi"
                        ? "e.g. 434012345678"
                        : `COD-${orderNumber}`
                    }
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="admin-payment-note"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    Verification Note (optional)
                  </label>
                  <Input
                    id="admin-payment-note"
                    name="note"
                    placeholder="Collected at Sakoli showroom / delivery"
                  />
                </div>
                <Button
                  type="submit"
                  variant="outline"
                  disabled={isVerifyingPayment}
                  className="w-full"
                >
                  {isVerifyingPayment ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Verifying…</span>
                    </>
                  ) : (
                    <span>Mark Payment as Paid</span>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
    </div>
  );
}
