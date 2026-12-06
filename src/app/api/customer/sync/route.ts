import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getPublishedProductsByIds } from "@/lib/catalog/server";
import type { ProductCardData } from "@/lib/config/store";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const syncMutationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("merge"),
    cart: z
      .array(
        z.object({
          productId: z.string(),
          quantity: z.number().int().min(1).max(20),
        })
      )
      .max(50)
      .default([]),
    wishlist: z.array(z.string()).max(50).default([]),
  }),
  z.object({
    action: z.literal("cart_set"),
    productId: z.string(),
    quantity: z.number().int().min(0).max(20),
  }),
  z.object({
    action: z.literal("cart_remove"),
    productId: z.string(),
  }),
  z.object({
    action: z.literal("cart_clear"),
  }),
  z.object({
    action: z.literal("wishlist_set"),
    productId: z.string(),
    saved: z.boolean(),
  }),
  z.object({
    action: z.literal("wishlist_toggle"),
    productId: z.string(),
  }),
]);

async function ensureUserCartId(
  supabase: SupabaseClient,
  userId: string
): Promise<string | null> {
  const { data: existing } = await supabase
    .from("carts")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();

  if (existing?.id) return existing.id;

  const { data: created, error } = await supabase
    .from("carts")
    .upsert({ user_id: userId }, { onConflict: "user_id" })
    .select("id")
    .single();

  if (error || !created?.id) return null;
  return created.id;
}

async function loadHydratedCustomerState(
  supabase: SupabaseClient,
  userId: string
): Promise<{
  cartItems: { product: ProductCardData; quantity: number }[];
  wishlistItems: ProductCardData[];
}> {
  const [{ data: cartRow }, { data: wishlistRows }] = await Promise.all([
    supabase
      .from("carts")
      .select("id")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("wishlists")
      .select("product_id")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
  ]);

  let rawCartItems: { product_id: string; quantity: number }[] = [];
  if (cartRow?.id) {
    const { data: items } = await supabase
      .from("cart_items")
      .select("product_id, quantity")
      .eq("cart_id", cartRow.id)
      .order("created_at", { ascending: true });
    rawCartItems = items ?? [];
  }

  const wishlistProductIds = (wishlistRows ?? []).map((r) => r.product_id);
  const allProductIds = [
    ...rawCartItems.map((i) => i.product_id),
    ...wishlistProductIds,
  ];

  const publishedProducts = await getPublishedProductsByIds(allProductIds);
  const byId = new Map<string, ProductCardData>(
    publishedProducts.map((p) => [p.id, p])
  );

  const cartItems: { product: ProductCardData; quantity: number }[] = [];
  for (const row of rawCartItems) {
    const product = byId.get(row.product_id);
    if (product) {
      cartItems.push({
        product,
        quantity: Math.max(1, Math.min(20, row.quantity)),
      });
    }
  }

  const wishlistItems: ProductCardData[] = [];
  for (const id of wishlistProductIds) {
    const product = byId.get(id);
    if (product) wishlistItems.push(product);
  }

  return { cartItems, wishlistItems };
}

/**
 * GET /api/customer/sync
 * Returns the signed-in customer's DB-backed cart and wishlist under their own RLS JWT.
 */
export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ authenticated: false });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ authenticated: false });
  }

  const [{ cartItems, wishlistItems }, { data: profile }] = await Promise.all([
    loadHydratedCustomerState(supabase, user.id),
    supabase
      .from("profiles")
      .select("full_name, email")
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  return NextResponse.json({
    authenticated: true,
    user: {
      userId: user.id,
      email: profile?.email || user.email || "",
      fullName: profile?.full_name || null,
    },
    cartItems,
    wishlistItems,
  });
}

/**
 * POST /api/customer/sync
 * Performs RLS-enforced cart/wishlist mutations and guest-to-customer merges.
 * Enforces unique (cart_id, product_id) and (user_id, product_id) to prevent duplicates.
 */
export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 503 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = syncMutationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid sync payload." },
      { status: 400 }
    );
  }

  const payload = parsed.data;

  if (payload.action === "merge") {
    // Deduplicate incoming guest cart entries and validate UUIDs
    const guestCartQtyByProduct = new Map<string, number>();
    for (const item of payload.cart) {
      if (!UUID_REGEX.test(item.productId)) continue;
      const prev = guestCartQtyByProduct.get(item.productId) ?? 0;
      guestCartQtyByProduct.set(
        item.productId,
        Math.min(20, prev + item.quantity)
      );
    }

    const guestWishlistIds = Array.from(
      new Set(payload.wishlist.filter((id) => UUID_REGEX.test(id)))
    );

    const candidateIds = [
      ...Array.from(guestCartQtyByProduct.keys()),
      ...guestWishlistIds,
    ];

    // Verify only real published products are persisted to Postgres
    const validPublished = await getPublishedProductsByIds(candidateIds);
    const validSet = new Set(validPublished.map((p) => p.id));

    const validCartEntries = Array.from(guestCartQtyByProduct.entries()).filter(
      ([productId]) => validSet.has(productId)
    );

    if (validCartEntries.length > 0) {
      const cartId = await ensureUserCartId(supabase, user.id);
      if (cartId) {
        const { data: existingRows } = await supabase
          .from("cart_items")
          .select("product_id, quantity")
          .eq("cart_id", cartId);

        const existingMap = new Map(
          (existingRows ?? []).map((r) => [r.product_id, r.quantity])
        );

        const upsertRows = validCartEntries.map(([productId, guestQty]) => ({
          cart_id: cartId,
          product_id: productId,
          quantity: Math.min(20, (existingMap.get(productId) ?? 0) + guestQty),
        }));

        await supabase
          .from("cart_items")
          .upsert(upsertRows, { onConflict: "cart_id,product_id" });
      }
    }

    const validWishlistRows = guestWishlistIds
      .filter((productId) => validSet.has(productId))
      .map((productId) => ({
        user_id: user.id,
        product_id: productId,
      }));

    if (validWishlistRows.length > 0) {
      await supabase.from("wishlists").upsert(validWishlistRows, {
        onConflict: "user_id,product_id",
        ignoreDuplicates: true,
      });
    }
  } else if (payload.action === "cart_set") {
    if (UUID_REGEX.test(payload.productId)) {
      const cartId = await ensureUserCartId(supabase, user.id);
      if (cartId) {
        if (payload.quantity <= 0) {
          await supabase
            .from("cart_items")
            .delete()
            .eq("cart_id", cartId)
            .eq("product_id", payload.productId);
        } else {
          const valid = await getPublishedProductsByIds([payload.productId]);
          if (valid.length > 0) {
            await supabase.from("cart_items").upsert(
              {
                cart_id: cartId,
                product_id: payload.productId,
                quantity: Math.max(1, Math.min(20, payload.quantity)),
              },
              { onConflict: "cart_id,product_id" }
            );
          }
        }
      }
    }
  } else if (payload.action === "cart_remove") {
    if (UUID_REGEX.test(payload.productId)) {
      const { data: cartRow } = await supabase
        .from("carts")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (cartRow?.id) {
        await supabase
          .from("cart_items")
          .delete()
          .eq("cart_id", cartRow.id)
          .eq("product_id", payload.productId);
      }
    }
  } else if (payload.action === "cart_clear") {
    const { data: cartRow } = await supabase
      .from("carts")
      .select("id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (cartRow?.id) {
      await supabase.from("cart_items").delete().eq("cart_id", cartRow.id);
    }
  } else if (payload.action === "wishlist_set") {
    if (UUID_REGEX.test(payload.productId)) {
      if (!payload.saved) {
        await supabase
          .from("wishlists")
          .delete()
          .eq("user_id", user.id)
          .eq("product_id", payload.productId);
      } else {
        const valid = await getPublishedProductsByIds([payload.productId]);
        if (valid.length > 0) {
          await supabase.from("wishlists").upsert(
            {
              user_id: user.id,
              product_id: payload.productId,
            },
            { onConflict: "user_id,product_id", ignoreDuplicates: true }
          );
        }
      }
    }
  } else if (payload.action === "wishlist_toggle") {
    if (UUID_REGEX.test(payload.productId)) {
      const { data: existing } = await supabase
        .from("wishlists")
        .select("product_id")
        .eq("user_id", user.id)
        .eq("product_id", payload.productId)
        .maybeSingle();

      if (existing) {
        await supabase
          .from("wishlists")
          .delete()
          .eq("user_id", user.id)
          .eq("product_id", payload.productId);
      } else {
        const valid = await getPublishedProductsByIds([payload.productId]);
        if (valid.length > 0) {
          await supabase.from("wishlists").upsert(
            {
              user_id: user.id,
              product_id: payload.productId,
            },
            { onConflict: "user_id,product_id", ignoreDuplicates: true }
          );
        }
      }
    }
  }

  const hydrated = await loadHydratedCustomerState(supabase, user.id);
  return NextResponse.json({
    authenticated: true,
    ...hydrated,
  });
}
