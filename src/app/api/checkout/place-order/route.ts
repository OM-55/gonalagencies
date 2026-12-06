import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import {
  computeServerDeliveryFee,
  validateCustomerCartForCheckout,
} from "@/lib/checkout/server";
import { getEnabledPaymentAdapter } from "@/lib/payments/registry";

const placeOrderSchema = z.object({
  addressId: z.string().uuid("Please select a valid delivery address."),
  paymentProvider: z.string().min(1, "Please select a payment method."),
  idempotencyKey: z
    .string()
    .trim()
    .min(8, "Missing checkout idempotency token.")
    .max(128, "Invalid checkout idempotency token."),
  notes: z
    .string()
    .trim()
    .max(500, "Delivery notes must be 500 characters or fewer.")
    .optional(),
});

interface AtomicOrderRpcResult {
  order_id: string;
  order_number: string;
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  payment_method: string;
  payment_status: string;
  order_status: string;
  already_existed: boolean;
}

/**
 * POST /api/checkout/place-order
 *
 * Security invariants:
 * - Authenticates customer strictly via `supabase.auth.getUser()`.
 * - Verifies selected address belongs to `user.id` under customer RLS.
 * - Rejects disabled or unsupported payment providers.
 * - Never trusts client-submitted prices, discounts, or payment status.
 * - Executes `public.create_order_atomic` via server-only `service_role` inside
 *   a single ACID transaction with idempotency lock + `inventory FOR UPDATE` lock.
 */
export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Checkout is not configured in this environment." },
      { status: 503 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to place an order." },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = placeOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid checkout payload." },
      { status: 400 }
    );
  }

  const adapter = getEnabledPaymentAdapter(parsed.data.paymentProvider);
  if (!adapter) {
    return NextResponse.json(
      {
        error:
          "Selected payment method is currently unavailable. Please choose Cash on Delivery.",
      },
      { status: 400 }
    );
  }

  // Verify the chosen delivery address belongs to the signed-in customer (under RLS)
  const [{ data: address }, { data: profile }] = await Promise.all([
    supabase
      .from("addresses")
      .select(
        "id, label, recipient_name, phone, line1, line2, landmark, city, state, pincode"
      )
      .eq("id", parsed.data.addressId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("email, full_name, phone")
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  if (!address) {
    return NextResponse.json(
      {
        error:
          "Selected delivery address was not found. Please select or add an address.",
      },
      { status: 400 }
    );
  }

  // Pre-check idempotency under customer's own RLS client before running empty-cart validation
  // so retried submissions after cart was already cleared return the existing order cleanly!
  const { data: existingOrder } = await supabase
    .from("orders")
    .select(
      "id, order_number, subtotal, delivery_fee, total_amount, payment_method, payment_status, order_status"
    )
    .eq("user_id", user.id)
    .eq("idempotency_key", parsed.data.idempotencyKey)
    .maybeSingle();

  const serviceClient = createSupabaseServiceClient();

  if (existingOrder) {
    const payment = await adapter.createPaymentIntent({
      orderId: existingOrder.id,
      orderNumber: existingOrder.order_number,
      amountInr: Number(existingOrder.total_amount),
      customerName: address.recipient_name,
      customerPhone: address.phone,
    });

    return NextResponse.json({
      orderId: existingOrder.id,
      orderNumber: existingOrder.order_number,
      subtotal: Number(existingOrder.subtotal),
      deliveryFee: Number(existingOrder.delivery_fee),
      totalAmount: Number(existingOrder.total_amount),
      paymentMethod: existingOrder.payment_method,
      paymentStatus: existingOrder.payment_status,
      orderStatus: existingOrder.order_status,
      alreadyExisted: true,
      payment,
    });
  }

  // Validate live cart items, availability, and server-side totals
  const validation = await validateCustomerCartForCheckout(user.id);
  if (!validation.canCheckout) {
    return NextResponse.json(
      {
        error:
          validation.issues[0] ??
          "Your cart is empty or contains unavailable appliances.",
        issues: validation.issues,
      },
      { status: 409 }
    );
  }

  const shippingSnapshot = {
    addressId: address.id,
    label: address.label,
    recipientName: address.recipient_name,
    phone: address.phone,
    line1: address.line1,
    line2: address.line2,
    landmark: address.landmark,
    city: address.city,
    state: address.state,
    pincode: address.pincode,
  };

  const deliveryFee = computeServerDeliveryFee(validation.subtotal);

  const { data: rpcData, error: rpcError } = await serviceClient.rpc(
    "create_order_atomic",
    {
      p_user_id: user.id,
      p_customer_name:
        address.recipient_name || profile?.full_name || "Customer",
      p_customer_phone: address.phone || profile?.phone || "",
      p_customer_email: profile?.email || user.email || null,
      p_shipping_address: shippingSnapshot,
      p_payment_method: adapter.method,
      p_payment_provider: adapter.id,
      p_notes: parsed.data.notes ?? null,
      p_idempotency_key: parsed.data.idempotencyKey,
      p_delivery_fee: deliveryFee,
    }
  );

  if (rpcError || !rpcData) {
    const rawMsg = rpcError?.message ?? "Could not place order right now.";
    const cleaned = rawMsg.replace(
      /^(CART_EMPTY|PRODUCT_UNAVAILABLE|INSUFFICIENT_STOCK|INVALID_QUANTITY|INVALID_IDEMPOTENCY_KEY|INVALID_PAYMENT_METHOD|UNAUTHORIZED):\s*/i,
      ""
    );
    const isConflict =
      rawMsg.includes("CART_EMPTY") ||
      rawMsg.includes("PRODUCT_UNAVAILABLE") ||
      rawMsg.includes("INSUFFICIENT_STOCK");

    return NextResponse.json(
      { error: cleaned },
      { status: isConflict ? 409 : 500 }
    );
  }

  const created = rpcData as AtomicOrderRpcResult;
  const payment = await adapter.createPaymentIntent({
    orderId: created.order_id,
    orderNumber: created.order_number,
    amountInr: Number(created.total_amount),
    customerName: address.recipient_name,
    customerPhone: address.phone,
  });

  revalidatePath("/cart");
  revalidatePath("/account");
  revalidatePath("/account/orders");
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/products");

  return NextResponse.json({
    orderId: created.order_id,
    orderNumber: created.order_number,
    subtotal: Number(created.subtotal),
    deliveryFee: Number(created.delivery_fee),
    totalAmount: Number(created.total_amount),
    paymentMethod: created.payment_method,
    paymentStatus: created.payment_status,
    orderStatus: created.order_status,
    alreadyExisted: Boolean(created.already_existed),
    payment,
  });
}
