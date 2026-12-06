"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import {
  updateAdminOrderStatusAction,
  verifyOrderPaymentAction,
  type AdminOrderActionResult,
} from "@/app/(admin)/admin/orders/actions";
import type { AdminRole } from "@/lib/auth/admin";
import {
  ALL_ORDER_STATUSES,
  ORDER_STATUS_META,
  STAFF_ALLOWED_ORDER_STATUSES,
  type OrderStatus,
  type PaymentStatus,
} from "@/lib/orders/constants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const INITIAL_RESULT: AdminOrderActionResult = { error: null, success: null };

export function AdminOrderDetailControls({
  orderId,
  orderNumber,
  currentStatus,
  paymentStatus,
  paymentMethod,
  adminRoles,
}: {
  orderId: string;
  orderNumber: string;
  currentStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  adminRoles: readonly AdminRole[];
}) {
  const isOwnerOrManager = adminRoles.some(
    (role) => role === "owner" || role === "manager"
  );

  const allowedStatuses = isOwnerOrManager
    ? ALL_ORDER_STATUSES
    : STAFF_ALLOWED_ORDER_STATUSES;

  const [selectedStatus, setSelectedStatus] =
    React.useState<OrderStatus>(currentStatus);

  React.useEffect(() => {
    setSelectedStatus(currentStatus);
  }, [currentStatus]);

  const [statusState, statusAction, isUpdatingStatus] = React.useActionState(
    updateAdminOrderStatusAction,
    INITIAL_RESULT
  );

  const [paymentState, paymentAction, isVerifyingPayment] =
    React.useActionState(verifyOrderPaymentAction, INITIAL_RESULT);

  return (
    <div className="space-y-5">
      {/* Update Fulfillment / Order Status */}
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
                placeholder="e.g. Dispatched via showroom delivery van, arriving 4–6 PM."
                className="w-full rounded-token-md border border-line bg-canvas px-3 py-2 text-sm text-ink-primary placeholder:text-ink-secondary/70 focus:border-brand-accent focus:outline-none"
              />
            </div>

            {isOwnerOrManager &&
              selectedStatus === "cancelled" &&
              currentStatus !== "cancelled" && (
                <label className="flex min-h-[36px] cursor-pointer items-center gap-2 rounded-token-sm bg-subtle p-2.5 text-xs font-medium text-ink-primary">
                  <input
                    type="checkbox"
                    name="restockOnCancel"
                    defaultChecked
                    className="h-4 w-4 rounded border-line accent-brand-accent"
                  />
                  <span>
                    Automatically restock cancelled item quantities to inventory
                  </span>
                </label>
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

      {/* Owner/Manager-only Payment Verification */}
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
                at delivery or verifying the UPI UTR directly in Gonal&apos;s
                bank statement.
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
                    placeholder="Collected by delivery executive / matched bank statement"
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
