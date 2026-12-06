import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { validateCustomerCartForCheckout } from "@/lib/checkout/server";

/**
 * GET /api/checkout/validate
 * Re-validates the signed-in customer's cart against live database prices and stock.
 */
export async function GET() {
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
      { error: "Please sign in to proceed to checkout." },
      { status: 401 }
    );
  }

  const summary = await validateCustomerCartForCheckout(user.id);
  return NextResponse.json(summary);
}
