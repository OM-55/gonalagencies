import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  CreditCard,
  ImageIcon,
  Mail,
  MapPin,
  Package,
  Phone,
  User,
} from "lucide-react";
import { requireAdminSession } from "@/lib/auth/admin";
import { getInvoicesForOrder } from "@/lib/billing/server";
import { getAdminOrderById } from "@/lib/orders/server";
import { OrderInvoicePanel } from "@/components/admin/billing/order-invoice-panel";
import {
  formatOrderDateTimeIST,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
} from "@/lib/orders/constants";
import {
  DELIVERY_PRICING_SOURCE_LABELS,
  DELIVERY_STATUS_META,
  DISPATCH_MODE_LABELS,
} from "@/lib/delivery/types";
import { AdminOrderDetailControls } from "@/components/admin/orders/admin-order-detail-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatINR } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Order Details | Admin",
};

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [session, { id }] = await Promise.all([
    requireAdminSession(["owner", "manager", "staff"]),
    params,
  ]);

  const [order, orderInvoices] = await Promise.all([
    getAdminOrderById(id),
    getInvoicesForOrder(id),
  ]);
  if (!order) {
    notFound();
  }
  const canIssueCreditNote = session.roles.some(
    (r) => r === "owner" || r === "manager"
  );

  const statusMeta = ORDER_STATUS_META[order.orderStatus];
  const paymentMeta = PAYMENT_STATUS_META[order.paymentStatus];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-2xl font-bold text-ink-primary">
              {order.orderNumber}
            </h1>
            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
            <Badge
              variant={
                order.fulfillmentType === "store_pickup" ? "success" : "info"
              }
            >
              {order.fulfillmentType === "store_pickup"
                ? "Showroom Pickup (Sakoli)"
                : `Home Delivery${order.deliveryZoneName ? ` · ${order.deliveryZoneName}` : ""}`}
            </Badge>
            {order.delivery && (
              <Badge
                variant={
                  DELIVERY_STATUS_META[order.delivery.deliveryStatus].variant
                }
              >
                {DELIVERY_STATUS_META[order.delivery.deliveryStatus].label}
              </Badge>
            )}
            <Badge variant={paymentMeta.variant}>{paymentMeta.label}</Badge>
            {order.userId === null && <Badge variant="primary">Guest Order</Badge>}
          </div>
          <p className="text-sm text-ink-secondary">
            Placed {formatOrderDateTimeIST(order.createdAt)} ·{" "}
            {PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod}
          </p>
        </div>

        <Button asChild size="sm" variant="outline">
          <Link href="/admin/orders">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Orders</span>
          </Link>
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 8 Columns: Customer + Items + Payment Records + History */}
        <div className="space-y-6 lg:col-span-8">
          {/* Customer & Shipping Snapshot */}
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader className="border-b border-line pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <User className="h-4 w-4 text-brand-accent" aria-hidden="true" />
                  <span>Customer Details</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 pt-4 text-sm">
                <p className="font-semibold text-ink-primary">
                  {order.customerName}
                </p>
                <p className="inline-flex items-center gap-1.5 text-ink-secondary">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{order.customerPhone}</span>
                </p>
                {order.customerEmail && (
                  <p className="flex items-center gap-1.5 text-ink-secondary">
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="truncate">{order.customerEmail}</span>
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b border-line pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <MapPin
                    className="h-4 w-4 text-brand-accent"
                    aria-hidden="true"
                  />
                  <span>
                    {order.fulfillmentType === "store_pickup"
                      ? "Showroom Pickup (Sakoli)"
                      : "Delivery Address & Dispatch Snapshot"}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 pt-4 text-sm">
                {order.fulfillmentType === "store_pickup" ? (
                  <>
                    <p className="font-semibold text-ink-primary">
                      Free Showroom Pickup — Gonal, Sakoli
                    </p>
                    <p className="text-ink-secondary">
                      Collector: {order.customerName} ({order.customerPhone})
                    </p>
                    <p className="text-xs text-ink-secondary">
                      No delivery-person assignment needed. Mark Ready for
                      Collection and Collected on the right.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold text-ink-primary">
                      {order.shippingAddress.recipientName || order.customerName}
                      {order.shippingAddress.label
                        ? ` (${order.shippingAddress.label})`
                        : ""}
                    </p>
                    <p className="text-ink-secondary">
                      {order.shippingAddress.line1}
                      {order.shippingAddress.line2
                        ? `, ${order.shippingAddress.line2}`
                        : ""}
                    </p>
                    {order.shippingAddress.landmark && (
                      <p className="text-xs text-ink-secondary">
                        Landmark: {order.shippingAddress.landmark}
                      </p>
                    )}
                    <p className="text-ink-secondary">
                      {order.shippingAddress.city}, {order.shippingAddress.state}{" "}
                      –{" "}
                      <span className="price-numeric font-semibold text-ink-primary">
                        {order.shippingAddress.pincode}
                      </span>
                    </p>
                  </>
                )}

                {order.delivery && (
                  <div className="mt-2 space-y-1 rounded-token-sm border border-line bg-canvas p-2.5 text-xs text-ink-secondary">
                    {order.delivery.dispatchMode && (
                      <p>
                        <strong className="text-ink-primary">Mode:</strong>{" "}
                        {DISPATCH_MODE_LABELS[order.delivery.dispatchMode]}
                      </p>
                    )}
                    {order.delivery.assignedToName && (
                      <p>
                        <strong className="text-ink-primary">Assigned:</strong>{" "}
                        {order.delivery.assignedToName}
                        {order.delivery.assignedToPhone
                          ? ` (${order.delivery.assignedToPhone})`
                          : ""}
                      </p>
                    )}
                    {order.delivery.trackingReference && (
                      <p>
                        <strong className="text-ink-primary">Ref:</strong>{" "}
                        <span className="font-mono">
                          {order.delivery.trackingReference}
                        </span>
                      </p>
                    )}
                    {order.delivery.scheduledDate && (
                      <p>
                        <strong className="text-ink-primary">Scheduled:</strong>{" "}
                        {order.delivery.scheduledDate}
                        {order.delivery.scheduledSlot
                          ? ` (${order.delivery.scheduledSlot})`
                          : ""}
                      </p>
                    )}
                    {order.delivery.failureReason && (
                      <p className="text-status-danger">
                        <strong>Failure Reason:</strong>{" "}
                        {order.delivery.failureReason} (Attempt #
                        {order.delivery.attemptCount})
                      </p>
                    )}
                    {order.delivery.internalNotes && (
                      <p className="border-t border-dashed border-line pt-1">
                        <strong className="text-ink-primary">
                          Internal Note (Admin only):
                        </strong>{" "}
                        {order.delivery.internalNotes}
                      </p>
                    )}
                  </div>
                )}

                {order.notes && (
                  <p className="mt-2 rounded-token-sm bg-subtle p-2 text-xs text-ink-secondary">
                    <strong className="text-ink-primary">Customer Note:</strong>{" "}
                    {order.notes}
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Order Items */}
          <Card>
            <CardHeader className="border-b border-line pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Package
                  className="h-4 w-4 text-brand-accent"
                  aria-hidden="true"
                />
                <span>Order Items ({order.itemCount})</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div className="divide-y divide-line">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center gap-4 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-token-sm border border-line bg-product-stage">
                      {item.imageUrl ? (
                        <Image
                          src={item.imageUrl}
                          alt={item.productTitle}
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
                      <p className="font-display text-sm font-bold text-ink-primary">
                        {item.productTitle}
                      </p>
                      <p className="text-xs text-ink-secondary">
                        SKU: <span className="font-mono">{item.sku}</span> · Qty{" "}
                        <strong className="text-ink-primary">
                          {item.quantity}
                        </strong>{" "}
                        × {formatINR(item.unitPrice)}
                      </p>
                    </div>
                    <p className="price-numeric font-display text-base font-bold text-ink-primary">
                      {formatINR(item.lineTotal)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 border-t border-line pt-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Subtotal</span>
                  <span className="price-numeric font-semibold text-ink-primary">
                    {formatINR(order.subtotal)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">
                    Delivery Charge (
                    {DELIVERY_PRICING_SOURCE_LABELS[order.deliveryPricingSource]}
                    )
                  </span>
                  <span className="price-numeric font-semibold text-ink-primary">
                    {order.deliveryFee === 0
                      ? "FREE (₹0)"
                      : formatINR(order.deliveryFee)}
                  </span>
                </div>
                {order.customDeliveryNote && (
                  <p className="text-xs text-ink-secondary">
                    Porter Quote Note: {order.customDeliveryNote}
                  </p>
                )}
                <div className="flex justify-between border-t border-line pt-2 text-base font-bold text-ink-primary">
                  <span>Final Total</span>
                  <span className="price-numeric">
                    {formatINR(order.totalAmount)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Payment Records */}
          <Card>
            <CardHeader className="border-b border-line pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <CreditCard
                  className="h-4 w-4 text-brand-accent"
                  aria-hidden="true"
                />
                <span>Payment Transactions ({order.payments.length})</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {order.payments.length === 0 ? (
                <p className="text-sm text-ink-secondary">
                  No payment transaction rows recorded yet.
                </p>
              ) : (
                <div className="space-y-2.5 text-sm">
                  {order.payments.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-token-md border border-line bg-canvas p-3"
                    >
                      <div className="space-y-0.5">
                        <p className="font-semibold text-ink-primary">
                          Provider:{" "}
                          <span className="font-mono uppercase">
                            {p.provider}
                          </span>{" "}
                          · Status:{" "}
                          <Badge
                            variant={
                              p.status === "captured"
                                ? "success"
                                : p.status === "failed"
                                  ? "danger"
                                  : "warning"
                            }
                          >
                            {p.status}
                          </Badge>
                        </p>
                        {p.providerPaymentId && (
                          <p className="text-xs text-ink-secondary">
                            Reference:{" "}
                            <span className="font-mono text-ink-primary">
                              {p.providerPaymentId}
                            </span>
                          </p>
                        )}
                        <p className="text-xs text-ink-secondary">
                          {p.verifiedAt
                            ? `Verified ${formatOrderDateTimeIST(p.verifiedAt)}`
                            : `Created ${formatOrderDateTimeIST(p.createdAt)}`}
                        </p>
                      </div>
                      <p className="price-numeric font-bold text-ink-primary">
                        {formatINR(p.amount)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Status History */}
          <Card>
            <CardHeader className="border-b border-line pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock
                  className="h-4 w-4 text-brand-accent"
                  aria-hidden="true"
                />
                <span>Order Status History</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <ol className="space-y-4 border-l-2 border-line pl-4">
                {order.history.map((entry) => {
                  const meta = ORDER_STATUS_META[entry.toStatus];
                  return (
                    <li key={entry.id} className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={meta.variant}>{meta.label}</Badge>
                        {entry.fromStatus &&
                          entry.fromStatus !== entry.toStatus && (
                            <span className="text-xs text-ink-secondary">
                              from {ORDER_STATUS_META[entry.fromStatus].label}
                            </span>
                          )}
                        <span className="text-xs text-ink-secondary">
                          · {formatOrderDateTimeIST(entry.createdAt)}
                        </span>
                      </div>
                      {entry.note && (
                        <p className="text-sm text-ink-primary">{entry.note}</p>
                      )}
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>
        </div>

        {/* Right 4 Columns: Invoice Panel + Role-Scoped Controls */}
        <div className="space-y-6 lg:col-span-4">
          <OrderInvoicePanel
            orderId={order.id}
            orderStatus={order.orderStatus}
            invoices={orderInvoices}
            canIssueCreditNote={canIssueCreditNote}
          />
          <AdminOrderDetailControls
            orderId={order.id}
            orderNumber={order.orderNumber}
            currentStatus={order.orderStatus}
            paymentStatus={order.paymentStatus}
            paymentMethod={order.paymentMethod}
            fulfillmentType={order.fulfillmentType}
            deliveryFee={order.deliveryFee}
            inventoryState={order.inventoryState}
            delivery={order.delivery}
            adminRoles={session.roles}
          />
        </div>
      </div>
    </div>
  );
}
