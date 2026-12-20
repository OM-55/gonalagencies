import { after, NextResponse, type NextRequest } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { CATALOG_CACHE_TAGS } from "@/lib/catalog/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import {
  validateCartItemsForCheckout,
  validateCustomerCartForCheckout,
} from "@/lib/checkout/server";
import {
  buildUpdatedGuestOrderCookieValue,
  generateGuestTrackingToken,
  GUEST_ORDER_COOKIE_NAME,
  normalizeIndianMobile,
  readGuestOrderCookieEntries,
} from "@/lib/checkout/guest-security";
import { getEnabledPaymentAdapter } from "@/lib/payments/registry";
import {
  checkAndEmitInventoryAlerts,
  dispatchCustomerOrderNotification,
  emitAdminAlert,
} from "@/lib/notifications/service";
import { enforceApiRateLimit } from "@/lib/security/rate-limit";
import { logSystemError } from "@/lib/ops/error-logger";
import { formatINR } from "@/lib/utils";

export const maxDuration = 30;

const customerPlaceOrderSchema = z
  .object({
    fulfillmentType: z.enum(["delivery", "store_pickup"]).default("delivery"),
    addressId: z.string().uuid("Please select a valid delivery address.").optional().nullable(),
    pickupContactName: z.string().trim().max(100).optional(),
    pickupContactPhone: z.string().trim().max(24).optional(),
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
    whatsappOptIn: z.boolean().optional(),
    emailOptIn: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.fulfillmentType === "delivery" && !data.addressId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["addressId"],
        message: "Please select a delivery address or switch to Free Showroom Pickup.",
      });
    }
  });

const guestPlaceOrderSchema = z
  .object({
    fulfillmentType: z.enum(["delivery", "store_pickup"]).default("delivery"),
    guest: z.object({
      fullName: z
        .string()
        .trim()
        .min(2, "Please enter your full name (at least 2 characters).")
        .max(100, "Name is too long."),
      phone: z
        .string()
        .trim()
        .refine(
          (val) => normalizeIndianMobile(val) !== null,
          "Please enter a valid 10-digit Indian mobile number."
        ),
      email: z
        .string()
        .trim()
        .optional()
        .transform((v) => (v && v.length > 0 ? v.toLowerCase() : undefined))
        .refine(
          (v) => !v || z.string().email().safeParse(v).success,
          "Please enter a valid email address."
        ),
      line1: z.string().trim().max(200).optional().default(""),
      line2: z
        .string()
        .trim()
        .max(200)
        .optional()
        .transform((v) => (v && v.length > 0 ? v : null)),
      landmark: z
        .string()
        .trim()
        .max(120)
        .optional()
        .transform((v) => (v && v.length > 0 ? v : null)),
      city: z.string().trim().max(80).optional().default(""),
      state: z.string().trim().max(80).optional().default(""),
      pincode: z.string().trim().max(10).optional().default(""),
    }),
    items: z
      .array(
        z.object({
          productId: z.string().uuid("Invalid product in cart."),
          quantity: z.number().int().min(1).max(20),
        })
      )
      .min(1, "Your cart is empty.")
      .max(50),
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
    whatsappOptIn: z.boolean().optional(),
    emailOptIn: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.fulfillmentType === "delivery") {
      if (data.guest.line1.trim().length < 4) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["guest", "line1"],
          message: "House/Flat number and street address is required.",
        });
      }
      if (data.guest.city.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["guest", "city"],
          message: "City / Town is required.",
        });
      }
      if (data.guest.state.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["guest", "state"],
          message: "State is required.",
        });
      }
      if (!/^[0-9]{6}$/.test(data.guest.pincode.trim())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["guest", "pincode"],
          message: "PIN code must be exactly 6 digits.",
        });
      }
    }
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
  fulfillment_type?: string;
  already_existed: boolean;
}

/**
 * POST /api/checkout/place-order
 *
 * Supports BOTH:
 * 1. Signed-in customers (`user !== null`): Home Delivery OR Free Sakoli Showroom Pickup.
 * 2. Guest shoppers (`user === null`): Home Delivery OR Free Sakoli Showroom Pickup.
 *
 * Security invariants:
 * - Never trusts client-submitted prices, discounts, delivery charges, or payment status.
 * - Enforces live DB PIN serviceability & Porter pricing precedence server-side.
 * - Uses atomic PostgreSQL `FOR UPDATE` immediate stock deduction and idempotency keys.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceApiRateLimit(request, {
    scope: "api:checkout:place-order",
    maxRequests: 12,
    windowSeconds: 600,
  });
  if (limited) return limited;

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Checkout is not configured in this environment." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const serviceClient = createSupabaseServiceClient();

  // =========================================================================
  // PATH A: AUTHENTICATED CUSTOMER CHECKOUT
  // =========================================================================
  if (user) {
    const parsed = customerPlaceOrderSchema.safeParse(body);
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

    const isPickup = parsed.data.fulfillmentType === "store_pickup";

    const [{ data: address }, { data: profile }] = await Promise.all([
      !isPickup && parsed.data.addressId
        ? supabase
            .from("addresses")
            .select(
              "id, label, recipient_name, phone, line1, line2, landmark, city, state, pincode"
            )
            .eq("id", parsed.data.addressId)
            .eq("user_id", user.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabase
        .from("profiles")
        .select("email, full_name, phone, whatsapp_opt_in, email_opt_in")
        .eq("id", user.id)
        .maybeSingle(),
    ]);

    if (!isPickup && !address) {
      return NextResponse.json(
        {
          error:
            "Selected delivery address was not found. Please select or add an address.",
        },
        { status: 400 }
      );
    }

    // Idempotency pre-check under customer's RLS client
    const { data: existingOrder } = await supabase
      .from("orders")
      .select(
        "id, order_number, subtotal, delivery_fee, total_amount, payment_method, payment_status, order_status, fulfillment_type"
      )
      .eq("user_id", user.id)
      .eq("idempotency_key", parsed.data.idempotencyKey)
      .maybeSingle();

    if (existingOrder) {
      const payment = await adapter.createPaymentIntent({
        orderId: existingOrder.id,
        orderNumber: existingOrder.order_number,
        amountInr: Number(existingOrder.total_amount),
        customerName:
          address?.recipient_name ||
          parsed.data.pickupContactName ||
          profile?.full_name ||
          "Customer",
        customerPhone:
          address?.phone ||
          parsed.data.pickupContactPhone ||
          profile?.phone ||
          "",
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
        fulfillmentType: existingOrder.fulfillment_type ?? "delivery",
        alreadyExisted: true,
        isGuest: false,
        payment,
      });
    }

    const validation = await validateCustomerCartForCheckout(user.id, {
      fulfillmentType: parsed.data.fulfillmentType,
      pincode: isPickup ? null : address?.pincode ?? null,
    });

    if (validation.items.length === 0 || validation.issues.length > 0) {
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

    if (!validation.delivery.serviceable) {
      return NextResponse.json(
        {
          error:
            validation.delivery.blockingReason ??
            validation.delivery.statusMessage,
        },
        { status: 409 }
      );
    }

    if (!isPickup && adapter.method === "cod" && !validation.delivery.codAllowed) {
      return NextResponse.json(
        {
          error:
            "Cash on Delivery is not enabled for this delivery area. Please contact our Sakoli showroom or choose Free Showroom Pickup.",
        },
        { status: 400 }
      );
    }

    const customerName = isPickup
      ? parsed.data.pickupContactName?.trim() ||
        profile?.full_name?.trim() ||
        "Customer"
      : address!.recipient_name || profile?.full_name || "Customer";

    const rawPhone = isPickup
      ? parsed.data.pickupContactPhone?.trim() || profile?.phone?.trim() || ""
      : address!.phone || profile?.phone || "";

    const normalizedCustomerPhone = isPickup
      ? normalizeIndianMobile(rawPhone)
      : rawPhone;

    if (isPickup && !normalizedCustomerPhone) {
      return NextResponse.json(
        {
          error:
            "Please enter a valid 10-digit Indian mobile number for showroom pickup updates.",
        },
        { status: 400 }
      );
    }

    const shippingSnapshot = isPickup
      ? {
          type: "store_pickup",
          label: "Free Showroom Pickup",
          recipientName: customerName,
          phone: normalizedCustomerPhone ?? rawPhone,
          line1: validation.delivery.storePickupAddress,
          city: "Sakoli",
          state: "Maharashtra",
          pincode: "",
        }
      : {
          addressId: address!.id,
          label: address!.label,
          recipientName: address!.recipient_name,
          phone: address!.phone,
          line1: address!.line1,
          line2: address!.line2,
          landmark: address!.landmark,
          city: address!.city,
          state: address!.state,
          pincode: address!.pincode,
        };

    const resolvedWhatsappOptIn =
      parsed.data.whatsappOptIn ?? profile?.whatsapp_opt_in ?? true;
    const resolvedEmailOptIn =
      parsed.data.emailOptIn ?? profile?.email_opt_in ?? true;

    const { data: rpcData, error: rpcError } = await serviceClient.rpc(
      "create_order_atomic",
      {
        p_user_id: user.id,
        p_customer_name: customerName,
        p_customer_phone: normalizedCustomerPhone ?? rawPhone,
        p_customer_email: profile?.email || user.email || null,
        p_shipping_address: shippingSnapshot,
        p_payment_method: adapter.method,
        p_payment_provider: adapter.id,
        p_notes: parsed.data.notes ?? null,
        p_idempotency_key: parsed.data.idempotencyKey,
        p_delivery_fee: validation.delivery.deliveryFee,
        p_fulfillment_type: parsed.data.fulfillmentType,
        p_delivery_pricing_source: validation.delivery.pricingSource,
        p_delivery_zone_name: validation.delivery.zoneName,
        p_whatsapp_opt_in: resolvedWhatsappOptIn,
        p_email_opt_in: resolvedEmailOptIn,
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

      if (!isConflict) {
        await logSystemError({
          severity: "critical",
          source: "checkout",
          route: "/api/checkout/place-order",
          message: `Customer order RPC failed: ${rawMsg}`,
          errorCode: rpcError?.code ?? null,
          context: {
            fulfillmentType: parsed.data.fulfillmentType,
            paymentProvider: adapter.id,
          },
        });
      }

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
      customerName,
      customerPhone: normalizedCustomerPhone ?? rawPhone,
    });

    revalidateTag(CATALOG_CACHE_TAGS.products);
    revalidatePath("/cart");
    revalidatePath("/account");
    revalidatePath("/account/orders");
    revalidatePath("/admin");
    revalidatePath("/admin/orders");
    revalidatePath("/admin/inventory");
    revalidatePath("/admin/notifications");
    revalidatePath("/products");

    if (!created.already_existed) {
      const orderedProductIds = validation.items.map((item) => item.productId);
      const orderId = created.order_id;
      const orderNumber = created.order_number;
      const orderTotal = Number(created.total_amount);
      after(async () => {
        await Promise.all([
          dispatchCustomerOrderNotification({
            orderId,
            eventKey: "customer.order_placed",
          }),
          emitAdminAlert({
            alertType: "admin.new_order",
            idempotencyKey: `adm:new_order:${orderId}`,
            severity: "info",
            title: `New Order ${orderNumber} (${isPickup ? "Showroom Pickup" : "Delivery"})`,
            message: `${customerName} placed an order for ${formatINR(orderTotal)}.`,
            entityType: "order",
            entityId: orderId,
            actionHref: `/admin/orders/${orderId}`,
          }),
          checkAndEmitInventoryAlerts(orderedProductIds),
        ]);
      });
    }

    return NextResponse.json({
      orderId: created.order_id,
      orderNumber: created.order_number,
      subtotal: Number(created.subtotal),
      deliveryFee: Number(created.delivery_fee),
      totalAmount: Number(created.total_amount),
      paymentMethod: created.payment_method,
      paymentStatus: created.payment_status,
      orderStatus: created.order_status,
      fulfillmentType: created.fulfillment_type ?? parsed.data.fulfillmentType,
      alreadyExisted: Boolean(created.already_existed),
      isGuest: false,
      payment,
    });
  }

  // =========================================================================
  // PATH B: GUEST CHECKOUT (Delivery OR Free Sakoli Showroom Pickup)
  // =========================================================================
  const parsedGuest = guestPlaceOrderSchema.safeParse(body);
  if (!parsedGuest.success) {
    return NextResponse.json(
      {
        error:
          parsedGuest.error.issues[0]?.message ??
          "Please fill in all required checkout fields.",
      },
      { status: 400 }
    );
  }

  const adapter = getEnabledPaymentAdapter(parsedGuest.data.paymentProvider);
  if (!adapter) {
    return NextResponse.json(
      {
        error:
          "Selected payment method is currently unavailable. Please choose Cash on Delivery.",
      },
      { status: 400 }
    );
  }

  const normalizedPhone = normalizeIndianMobile(parsedGuest.data.guest.phone);
  if (!normalizedPhone) {
    return NextResponse.json(
      { error: "Please enter a valid 10-digit Indian mobile number." },
      { status: 400 }
    );
  }

  const isGuestPickup = parsedGuest.data.fulfillmentType === "store_pickup";

  const validation = await validateCartItemsForCheckout(
    parsedGuest.data.items,
    {
      fulfillmentType: parsedGuest.data.fulfillmentType,
      pincode: isGuestPickup ? null : parsedGuest.data.guest.pincode,
    }
  );

  if (validation.items.length === 0 || validation.issues.length > 0) {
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

  if (!validation.delivery.serviceable) {
    return NextResponse.json(
      {
        error:
          validation.delivery.blockingReason ??
          validation.delivery.statusMessage,
      },
      { status: 409 }
    );
  }

  if (
    !isGuestPickup &&
    adapter.method === "cod" &&
    !validation.delivery.codAllowed
  ) {
    return NextResponse.json(
      {
        error:
          "Cash on Delivery is not enabled for this delivery area. Please contact our Sakoli showroom or choose Free Showroom Pickup.",
      },
      { status: 400 }
    );
  }

  const shippingSnapshot = isGuestPickup
    ? {
        type: "store_pickup",
        label: "Free Showroom Pickup",
        recipientName: parsedGuest.data.guest.fullName,
        phone: normalizedPhone,
        line1: validation.delivery.storePickupAddress,
        city: "Sakoli",
        state: "Maharashtra",
        pincode: "",
      }
    : {
        label: "Delivery Address",
        recipientName: parsedGuest.data.guest.fullName,
        phone: normalizedPhone,
        line1: parsedGuest.data.guest.line1,
        line2: parsedGuest.data.guest.line2,
        landmark: parsedGuest.data.guest.landmark,
        city: parsedGuest.data.guest.city,
        state: parsedGuest.data.guest.state,
        pincode: parsedGuest.data.guest.pincode,
      };

  const { rawToken, tokenHash } = generateGuestTrackingToken();

  const rpcItems = parsedGuest.data.items.map((item) => ({
    product_id: item.productId,
    quantity: item.quantity,
  }));

  const guestWhatsappOptIn = parsedGuest.data.whatsappOptIn ?? true;
  const guestEmailOptIn = parsedGuest.data.emailOptIn ?? true;

  const { data: rpcData, error: rpcError } = await serviceClient.rpc(
    "create_guest_order_atomic",
    {
      p_items: rpcItems,
      p_customer_name: parsedGuest.data.guest.fullName,
      p_customer_phone: normalizedPhone,
      p_customer_email: parsedGuest.data.guest.email ?? null,
      p_shipping_address: shippingSnapshot,
      p_payment_method: adapter.method,
      p_payment_provider: adapter.id,
      p_notes: parsedGuest.data.notes ?? null,
      p_idempotency_key: parsedGuest.data.idempotencyKey,
      p_guest_token_hash: tokenHash,
      p_delivery_fee: validation.delivery.deliveryFee,
      p_fulfillment_type: parsedGuest.data.fulfillmentType,
      p_delivery_pricing_source: validation.delivery.pricingSource,
      p_delivery_zone_name: validation.delivery.zoneName,
      p_whatsapp_opt_in: guestWhatsappOptIn,
      p_email_opt_in: guestEmailOptIn,
    }
  );

  if (rpcError || !rpcData) {
    const rawMsg = rpcError?.message ?? "Could not place guest order right now.";
    const cleaned = rawMsg.replace(
      /^(CART_EMPTY|PRODUCT_UNAVAILABLE|INSUFFICIENT_STOCK|INVALID_QUANTITY|INVALID_IDEMPOTENCY_KEY|INVALID_PAYMENT_METHOD|INVALID_TRACKING_TOKEN):\s*/i,
      ""
    );
    const isConflict =
      rawMsg.includes("CART_EMPTY") ||
      rawMsg.includes("PRODUCT_UNAVAILABLE") ||
      rawMsg.includes("INSUFFICIENT_STOCK");

    if (!isConflict) {
      await logSystemError({
        severity: "critical",
        source: "checkout",
        route: "/api/checkout/place-order",
        message: `Guest order RPC failed: ${rawMsg}`,
        errorCode: rpcError?.code ?? null,
        context: {
          fulfillmentType: parsedGuest.data.fulfillmentType,
          paymentProvider: adapter.id,
        },
      });
    }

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
    customerName: parsedGuest.data.guest.fullName,
    customerPhone: normalizedPhone,
  });

  revalidateTag(CATALOG_CACHE_TAGS.products);
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/inventory");
  revalidatePath("/admin/notifications");
  revalidatePath("/products");

  if (!created.already_existed) {
    const orderedProductIds = validation.items.map((item) => item.productId);
    const orderId = created.order_id;
    const orderNumber = created.order_number;
    const orderTotal = Number(created.total_amount);
    const guestName = parsedGuest.data.guest.fullName;
    after(async () => {
      await Promise.all([
        dispatchCustomerOrderNotification({
          orderId,
          eventKey: "customer.order_placed",
        }),
        emitAdminAlert({
          alertType: "admin.new_order",
          idempotencyKey: `adm:new_order:${orderId}`,
          severity: "info",
          title: `New Guest Order ${orderNumber} (${isGuestPickup ? "Showroom Pickup" : "Delivery"})`,
          message: `${guestName} placed a guest order for ${formatINR(orderTotal)}.`,
          entityType: "order",
          entityId: orderId,
          actionHref: `/admin/orders/${orderId}`,
        }),
        checkAndEmitInventoryAlerts(orderedProductIds),
      ]);
    });
  }

  const response = NextResponse.json({
    orderId: created.order_id,
    orderNumber: created.order_number,
    subtotal: Number(created.subtotal),
    deliveryFee: Number(created.delivery_fee),
    totalAmount: Number(created.total_amount),
    paymentMethod: created.payment_method,
    paymentStatus: created.payment_status,
    orderStatus: created.order_status,
    fulfillmentType: created.fulfillment_type ?? parsedGuest.data.fulfillmentType,
    alreadyExisted: Boolean(created.already_existed),
    isGuest: true,
    payment,
  });

  if (!created.already_existed) {
    const existingEntries = await readGuestOrderCookieEntries();
    const cookieVal = buildUpdatedGuestOrderCookieValue(
      existingEntries,
      created.order_number,
      rawToken
    );

    response.cookies.set(GUEST_ORDER_COOKIE_NAME, cookieVal, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }

  return response;
}
