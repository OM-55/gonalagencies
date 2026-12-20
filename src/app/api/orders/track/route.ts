import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { normalizeIndianMobile } from "@/lib/checkout/guest-security";
import { getAfterSalesForOrder } from "@/lib/after-sales/server";
import { getInvoicesForOrder } from "@/lib/billing/server";
import { getVerifiedOrderByNumberAndPhone } from "@/lib/orders/server";
import { enforceApiRateLimit } from "@/lib/security/rate-limit";

const trackOrderSchema = z.object({
  orderNumber: z
    .string()
    .trim()
    .min(6, "Enter your Gonal order number (e.g. GNL-20261207-XXXXXX).")
    .max(40, "Invalid order number."),
  phone: z
    .string()
    .trim()
    .refine(
      (v) => normalizeIndianMobile(v) !== null,
      "Enter the 10-digit mobile number used during checkout."
    ),
});

/**
 * POST /api/orders/track
 * Securely looks up an order by verifying BOTH Order Number AND 10-digit Mobile Number.
 * Returns a uniform 404 error on any mismatch so attackers cannot enumerate valid order numbers.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceApiRateLimit(request, {
    scope: "api:orders:track",
    maxRequests: 15,
    windowSeconds: 900,
  });
  if (limited) return limited;

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Order tracking is not configured in this environment." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = trackOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check your tracking details." },
      { status: 400 }
    );
  }

  const result = await getVerifiedOrderByNumberAndPhone(
    parsed.data.orderNumber,
    parsed.data.phone
  );

  if (!result) {
    return NextResponse.json(
      {
        error:
          "We could not find an order matching that Order Number and Mobile Number. Please check both details and try again.",
      },
      { status: 404 }
    );
  }

  // Return safe tracking view (omitting internal user_id and raw payment gateway blobs)
  const { order, isGuestOrder } = result;
  const [rawInvoices, afterSales] = await Promise.all([
    getInvoicesForOrder(order.id),
    getAfterSalesForOrder(order.id),
  ]);
  const issuedInvoices = rawInvoices.filter(
    (inv) => inv.status === "issued" && inv.invoiceNumber
  );

  return NextResponse.json({
    isGuestOrder,
    order: {
      orderNumber: order.orderNumber,
      orderStatus: order.orderStatus,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      subtotal: order.subtotal,
      discountAmount: order.discountAmount,
      deliveryFee: order.deliveryFee,
      totalAmount: order.totalAmount,
      itemCount: order.itemCount,
      createdAt: order.createdAt,
      customerName: order.customerName,
      shippingAddress: {
        recipientName: order.shippingAddress.recipientName,
        line1: order.shippingAddress.line1,
        line2: order.shippingAddress.line2,
        landmark: order.shippingAddress.landmark,
        city: order.shippingAddress.city,
        state: order.shippingAddress.state,
        pincode: order.shippingAddress.pincode,
      },
      items: order.items.map((item) => ({
        id: item.id,
        productTitle: item.productTitle,
        sku: item.sku,
        imageUrl: item.imageUrl,
        unitPrice: item.unitPrice,
        unitMrp: item.unitMrp,
        quantity: item.quantity,
        lineTotal: item.lineTotal,
      })),
      history: order.history.map((h) => ({
        id: h.id,
        toStatus: h.toStatus,
        note: h.note,
        createdAt: h.createdAt,
      })),
      invoices: issuedInvoices.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber!,
        docType: inv.docType,
        grandTotal: inv.grandTotal,
        issuedAt: inv.issuedAt,
      })),
      afterSales: {
        returns: afterSales.returns.map((r) => ({
          id: r.id,
          returnNumber: r.returnNumber,
          requestType: r.requestType,
          productTitle: r.productTitleSnapshot,
          quantity: r.quantity,
          status: r.status,
          refundStatus: r.refundStatus,
          customerVisibleNote: r.customerVisibleNote,
        })),
        warranties: afterSales.warranties.map((w) => ({
          id: w.id,
          warrantyNumber: w.warrantyNumber,
          productTitle: w.productTitleSnapshot,
          warrantyType: w.warrantyType,
          startDate: w.startDate,
          endDate: w.endDate,
          durationMonths: w.durationMonths,
        })),
        serviceRequests: afterSales.serviceRequests.map((s) => ({
          id: s.id,
          requestNumber: s.requestNumber,
          productTitle: s.productTitleSnapshot,
          status: s.status,
          preferredDate: s.preferredDate,
          preferredSlot: s.preferredSlot,
          serviceFee: s.serviceFee,
          assignedTechnicianName: s.assignedTechnicianName,
        })),
      },
    },
  });
}
