import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronRight, Package, ShoppingBag } from "lucide-react";
import { requireCustomerSession } from "@/lib/auth/customer";
import { getCustomerOrders } from "@/lib/orders/server";
import {
  formatOrderDateTimeIST,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
} from "@/lib/orders/constants";
import { ClaimGuestOrderCard } from "@/components/storefront/orders/claim-guest-order-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatINR } from "@/lib/utils";

export const metadata: Metadata = {
  title: "My Orders",
  description: "View your Gonal appliance order history and live tracking.",
  robots: { index: false, follow: false },
};

export default async function CustomerOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ claim?: string }>;
}) {
  const [session, params] = await Promise.all([
    requireCustomerSession("/account/orders"),
    searchParams,
  ]);
  const orders = await getCustomerOrders(session.userId);
  const claimOrderNumber = params.claim?.trim().toUpperCase() ?? "";

  return (
    <div className="mx-auto max-w-[1360px] space-y-6 px-4 py-8 sm:py-10 lg:px-6">
      <div className="space-y-2 border-b border-line pb-5">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs text-ink-secondary"
        >
          <Link href="/" className="hover:text-brand-primary">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <Link href="/account" className="hover:text-brand-primary">
            My Account
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="font-semibold text-ink-primary">My Orders</span>
        </nav>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
              Order History &amp; Tracking
            </p>
            <h1 className="font-display text-3xl font-bold text-ink-primary">
              My Orders ({orders.length})
            </h1>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/account">Back to Account</Link>
          </Button>
        </div>
      </div>

      <ClaimGuestOrderCard initialOrderNumber={claimOrderNumber} />

      {orders.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-4 px-6 py-16 text-center">
          <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-subtle text-brand-primary">
            <ShoppingBag className="h-7 w-7" aria-hidden="true" />
          </span>
          <div className="max-w-md space-y-1.5">
            <h2 className="font-display text-xl font-bold text-ink-primary">
              No orders placed yet
            </h2>
            <p className="text-sm text-ink-secondary">
              Once you place an order at Gonal, you can track delivery updates,
              payment status, and itemized receipts here.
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
        <div className="space-y-4">
          {orders.map((order) => {
            const statusMeta = ORDER_STATUS_META[order.orderStatus];
            const paymentMeta = PAYMENT_STATUS_META[order.paymentStatus];

            return (
              <Card key={order.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-ink-primary">
                        {order.orderNumber}
                      </span>
                      <Badge variant={statusMeta.variant}>
                        {statusMeta.label}
                      </Badge>
                      <Badge variant={paymentMeta.variant}>
                        {paymentMeta.label}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-secondary">
                      Placed on {formatOrderDateTimeIST(order.createdAt)} ·{" "}
                      {PAYMENT_METHOD_LABELS[order.paymentMethod] ??
                        order.paymentMethod}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-xs text-ink-secondary">Total</p>
                      <p className="price-numeric font-display text-lg font-bold text-ink-primary">
                        {formatINR(order.totalAmount)}
                      </p>
                    </div>
                    <Button asChild size="sm" variant="outline">
                      <Link
                        href={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
                      >
                        <Package className="h-4 w-4" aria-hidden="true" />
                        <span>View &amp; Track</span>
                      </Link>
                    </Button>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-ink-secondary">
                  <p className="truncate">
                    {order.items
                      .map((i) => `${i.productTitle} (×${i.quantity})`)
                      .join(" · ")}
                  </p>
                  <p className="text-xs">
                    Deliver to:{" "}
                    <strong className="text-ink-primary">
                      {order.shippingAddress.city || "Showroom Delivery"}
                      {order.shippingAddress.pincode
                        ? ` – ${order.shippingAddress.pincode}`
                        : ""}
                    </strong>
                  </p>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
