import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  validateCartItemsForCheckout,
  validateCustomerCartForCheckout,
} from "@/lib/checkout/server";
import type { FulfillmentType } from "@/lib/delivery/types";

const guestValidateSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().min(1).max(20),
      })
    )
    .max(50),
  fulfillmentType: z.enum(["delivery", "store_pickup"]).default("delivery"),
  pincode: z.string().trim().max(12).optional().nullable(),
});

/**
 * GET /api/checkout/validate?fulfillmentType=delivery&pincode=441802
 * Re-validates the signed-in customer's DB cart against live prices, stock,
 * and Admin-configured delivery/pickup rules.
 */
export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Checkout is not available in preview mode." },
      { status: 503 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Sign in or POST guest cart items to validate checkout." },
      { status: 401 }
    );
  }

  const rawFulfillment = request.nextUrl.searchParams.get("fulfillmentType");
  const fulfillmentType: FulfillmentType =
    rawFulfillment === "store_pickup" ? "store_pickup" : "delivery";
  const pincode = request.nextUrl.searchParams.get("pincode");

  const summary = await validateCustomerCartForCheckout(user.id, {
    fulfillmentType,
    pincode,
  });
  return NextResponse.json(summary);
}

/**
 * POST /api/checkout/validate
 * Re-validates a guest visitor's cart items against live DB prices, stock,
 * and Admin-configured delivery/pickup rules.
 */
export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Checkout is not available in preview mode." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = guestValidateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid cart payload." },
      { status: 400 }
    );
  }

  const summary = await validateCartItemsForCheckout(parsed.data.items, {
    fulfillmentType: parsed.data.fulfillmentType,
    pincode: parsed.data.pincode ?? null,
  });
  return NextResponse.json(summary);
}
