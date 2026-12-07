import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Search, ShoppingBag } from "lucide-react";
import { requireAdminSession } from "@/lib/auth/admin";
import { getAdminOrders } from "@/lib/orders/server";
import {
  ALL_ORDER_STATUSES,
  formatOrderDateTimeIST,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
} from "@/lib/orders/constants";
import { DELIVERY_STATUS_META } from "@/lib/delivery/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatINR } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Orders | Admin",
};

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    payment?: string;
    fulfillment?: string;
    deliveryFilter?: string;
    q?: string;
  }>;
}) {
  const params = await searchParams;

  const [, orders] = await Promise.all([
    requireAdminSession(["owner", "manager", "staff"]),
    getAdminOrders({
      status: params.status,
      paymentStatus: params.payment,
      fulfillment: params.fulfillment,
      deliveryFilter: params.deliveryFilter,
      q: params.q,
    }),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-ink-primary">
            Orders &amp; Fulfillment
          </h1>
          <p className="text-sm text-ink-secondary">
            Review customer orders, delivery details, payment verification, and
            fulfillment status history.
          </p>
        </div>
        <Badge variant="subtle" className="px-3 py-1 text-xs">
          {orders.length} order{orders.length === 1 ? "" : "s"}
        </Badge>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <form
          action="/admin/orders"
          method="get"
          className="grid gap-3 md:grid-cols-12"
        >
          <div className="relative md:col-span-4">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-secondary"
              aria-hidden="true"
            />
            <Input
              name="q"
              type="search"
              defaultValue={params.q ?? ""}
              placeholder="Search order #, name, phone..."
              className="pl-9"
            />
          </div>

          <div className="md:col-span-2">
            <select
              name="fulfillment"
              aria-label="Filter by fulfillment type"
              defaultValue={params.fulfillment ?? "all"}
              className="min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
            >
              <option value="all">Delivery + Pickup</option>
              <option value="delivery">Home Delivery</option>
              <option value="store_pickup">Showroom Pickup</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              name="status"
              aria-label="Filter by order status"
              defaultValue={params.status ?? "all"}
              className="min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
            >
              <option value="all">All Order Statuses</option>
              {ALL_ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {ORDER_STATUS_META[s].label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              name="payment"
              aria-label="Filter by payment status"
              defaultValue={params.payment ?? "all"}
              className="min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
            >
              <option value="all">All Payments</option>
              <option value="unpaid">Pay on Delivery</option>
              <option value="pending">Pending</option>
              <option value="paid">Paid</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>

          <div className="flex gap-2 md:col-span-2">
            <Button type="submit" variant="primary" className="flex-1">
              Filter
            </Button>
          </div>
        </form>
      </Card>

      {/* Orders Table / Empty State */}
      {orders.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-subtle text-brand-accent">
            <ShoppingBag className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-ink-primary">
              No orders found
            </h2>
            <p className="max-w-md text-sm text-ink-secondary">
              Customer orders placed through checkout will appear here
              automatically with verified totals and delivery snapshots.
            </p>
          </div>
        </Card>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const statusMeta = ORDER_STATUS_META[order.orderStatus];
            const paymentMeta = PAYMENT_STATUS_META[order.paymentStatus];

            return (
              <Card key={order.id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-ink-primary">
                        {order.orderNumber}
                      </span>
                      <Badge variant={statusMeta.variant}>
                        {statusMeta.label}
                      </Badge>
                      {order.fulfillmentType === "store_pickup" ? (
                        <Badge variant="success">Showroom Pickup</Badge>
                      ) : (
                        <Badge variant="info">
                          Delivery
                          {order.deliveryZoneName
                            ? ` · ${order.deliveryZoneName}`
                            : ""}
                        </Badge>
                      )}
                      {order.delivery && (
                        <Badge
                          variant={
                            DELIVERY_STATUS_META[order.delivery.deliveryStatus]
                              .variant
                          }
                        >
                          {
                            DELIVERY_STATUS_META[order.delivery.deliveryStatus]
                              .label
                          }
                        </Badge>
                      )}
                      <Badge variant={paymentMeta.variant}>
                        {paymentMeta.label}
                      </Badge>
                      <Badge variant="subtle">
                        {PAYMENT_METHOD_LABELS[order.paymentMethod] ??
                          order.paymentMethod}
                      </Badge>
                      {order.userId === null && (
                        <Badge variant="primary">Guest</Badge>
                      )}
                    </div>
                    <p className="text-sm font-medium text-ink-primary">
                      {order.customerName} · {order.customerPhone}
                      {order.customerEmail ? ` · ${order.customerEmail}` : ""}
                    </p>
                    <p className="truncate text-xs text-ink-secondary">
                      {formatOrderDateTimeIST(order.createdAt)} ·{" "}
                      {order.itemCount} item{order.itemCount === 1 ? "" : "s"}:{" "}
                      {order.items
                        .map((i) => `${i.productTitle} (×${i.quantity})`)
                        .join(", ")}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-[11px] uppercase tracking-wide text-ink-secondary">
                        Total
                      </p>
                      <p className="price-numeric font-display text-lg font-bold text-ink-primary">
                        {formatINR(order.totalAmount)}
                      </p>
                    </div>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/admin/orders/${order.id}`}>
                        <span>Manage</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
