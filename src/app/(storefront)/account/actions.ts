"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  hashNotificationContact,
  maskEmailAddress,
  maskIndianPhone,
  normalizeIndianPhoneToE164,
} from "@/lib/notifications/types";

export interface AccountActionResult {
  error: string | null;
  success: string | null;
}

const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(100, "Full name must be 100 characters or fewer."),
  phone: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine(
      (v) => v === null || /^[0-9+\-\s()]{10,16}$/.test(v),
      "Enter a valid 10-digit mobile number."
    ),
});

const addressSchema = z.object({
  id: z.string().uuid().optional(),
  label: z
    .string()
    .trim()
    .min(1, "Address label is required (e.g. Home or Work).")
    .max(40, "Label must be 40 characters or fewer."),
  recipientName: z
    .string()
    .trim()
    .min(2, "Recipient name is required.")
    .max(100, "Recipient name is too long."),
  phone: z
    .string()
    .trim()
    .refine(
      (v) => /^[0-9+\-\s()]{10,16}$/.test(v),
      "Enter a valid delivery phone number."
    ),
  line1: z
    .string()
    .trim()
    .min(4, "House/Flat number and street address is required.")
    .max(200),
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
  city: z.string().trim().min(2, "City / Town is required.").max(80),
  state: z.string().trim().min(2, "State is required.").max(80),
  pincode: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, "PIN code must be exactly 6 digits."),
  isDefault: z.boolean().default(false),
});

async function requireAuthenticatedUser() {
  if (!isSupabaseConfigured()) {
    return { supabase: null, user: null, error: "Service unavailable." };
  }
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      supabase: null,
      user: null,
      error: "Please sign in to manage your account.",
    };
  }
  return { supabase, user, error: null };
}

export async function updateCustomerProfileAction(
  _prev: AccountActionResult,
  formData: FormData
): Promise<AccountActionResult> {
  const { supabase, user, error: authError } = await requireAuthenticatedUser();
  if (!supabase || !user) {
    return { error: authError, success: null };
  }

  const parsed = profileSchema.safeParse({
    fullName: formData.get("fullName"),
    phone: formData.get("phone") ?? "",
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid profile details.",
      success: null,
    };
  }

  const whatsappOptIn = formData.get("whatsappOptIn") === "on";
  const emailOptIn = formData.get("emailOptIn") === "on";

  // Only update full_name, phone, and notification preferences; never overwrite email (enforced by RLS too)
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      phone: parsed.data.phone,
      whatsapp_opt_in: whatsappOptIn,
      email_opt_in: emailOptIn,
    })
    .eq("id", user.id);

  if (error) {
    return {
      error: error.message || "Could not update your profile right now.",
      success: null,
    };
  }

  // Sync global notification_opt_outs so customer preferences apply consistently
  try {
    const service = createSupabaseServiceClient();
    const waE164 = parsed.data.phone
      ? normalizeIndianPhoneToE164(parsed.data.phone)
      : null;
    if (waE164) {
      const waHash = hashNotificationContact("whatsapp", waE164);
      if (!whatsappOptIn) {
        await service.from("notification_opt_outs").upsert(
          {
            channel: "whatsapp",
            contact_hash: waHash,
            contact_masked: maskIndianPhone(waE164),
            source: "account_preference",
            reason: "Customer turned off WhatsApp updates in Account",
          },
          { onConflict: "channel,contact_hash" }
        );
      } else {
        await service
          .from("notification_opt_outs")
          .delete()
          .eq("channel", "whatsapp")
          .eq("contact_hash", waHash);
      }
    }

    const cleanEmail = user.email?.trim().toLowerCase();
    if (cleanEmail) {
      const emHash = hashNotificationContact("email", cleanEmail);
      if (!emailOptIn) {
        await service.from("notification_opt_outs").upsert(
          {
            channel: "email",
            contact_hash: emHash,
            contact_masked: maskEmailAddress(cleanEmail),
            source: "account_preference",
            reason: "Customer turned off Email updates in Account",
          },
          { onConflict: "channel,contact_hash" }
        );
      } else {
        await service
          .from("notification_opt_outs")
          .delete()
          .eq("channel", "email")
          .eq("contact_hash", emHash);
      }
    }
  } catch {
    // Non-blocking sync
  }

  // Keep auth metadata in sync
  await supabase.auth.updateUser({
    data: {
      full_name: parsed.data.fullName,
      phone: parsed.data.phone,
    },
  });

  revalidatePath("/account");
  revalidatePath("/checkout");
  revalidatePath("/", "layout");

  return {
    error: null,
    success: "Profile and notification preferences updated successfully.",
  };
}

export async function saveAddressAction(
  _prev: AccountActionResult,
  formData: FormData
): Promise<AccountActionResult> {
  const { supabase, user, error: authError } = await requireAuthenticatedUser();
  if (!supabase || !user) {
    return { error: authError, success: null };
  }

  const rawId = formData.get("id");
  const parsed = addressSchema.safeParse({
    id: typeof rawId === "string" && rawId.trim() ? rawId.trim() : undefined,
    label: formData.get("label") ?? "Home",
    recipientName: formData.get("recipientName"),
    phone: formData.get("phone"),
    line1: formData.get("line1"),
    line2: formData.get("line2") ?? "",
    landmark: formData.get("landmark") ?? "",
    city: formData.get("city"),
    state: formData.get("state"),
    pincode: formData.get("pincode"),
    isDefault: formData.get("isDefault") === "on",
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Please check address fields.",
      success: null,
    };
  }

  // Count existing addresses so the very first saved address automatically becomes default
  const { count: existingCount } = await supabase
    .from("addresses")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  const shouldBeDefault =
    parsed.data.isDefault || (!parsed.data.id && (existingCount ?? 0) === 0);

  if (shouldBeDefault) {
    await supabase
      .from("addresses")
      .update({ is_default: false })
      .eq("user_id", user.id);
  }

  const payload = {
    label: parsed.data.label,
    recipient_name: parsed.data.recipientName,
    phone: parsed.data.phone,
    line1: parsed.data.line1,
    line2: parsed.data.line2,
    landmark: parsed.data.landmark,
    city: parsed.data.city,
    state: parsed.data.state,
    pincode: parsed.data.pincode,
    is_default: shouldBeDefault,
  };

  if (parsed.data.id) {
    const { error } = await supabase
      .from("addresses")
      .update(payload)
      .eq("id", parsed.data.id)
      .eq("user_id", user.id);

    if (error) {
      return {
        error: error.message || "Could not update delivery address.",
        success: null,
      };
    }

    revalidatePath("/account");
    revalidatePath("/checkout");
    return { error: null, success: "Delivery address updated." };
  }

  const { error } = await supabase.from("addresses").insert({
    ...payload,
    user_id: user.id,
  });

  if (error) {
    return {
      error: error.message || "Could not save delivery address.",
      success: null,
    };
  }

  revalidatePath("/account");
  revalidatePath("/checkout");
  return { error: null, success: "Delivery address added." };
}

export async function setDefaultAddressAction(
  addressId: string
): Promise<AccountActionResult> {
  const { supabase, user, error: authError } = await requireAuthenticatedUser();
  if (!supabase || !user) {
    return { error: authError, success: null };
  }

  if (!z.string().uuid().safeParse(addressId).success) {
    return { error: "Invalid address identifier.", success: null };
  }

  // Verify the address exists and belongs to the signed-in user (enforced by RLS too)
  const { data: target } = await supabase
    .from("addresses")
    .select("id")
    .eq("id", addressId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!target) {
    return { error: "Address not found.", success: null };
  }

  await supabase
    .from("addresses")
    .update({ is_default: false })
    .eq("user_id", user.id);

  const { error } = await supabase
    .from("addresses")
    .update({ is_default: true })
    .eq("id", addressId)
    .eq("user_id", user.id);

  if (error) {
    return { error: error.message || "Could not set default address.", success: null };
  }

  revalidatePath("/account");
  return { error: null, success: "Default delivery address updated." };
}

export async function deleteAddressAction(
  addressId: string
): Promise<AccountActionResult> {
  const { supabase, user, error: authError } = await requireAuthenticatedUser();
  if (!supabase || !user) {
    return { error: authError, success: null };
  }

  if (!z.string().uuid().safeParse(addressId).success) {
    return { error: "Invalid address identifier.", success: null };
  }

  const { data: target } = await supabase
    .from("addresses")
    .select("id, is_default")
    .eq("id", addressId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!target) {
    return { error: "Address not found.", success: null };
  }

  const { error } = await supabase
    .from("addresses")
    .delete()
    .eq("id", addressId)
    .eq("user_id", user.id);

  if (error) {
    return { error: error.message || "Could not delete address.", success: null };
  }

  // If the deleted address was the default, promote the most recent remaining address
  if (target.is_default) {
    const { data: nextAddress } = await supabase
      .from("addresses")
      .select("id")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (nextAddress?.id) {
      await supabase
        .from("addresses")
        .update({ is_default: true })
        .eq("id", nextAddress.id)
        .eq("user_id", user.id);
    }
  }

  revalidatePath("/account");
  return { error: null, success: "Delivery address deleted." };
}
