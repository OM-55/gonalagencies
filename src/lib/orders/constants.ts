export type OrderStatus =
  | "placed"
  | "confirmed"
  | "processing"
  | "dispatched"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "delivery_failed"
  | "return_requested"
  | "returned"
  | "refunded";

export type PaymentStatus =
  | "unpaid"
  | "pending"
  | "paid"
  | "failed"
  | "refunded"
  | "partial_refund";

export const ALL_ORDER_STATUSES: readonly OrderStatus[] = [
  "placed",
  "confirmed",
  "processing",
  "dispatched",
  "out_for_delivery",
  "delivered",
  "cancelled",
  "delivery_failed",
  "return_requested",
  "returned",
  "refunded",
];

/**
 * Staff role may only transition fulfillment statuses (never cancel/refund/override financials).
 */
export const STAFF_ALLOWED_ORDER_STATUSES: readonly OrderStatus[] = [
  "confirmed",
  "processing",
  "dispatched",
  "out_for_delivery",
  "delivered",
  "delivery_failed",
];

export const ORDER_TRACKING_STEPS: readonly {
  status: OrderStatus;
  label: string;
}[] = [
  { status: "placed", label: "Order Placed" },
  { status: "confirmed", label: "Confirmed" },
  { status: "processing", label: "Preparing" },
  { status: "dispatched", label: "Dispatched" },
  { status: "out_for_delivery", label: "Out for Delivery" },
  { status: "delivered", label: "Delivered" },
];

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; variant: "primary" | "info" | "warning" | "success" | "danger" | "subtle" }
> = {
  placed: { label: "Placed", variant: "info" },
  confirmed: { label: "Confirmed", variant: "primary" },
  processing: { label: "Preparing", variant: "primary" },
  dispatched: { label: "Dispatched", variant: "info" },
  out_for_delivery: { label: "Out for Delivery", variant: "warning" },
  delivered: { label: "Delivered", variant: "success" },
  cancelled: { label: "Cancelled", variant: "danger" },
  delivery_failed: { label: "Delivery Failed", variant: "danger" },
  return_requested: { label: "Return Requested", variant: "warning" },
  returned: { label: "Returned", variant: "subtle" },
  refunded: { label: "Refunded", variant: "subtle" },
};

export const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; variant: "success" | "warning" | "danger" | "subtle" }
> = {
  unpaid: { label: "Pay on Delivery", variant: "warning" },
  pending: { label: "Payment Pending", variant: "warning" },
  paid: { label: "Paid", variant: "success" },
  failed: { label: "Payment Failed", variant: "danger" },
  refunded: { label: "Refunded", variant: "subtle" },
  partial_refund: { label: "Partial Refund", variant: "subtle" },
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cod: "Cash on Delivery",
  upi: "Direct UPI",
  card: "Card",
};

const IST_DATE_TIME = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

export function formatOrderDateTimeIST(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return IST_DATE_TIME.format(date);
}
