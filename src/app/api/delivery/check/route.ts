import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { evaluateDeliveryForCheckout } from "@/lib/delivery/server";
import { enforceApiRateLimit } from "@/lib/security/rate-limit";
import type { DeliveryCheckItemInput, DeliveryScope } from "@/lib/delivery/types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function createPublicReadClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * GET /api/delivery/check?pincode=441802&productId=<uuid>
 * Public, server-authoritative PIN serviceability & Porter delivery charge lookup
 * used by Product Detail Pages.
 */
export async function GET(request: NextRequest) {
  const limited = await enforceApiRateLimit(request, {
    scope: "api:delivery:check",
    maxRequests: 60,
    windowSeconds: 600,
  });
  if (limited) return limited;

  const pincode = request.nextUrl.searchParams.get("pincode") ?? "";
  const productId = request.nextUrl.searchParams.get("productId") ?? "";

  let subtotal = 0;
  const items: DeliveryCheckItemInput[] = [];

  if (isSupabaseConfigured() && UUID_REGEX.test(productId)) {
    const client = createPublicReadClient();
    if (client) {
      const { data: prod } = await client
        .from("products")
        .select(
          "id, name, selling_price, delivery_scope, custom_delivery_fee, pickup_eligible"
        )
        .eq("id", productId)
        .eq("status", "published")
        .maybeSingle();

      if (prod) {
        subtotal = Number(prod.selling_price ?? 0);
        items.push({
          productId: prod.id,
          title: prod.name,
          deliveryScope:
            prod.delivery_scope === "local_only" ||
            prod.delivery_scope === "pickup_only"
              ? (prod.delivery_scope as DeliveryScope)
              : "all_serviceable",
          customDeliveryFee:
            prod.custom_delivery_fee !== null &&
            prod.custom_delivery_fee !== undefined
              ? Number(prod.custom_delivery_fee)
              : null,
          pickupEligible: Boolean(prod.pickup_eligible ?? true),
        });
      }
    }
  }

  const evaluation = await evaluateDeliveryForCheckout({
    fulfillmentType: "delivery",
    pincode,
    subtotal,
    items,
  });

  return NextResponse.json(evaluation);
}
