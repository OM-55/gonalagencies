import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  BookmarkCheck,
  CheckCircle2,
  MapPin,
  Package,
  Phone,
  ShieldCheck,
  ShoppingBag,
  UserPlus,
} from "lucide-react";
import { getCustomerSession } from "@/lib/auth/customer";
import { getGuestTokenForOrderFromCookie } from "@/lib/checkout/guest-security";
import {
  getCustomerOrderByNumber,
  getVerifiedGuestOrderByToken,
  type OrderDetailRecord,
} from "@/lib/orders/server";
import {
  formatOrderDateTimeIST,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
} from "@/lib/orders/constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatINR } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Order Confirmed",
  robots: { index: false, follow: false },
};

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const [session, params] = await Promise.all([
    getCustomerSession(),
    searchParams,
  ]);

  const orderNumber = params.order?.trim();
  if (!orderNumber) {
    notFound();
  }

  let order: OrderDetailRecord | null = null;

  if (session) {
    order = await getCustomerOrderByNumber(session.userId, orderNumber);
  }

  if (!order) {
    const guestToken = await getGuestTokenForOrderFromCookie(orderNumber);
    if (guestToken) {
      order = await getVerifiedGuestOrderByToken(orderNumber, guestToken);
    }
  }

  if (!order) {
    notFound();
  }

  const isGuestOrder = order.userId === null;
  const statusMeta = ORDER_STATUS_META[order.orderStatus];
  const paymentMeta = PAYMENT_STATUS_META[order.paymentStatus];
  const claimHref = `/account/orders?claim=${encodeURIComponent(order.orderNumber)}`;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:py-14">
      <Card className="border-status-success/40 bg-surface p-6 text-center sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-status-success-bg text-status-success">
          <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
        </div>
        <p className="mt-4 text-xs font-bold uppercase tracking-[0.14em] text-status-success">
          {isGuestOrder ? "Guest Order Confirmed" : "Order Confirmed"}
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-ink-primary sm:text-3xl">
          Thank you for shopping with Gonal!
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Your order{" "}
          <strong className="font-mono text-ink-primary">
            {order.orderNumber}
          </strong>{" "}
          was placed on {formatOrderDateTimeIST(order.createdAt)}.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
          <Badge variant={paymentMeta.variant}>{paymentMeta.label}</Badge>
          <Badge variant="subtle">
            {PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod}
          </Badge>
          {isGuestOrder && <Badge variant="primary">Guest Order</Badge>}
        </div>

        {isGuestOrder && (
          <div className="mx-auto mt-5 max-w-xl rounded-token-md border border-brand-primary/25 bg-brand-primary/[0.04] p-3.5 text-left text-xs text-ink-secondary sm:text-sm">
            <p className="flex items-center gap-2 font-semibold text-ink-primary">
              <ShieldCheck
                className="h-4 w-4 shrink-0 text-brand-primary"
                aria-hidden="true"
              />
              <span>Save your Order Reference to track anytime</span>
            </p>
            <p className="mt-1">
              Keep your Order Number{" "}
              <strong className="font-mono text-ink-primary">
                {order.orderNumber}
              </strong>{" "}
              and mobile number{" "}
              <strong className="font-mono text-ink-primary">
                {order.customerPhone}
              </strong>{" "}
              handy to securely check delivery status anytime.
            </p>
          </div>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {isGuestOrder ? (
            <Button asChild size="lg" variant="accent">
              <Link
                href={`/track-order?order=${encodeURIComponent(order.orderNumber)}`}
              >
                <Package className="h-4 w-4" aria-hidden="true" />
                <span>Track Order Anytime</span>
              </Link>
            </Button>
          ) : (
            <Button asChild size="lg" variant="accent">
              <Link
                href={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
              >
                <Package className="h-4 w-4" aria-hidden="true" />
                <span>Track Order Details</span>
              </Link>
            </Button>
          )}
          <Button asChild size="lg" variant="outline">
            <Link href="/products">
              <span>Continue Shopping</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader className="border-b border-line pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin
                className="h-4 w-4 text-brand-primary"
                aria-hidden="true"
              />
              <span>
                {order.fulfillmentType === "store_pickup"
                  ? "Showroom Pickup (Sakoli)"
                  : "Delivery Address"}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 pt-4 text-sm">
            {order.fulfillmentType === "store_pickup" ? (
              <>
                <p className="font-semibold text-ink-primary">
                  Free Showroom Pickup — Gonal, Sakoli
                </p>
                <p className="text-ink-secondary">
                  {order.shippingAddress.line1 ||
                    "Gonal Showroom, Sakoli (near Bhandara), Maharashtra"}
                </p>
                <p className="text-xs text-ink-secondary">
                  Collector: {order.customerName}
                </p>
              </>
            ) : (
              <>
                <p className="font-semibold text-ink-primary">
                  {order.shippingAddress.recipientName || order.customerName}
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
                  {order.shippingAddress.city}, {order.shippingAddress.state} –{" "}
                  <span className="price-numeric font-semibold text-ink-primary">
                    {order.shippingAddress.pincode}
                  </span>
                </p>
              </>
            )}
            <p className="inline-flex items-center gap-1.5 pt-1 text-xs text-ink-secondary">
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{order.shippingAddress.phone || order.customerPhone}</span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b border-line pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShoppingBag
                className="h-4 w-4 text-brand-primary"
                aria-hidden="true"
              />
              <span>Order Summary ({order.itemCount})</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 pt-4 text-sm">
            <ul className="space-y-1.5">
              {order.items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-baseline justify-between gap-2"
                >
                  <span className="truncate text-ink-primary">
                    {item.productTitle}{" "}
                    <span className="text-xs text-ink-secondary">
                      × {item.quantity}
                    </span>
                  </span>
                  <span className="price-numeric shrink-0 font-semibold text-ink-primary">
                    {formatINR(item.lineTotal)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="space-y-1 border-t border-line pt-2.5">
              <div className="flex justify-between text-xs text-ink-secondary">
                <span>Product Subtotal</span>
                <span className="price-numeric">
                  {formatINR(order.subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-ink-secondary">
                <span>
                  {order.fulfillmentType === "store_pickup"
                    ? "Showroom Pickup (Sakoli)"
                    : "Delivery Charge"}
                </span>
                <span className="price-numeric">
                  {order.deliveryFee === 0
                    ? "FREE (₹0)"
                    : formatINR(order.deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-ink-primary">
                <span>Total Payable</span>
                <span className="price-numeric">
                  {formatINR(order.totalAmount)}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Optional Post-Purchase Account Creation & Order Linking */}
      {isGuestOrder && (
        <Card className="border-line bg-subtle/40 p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="flex items-center gap-2 font-display text-sm font-bold text-ink-primary">
                <BookmarkCheck
                  className="h-4 w-4 text-brand-primary"
                  aria-hidden="true"
                />
                <span>Want to save this order to a Gonal account?</span>
              </p>
              <p className="text-xs leading-relaxed text-ink-secondary">
                Create an optional account (or sign in) anytime to securely link
                order{" "}
                <span className="font-mono font-semibold text-ink-primary">
                  {order.orderNumber}
                </span>{" "}
                and keep all your warranties and history in one place.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button asChild size="sm" variant="primary">
                <Link
                  href={`/register?next=${encodeURIComponent(claimHref)}`}
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Create Account</span>
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={`/login?next=${encodeURIComponent(claimHref)}`}>
                  <span>Sign In to Link</span>
                </Link>
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
