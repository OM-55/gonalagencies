"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  ImageIcon,
  Loader2,
  MapPin,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  UserPlus,
} from "lucide-react";
import {
  formatOrderDateTimeIST,
  ORDER_STATUS_META,
  ORDER_TRACKING_STEPS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
  type OrderStatus,
  type PaymentStatus,
} from "@/lib/orders/constants";
import { Badge } from "@/components/ui/badge";
import {
  GuestAfterSalesCard,
  type TrackedAfterSalesSummary,
} from "./guest-after-sales-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn, formatINR } from "@/lib/utils";

interface TrackedOrderItem {
  id: string;
  productTitle: string;
  sku: string;
  imageUrl: string | null;
  unitPrice: number;
  unitMrp: number;
  quantity: number;
  lineTotal: number;
}

interface TrackedHistoryEntry {
  id: string;
  toStatus: OrderStatus;
  note: string | null;
  createdAt: string;
}

interface TrackedInvoiceSummary {
  id: string;
  invoiceNumber: string;
  docType: "retail_bill" | "bill_of_supply" | "tax_invoice" | "credit_note";
  grandTotal: number;
  issuedAt: string | null;
}

interface TrackedOrderPayload {
  orderNumber: string;
  orderStatus: OrderStatus;
  paymentMethod: string;
  paymentStatus: PaymentStatus;
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  totalAmount: number;
  itemCount: number;
  createdAt: string;
  customerName: string;
  shippingAddress: {
    recipientName?: string;
    line1?: string;
    line2?: string | null;
    landmark?: string | null;
    city?: string;
    state?: string;
    pincode?: string;
  };
  items: TrackedOrderItem[];
  history: TrackedHistoryEntry[];
  invoices?: TrackedInvoiceSummary[];
  afterSales?: TrackedAfterSalesSummary;
}

export function TrackOrderClient({
  initialOrderNumber = "",
}: {
  initialOrderNumber?: string;
}) {
  const [orderNumber, setOrderNumber] = React.useState(initialOrderNumber);
  const [phone, setPhone] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<{
    order: TrackedOrderPayload;
    isGuestOrder: boolean;
  } | null>(null);
  const [downloadingInvId, setDownloadingInvId] = React.useState<string | null>(
    null
  );

  const handleDownloadInvoice = async (inv: TrackedInvoiceSummary) => {
    if (!result || downloadingInvId) return;
    setDownloadingInvId(inv.id);
    setError(null);
    try {
      const res = await fetch("/api/orders/track/invoice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: result.order.orderNumber,
          phone: phone.trim(),
          invoiceId: inv.id,
        }),
      });
      if (!res.ok) {
        setError("Could not download invoice PDF. Please verify your details and try again.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Gonal-${inv.invoiceNumber.replace(/[^A-Za-z0-9_-]/g, "-")}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("Network error while downloading invoice PDF.");
    } finally {
      setDownloadingInvId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);

    const cleanedOrder = orderNumber.trim().toUpperCase();
    const cleanedPhone = phone.trim();

    if (cleanedOrder.length < 6) {
      setError("Enter your Gonal order number (e.g. GNL-20261207-XXXXXX).");
      return;
    }
    if (cleanedPhone.replace(/\D/g, "").length < 10) {
      setError("Enter the 10-digit mobile number used during checkout.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: cleanedOrder,
          phone: cleanedPhone,
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        order?: TrackedOrderPayload;
        isGuestOrder?: boolean;
      };

      if (!res.ok || !data.order) {
        setResult(null);
        setError(
          data.error ??
            "We could not find an order matching those details. Please check both fields."
        );
        return;
      }

      setResult({
        order: data.order,
        isGuestOrder: Boolean(data.isGuestOrder),
      });
    } catch {
      setError("Network error while checking order status. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const order = result?.order ?? null;
  const statusMeta = order ? ORDER_STATUS_META[order.orderStatus] : null;
  const paymentMeta = order ? PAYMENT_STATUS_META[order.paymentStatus] : null;
  const activeStepIndex = order
    ? ORDER_TRACKING_STEPS.findIndex((s) => s.status === order.orderStatus)
    : -1;
  const isTerminalException =
    order !== null &&
    (order.orderStatus === "cancelled" ||
      order.orderStatus === "delivery_failed" ||
      order.orderStatus === "return_requested" ||
      order.orderStatus === "returned" ||
      order.orderStatus === "refunded");

  return (
    <div className="space-y-6">
      {/* Lookup Form Card */}
      <Card>
        <CardHeader className="border-b border-line pb-4">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Search
              className="h-5 w-5 text-brand-primary"
              aria-hidden="true"
            />
            <span>Verify Order Reference</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="track-order-number"
                  className="block text-xs font-semibold text-ink-primary"
                >
                  Order Number *
                </label>
                <Input
                  id="track-order-number"
                  name="orderNumber"
                  required
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
                  placeholder="GNL-20261207-XXXXXX"
                  className="font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="track-phone"
                  className="block text-xs font-semibold text-ink-primary"
                >
                  Checkout Mobile Number (10-digit) *
                </label>
                <Input
                  id="track-phone"
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-sm text-status-danger"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-1.5 text-xs text-ink-secondary">
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <span>
                  Both Order Number and Mobile Number must match to display
                  order details.
                </span>
              </p>

              <Button type="submit" size="lg" variant="accent" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Verifying…</span>
                  </>
                ) : (
                  <>
                    <Package className="h-4 w-4" aria-hidden="true" />
                    <span>Track Order</span>
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Verified Order Result */}
      {order && statusMeta && paymentMeta && (
        <div className="space-y-6">
          {/* Header & Progress Stepper */}
          <Card className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-mono text-xl font-bold text-ink-primary">
                    {order.orderNumber}
                  </h2>
                  <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                  <Badge variant={paymentMeta.variant}>
                    {paymentMeta.label}
                  </Badge>
                  {result?.isGuestOrder && (
                    <Badge variant="primary">Guest Order</Badge>
                  )}
                </div>
                <p className="text-xs text-ink-secondary">
                  Placed on {formatOrderDateTimeIST(order.createdAt)} ·{" "}
                  {PAYMENT_METHOD_LABELS[order.paymentMethod] ??
                    order.paymentMethod}
                </p>
                {order.invoices && order.invoices.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {order.invoices.map((inv) => (
                      <Button
                        key={inv.id}
                        type="button"
                        size="sm"
                        variant={inv.docType === "credit_note" ? "outline" : "primary"}
                        disabled={downloadingInvId === inv.id}
                        onClick={() => handleDownloadInvoice(inv)}
                      >
                        {downloadingInvId === inv.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        <FileText className="h-3.5 w-3.5" />
                        <span>
                          {inv.docType === "credit_note" ? "Credit Note" : "Invoice"} (
                          {inv.invoiceNumber})
                        </span>
                      </Button>
                    ))}
                  </div>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs text-ink-secondary">Total Payable</p>
                <p className="price-numeric font-display text-2xl font-bold text-ink-primary">
                  {formatINR(order.totalAmount)}
                </p>
              </div>
            </div>

            {isTerminalException ? (
              <div className="mt-5 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-4 text-sm text-status-danger">
                <strong>Current Order Status: {statusMeta.label}.</strong> Check
                the timeline below for the latest update from the Gonal
                showroom.
              </div>
            ) : (
              <ol className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {ORDER_TRACKING_STEPS.map((step, index) => {
                  const completed =
                    activeStepIndex >= 0 && index <= activeStepIndex;
                  const current = index === activeStepIndex;
                  return (
                    <li
                      key={step.status}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-token-md border p-3 text-center text-xs",
                        completed
                          ? "border-status-success/40 bg-status-success-bg/60 text-ink-primary"
                          : "border-line bg-canvas text-ink-secondary"
                      )}
                    >
                      <CheckCircle2
                        className={cn(
                          "h-5 w-5",
                          completed
                            ? "text-status-success"
                            : "text-ink-secondary/40"
                        )}
                        aria-hidden="true"
                      />
                      <span className={cn(current && "font-bold")}>
                        {step.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Items & Totals */}
            <Card className="lg:col-span-7">
              <CardHeader className="border-b border-line pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShoppingBag
                    className="h-4 w-4 text-brand-primary"
                    aria-hidden="true"
                  />
                  <span>Ordered Appliances ({order.itemCount})</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                <div className="divide-y divide-line">
                  {order.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0"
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
                          Qty {item.quantity} × {formatINR(item.unitPrice)}
                        </p>
                      </div>
                      <p className="price-numeric font-display text-sm font-bold text-ink-primary">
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
                    <span className="text-ink-secondary">Delivery Fee</span>
                    <span className="font-semibold text-status-success">
                      {order.deliveryFee === 0
                        ? "FREE"
                        : formatINR(order.deliveryFee)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-line pt-2 text-base font-bold text-ink-primary">
                    <span>Final Payable</span>
                    <span className="price-numeric">
                      {formatINR(order.totalAmount)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Delivery Address + Status Timeline */}
            <div className="space-y-6 lg:col-span-5">
              <Card>
                <CardHeader className="border-b border-line pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <MapPin
                      className="h-4 w-4 text-brand-primary"
                      aria-hidden="true"
                    />
                    <span>Delivery Address</span>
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
                    {order.shippingAddress.city}, {order.shippingAddress.state}{" "}
                    –{" "}
                    <span className="price-numeric font-semibold text-ink-primary">
                      {order.shippingAddress.pincode}
                    </span>
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="border-b border-line pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Clock
                      className="h-4 w-4 text-brand-primary"
                      aria-hidden="true"
                    />
                    <span>Order Status Timeline</span>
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
                            <span className="text-xs text-ink-secondary">
                              {formatOrderDateTimeIST(entry.createdAt)}
                            </span>
                          </div>
                          {entry.note && (
                            <p className="text-xs text-ink-primary sm:text-sm">
                              {entry.note}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </CardContent>
              </Card>
            </div>
          </div>

          <GuestAfterSalesCard
            orderNumber={order.orderNumber}
            phone={phone}
            orderStatus={order.orderStatus}
            items={order.items.map((it) => ({
              id: it.id,
              productTitle: it.productTitle,
              quantity: it.quantity,
            }))}
            afterSales={order.afterSales}
            onSubmitted={() => {
              void fetch("/api/orders/track", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  orderNumber: order.orderNumber,
                  phone: phone.trim(),
                }),
              })
                .then((r) => (r.ok ? r.json() : null))
                .then((data) => {
                  if (data?.order) {
                    setResult({
                      order: data.order,
                      isGuestOrder: Boolean(data.isGuestOrder),
                    });
                  }
                })
                .catch(() => undefined);
            }}
          />

          {result?.isGuestOrder && (
            <Card className="border-line bg-subtle/40 p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="flex items-center gap-2 font-display text-sm font-bold text-ink-primary">
                    <BookmarkCheck
                      className="h-4 w-4 text-brand-primary"
                      aria-hidden="true"
                    />
                    <span>Link this guest order to a Gonal account</span>
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Optional: create an account or sign in to save order{" "}
                    <span className="font-mono font-semibold text-ink-primary">
                      {order.orderNumber}
                    </span>{" "}
                    to your personal order history.
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button asChild size="sm" variant="primary">
                    <Link
                      href={`/register?next=${encodeURIComponent(
                        `/account/orders?claim=${order.orderNumber}`
                      )}`}
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      <span>Create Account</span>
                    </Link>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link
                      href={`/login?next=${encodeURIComponent(
                        `/account/orders?claim=${order.orderNumber}`
                      )}`}
                    >
                      <span>Sign In</span>
                    </Link>
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
