import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  FileText,
  ImageIcon,
  MapPin,
  Package,
  Phone,
  Printer,
} from "lucide-react";
import { requireCustomerSession } from "@/lib/auth/customer";
import { getAfterSalesForOrder } from "@/lib/after-sales/server";
import { getCustomerOrderInvoices } from "@/lib/billing/server";
import { OrderAfterSalesPanel } from "@/components/storefront/orders/order-after-sales-panel";
import {
  DOC_TYPE_SHORT_LABELS,
  formatInvoiceDateIST,
} from "@/lib/billing/types";
import { getCustomerOrderByNumber } from "@/lib/orders/server";
import {
  formatOrderDateTimeIST,
  ORDER_STATUS_META,
  ORDER_TRACKING_STEPS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
} from "@/lib/orders/constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn, formatINR } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Order Details & Tracking",
  robots: { index: false, follow: false },
};

export default async function CustomerOrderDetailPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;
  const session = await requireCustomerSession(
    `/account/orders/${encodeURIComponent(orderNumber)}`
  );

  // Strictly RLS-scoped to session.userId (Customer A cannot view Customer B's order)
  const order = await getCustomerOrderByNumber(session.userId, orderNumber);
  if (!order) {
    notFound();
  }
  const [orderInvoices, afterSales] = await Promise.all([
    getCustomerOrderInvoices(order.id),
    getAfterSalesForOrder(order.id),
  ]);

  const statusMeta = ORDER_STATUS_META[order.orderStatus];
  const paymentMeta = PAYMENT_STATUS_META[order.paymentStatus];
  const activeStepIdx = ORDER_TRACKING_STEPS.findIndex(
    (step) => step.status === order.orderStatus
  );
  const isTerminalException =
    order.orderStatus === "cancelled" ||
    order.orderStatus === "delivery_failed" ||
    order.orderStatus === "return_requested" ||
    order.orderStatus === "returned" ||
    order.orderStatus === "refunded";

  return (
    <div className="mx-auto max-w-[1360px] space-y-6 px-4 py-8 sm:py-10 lg:px-6">
      {/* Header & Breadcrumb */}
      <div className="space-y-3 border-b border-line pb-5">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs text-ink-secondary"
        >
          <Link href="/" className="hover:text-brand-primary">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <Link href="/account" className="hover:text-brand-primary">
            My Account
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <Link href="/account/orders" className="hover:text-brand-primary">
            My Orders
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="font-mono font-semibold text-ink-primary">
            {order.orderNumber}
          </span>
        </nav>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-ink-primary sm:text-3xl">
                Order {order.orderNumber}
              </h1>
              <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
              <Badge variant={paymentMeta.variant}>{paymentMeta.label}</Badge>
            </div>
            <p className="text-sm text-ink-secondary">
              Placed on {formatOrderDateTimeIST(order.createdAt)} ·{" "}
              {PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/support?order=${encodeURIComponent(order.orderNumber)}`}>
                <span>Need Help? Raise Ticket</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/account/orders">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>All Orders</span>
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Visual Fulfillment Progress Stepper */}
      {!isTerminalException && (
        <Card className="p-5">
          <h2 className="mb-4 font-display text-sm font-bold uppercase tracking-wider text-ink-secondary">
            Fulfillment Progress
          </h2>
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {ORDER_TRACKING_STEPS.map((step, idx) => {
              const completed = activeStepIdx >= idx;
              const isCurrent = activeStepIdx === idx;
              return (
                <li
                  key={step.status}
                  className={cn(
                    "flex items-center gap-2 rounded-token-md border px-3 py-2.5 text-xs font-semibold",
                    isCurrent
                      ? "border-brand-primary bg-brand-primary/10 text-brand-primary"
                      : completed
                        ? "border-status-success/40 bg-status-success-bg/60 text-status-success"
                        : "border-line bg-canvas text-ink-secondary"
                  )}
                >
                  <CheckCircle2
                    className={cn(
                      "h-4 w-4 shrink-0",
                      completed ? "opacity-100" : "opacity-35"
                    )}
                    aria-hidden="true"
                  />
                  <span>{step.label}</span>
                </li>
              );
            })}
          </ol>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 8 Columns: Ordered Appliances + Status History Timeline */}
        <div className="space-y-6 lg:col-span-8">
          <Card>
            <CardHeader className="border-b border-line pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Package className="h-4 w-4 text-brand-primary" aria-hidden="true" />
                <span>Ordered Appliances ({order.itemCount})</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-line pt-2">
              {order.items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center gap-4 py-4 first:pt-2 last:pb-1"
                >
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-token-md border border-line bg-product-stage">
                    {item.imageUrl ? (
                      <Image
                        src={item.imageUrl}
                        alt={item.productTitle}
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-ink-secondary">
                        <ImageIcon className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-display text-base font-bold text-ink-primary">
                      {item.productTitle}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      SKU: <span className="font-mono">{item.sku}</span> · Qty{" "}
                      <strong className="text-ink-primary">{item.quantity}</strong>{" "}
                      × {formatINR(item.unitPrice)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="price-numeric font-display text-base font-bold text-ink-primary">
                      {formatINR(item.lineTotal)}
                    </p>
                    {item.unitMrp > item.unitPrice && (
                      <p className="price-numeric text-xs text-ink-secondary line-through">
                        {formatINR(item.unitMrp * item.quantity)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Returns, Warranty & Installation */}
          <OrderAfterSalesPanel
            orderId={order.id}
            orderNumber={order.orderNumber}
            orderStatus={order.orderStatus}
            customerPhone={order.customerPhone}
            items={order.items.map((i) => ({
              id: i.id,
              productTitle: i.productTitle,
              sku: i.sku,
              quantity: i.quantity,
            }))}
            returns={afterSales.returns}
            warranties={afterSales.warranties}
            warrantyClaims={afterSales.warrantyClaims}
            serviceRequests={afterSales.serviceRequests}
            itemPolicies={afterSales.itemPolicies}
            globalReturnWindowDays={afterSales.globalReturnWindowDays}
          />

          {/* Chronological Status History */}
          <Card>
            <CardHeader className="border-b border-line pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4 text-brand-primary" aria-hidden="true" />
                <span>Order Status Timeline</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {order.history.length === 0 ? (
                <p className="text-sm text-ink-secondary">
                  Status history will appear here as our showroom processes your
                  order.
                </p>
              ) : (
                <ol className="space-y-4 border-l-2 border-line pl-4">
                  {order.history.map((entry) => {
                    const meta = ORDER_STATUS_META[entry.toStatus];
                    return (
                      <li key={entry.id} className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                          <span className="text-xs text-ink-secondary">
                            {formatOrderDateTimeIST(entry.createdAt)}
                          </span>
                        </div>
                        {entry.note && (
                          <p className="text-sm text-ink-primary">
                            {entry.note}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right 4 Columns: Invoices, Payment Breakdown & Delivery Address Snapshot */}
        <div className="space-y-6 lg:col-span-4">
          {orderInvoices.length > 0 && (
            <Card>
              <CardHeader className="border-b border-line pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileText
                    className="h-4 w-4 text-brand-primary"
                    aria-hidden="true"
                  />
                  <span>Bills &amp; Invoices</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-4 text-sm">
                {orderInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="rounded-token-md border border-line bg-canvas p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-ink-primary">
                        {inv.invoiceNumber}
                      </span>
                      <Badge
                        variant={
                          inv.docType === "credit_note" ? "warning" : "success"
                        }
                      >
                        {DOC_TYPE_SHORT_LABELS[inv.docType]}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">
                      Issued {formatInvoiceDateIST(inv.issuedAt)} ·{" "}
                      <strong className="text-ink-primary">
                        {inv.docType === "credit_note" ? "−" : ""}
                        {formatINR(inv.grandTotal)}
                      </strong>
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <Button asChild size="sm" variant="primary" className="flex-1">
                        <a href={`/api/invoices/${inv.id}/pdf?download=1`}>
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Download PDF</span>
                        </a>
                      </Button>
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/invoices/${inv.id}/print`} target="_blank">
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Print</span>
                        </Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="border-b border-line pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <CreditCard
                  className="h-4 w-4 text-brand-primary"
                  aria-hidden="true"
                />
                <span>Payment Summary</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-4 text-sm">
              <div className="flex justify-between">
                <span className="text-ink-secondary">Method</span>
                <span className="font-semibold text-ink-primary">
                  {PAYMENT_METHOD_LABELS[order.paymentMethod] ??
                    order.paymentMethod}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-secondary">Status</span>
                <Badge variant={paymentMeta.variant}>{paymentMeta.label}</Badge>
              </div>
              <div className="space-y-1.5 border-t border-line pt-3">
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Subtotal</span>
                  <span className="price-numeric font-semibold text-ink-primary">
                    {formatINR(order.subtotal)}
                  </span>
                </div>
                {order.discountAmount > 0 && (
                  <div className="flex justify-between text-status-success">
                    <span>Discount</span>
                    <span className="price-numeric font-semibold">
                      −{formatINR(order.discountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Delivery</span>
                  <span className="font-semibold text-status-success">
                    {order.deliveryFee === 0
                      ? "FREE"
                      : formatINR(order.deliveryFee)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-line pt-2.5 text-base font-bold text-ink-primary">
                  <span>Total Amount</span>
                  <span className="price-numeric">
                    {formatINR(order.totalAmount)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-line pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <MapPin className="h-4 w-4 text-brand-primary" aria-hidden="true" />
                <span>Delivery Address Snapshot</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 pt-4 text-sm">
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
              <p className="inline-flex items-center gap-1.5 pt-1 text-xs text-ink-secondary">
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{order.shippingAddress.phone || order.customerPhone}</span>
              </p>
              {order.notes && (
                <div className="mt-3 rounded-token-sm bg-subtle p-2.5 text-xs text-ink-secondary">
                  <strong className="text-ink-primary">Customer Note:</strong>{" "}
                  {order.notes}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
