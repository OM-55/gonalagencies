"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { normalizeIndianMobile } from "@/lib/checkout/guest-security";

export interface ClaimGuestOrderState {
  error: string | null;
  success: string | null;
  claimedOrderNumber?: string | null;
}

const claimSchema = z.object({
  orderNumber: z
    .string()
    .trim()
    .min(6, "Enter the guest order number (e.g. GNL-20261207-XXXXXX).")
    .max(40, "Invalid order number."),
  phone: z
    .string()
    .trim()
    .refine(
      (v) => normalizeIndianMobile(v) !== null,
      "Enter the 10-digit mobile number used when placing the guest order."
    ),
});

/**
 * Securely associates an eligible guest order (`user_id is null`) with the
 * currently authenticated customer after verifying mobile number (or email match).
 * Cannot steal any order that already belongs to another customer.
 */
export async function claimGuestOrderAction(
  _prev: ClaimGuestOrderState,
  formData: FormData
): Promise<ClaimGuestOrderState> {
  if (!isSupabaseConfigured()) {
    return { error: "Service unavailable.", success: null };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Please sign in to link a guest order.", success: null };
  }

  const parsed = claimSchema.safeParse({
    orderNumber: formData.get("orderNumber"),
    phone: formData.get("phone"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check your order details.",
      success: null,
    };
  }

  const normalizedPhone = normalizeIndianMobile(parsed.data.phone);
  if (!normalizedPhone) {
    return {
      error: "Enter a valid 10-digit mobile number.",
      success: null,
    };
  }

  const serviceClient = createSupabaseServiceClient();
  const { data, error } = await serviceClient.rpc("claim_guest_order_atomic", {
    p_user_id: user.id,
    p_order_number: parsed.data.orderNumber.toUpperCase(),
    p_phone_last10: normalizedPhone,
    p_user_email: user.email ?? null,
  });

  if (error) {
    return {
      error: error.message.replace(
        /^(UNAUTHORIZED|ORDER_NOT_MATCHED):\s*/i,
        ""
      ),
      success: null,
    };
  }

  const res = data as {
    order_number?: string;
    already_linked?: boolean;
  } | null;

  revalidatePath("/account");
  revalidatePath("/account/orders");

  return {
    error: null,
    success: res?.already_linked
      ? `Order ${res.order_number} is already in your account.`
      : `Guest order ${res?.order_number ?? parsed.data.orderNumber.toUpperCase()} has been linked to your account!`,
    claimedOrderNumber:
      res?.order_number ?? parsed.data.orderNumber.toUpperCase(),
  };
}
