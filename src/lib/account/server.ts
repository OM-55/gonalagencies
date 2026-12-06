import "server-only";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { CustomerSession } from "@/lib/auth/customer";

export interface CustomerAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
}

export interface CustomerAccountData {
  profile: CustomerSession;
  addresses: CustomerAddress[];
  savedWishlistCount: number;
  savedCartItemCount: number;
  ordersCount: number;
}

interface RawAddressRow {
  id: string;
  label: string;
  recipient_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  is_default: boolean;
}

/**
 * Loads the authenticated customer's profile, delivery addresses, and DB cart/wishlist counts
 * strictly under their own RLS JWT (`auth.uid() = user_id`).
 */
export async function getCustomerAccountData(
  session: CustomerSession
): Promise<CustomerAccountData> {
  if (!isSupabaseConfigured()) {
    return {
      profile: session,
      addresses: [],
      savedWishlistCount: 0,
      savedCartItemCount: 0,
      ordersCount: 0,
    };
  }

  const supabase = await createSupabaseServerClient();

  const [
    { data: addressRows },
    { count: wishlistCount },
    { data: cartRow },
    { count: ordersCount },
  ] = await Promise.all([
    supabase
      .from("addresses")
      .select(
        "id, label, recipient_name, phone, line1, line2, landmark, city, state, pincode, is_default"
      )
      .eq("user_id", session.userId)
      .order("is_default", { ascending: false })
      .order("updated_at", { ascending: false }),
    supabase
      .from("wishlists")
      .select("product_id", { count: "exact", head: true })
      .eq("user_id", session.userId),
    supabase
      .from("carts")
      .select("id")
      .eq("user_id", session.userId)
      .maybeSingle(),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("user_id", session.userId),
  ]);

  let savedCartItemCount = 0;
  if (cartRow?.id) {
    const { data: cartItems } = await supabase
      .from("cart_items")
      .select("quantity")
      .eq("cart_id", cartRow.id);
    savedCartItemCount = (cartItems ?? []).reduce(
      (sum, row) => sum + (row.quantity ?? 0),
      0
    );
  }

  const addresses: CustomerAddress[] = ((addressRows ?? []) as RawAddressRow[]).map(
    (row) => ({
      id: row.id,
      label: row.label,
      recipientName: row.recipient_name,
      phone: row.phone,
      line1: row.line1,
      line2: row.line2,
      landmark: row.landmark,
      city: row.city,
      state: row.state,
      pincode: row.pincode,
      isDefault: row.is_default,
    })
  );

  return {
    profile: session,
    addresses,
    savedWishlistCount: wishlistCount ?? 0,
    savedCartItemCount,
    ordersCount: ordersCount ?? 0,
  };
}
