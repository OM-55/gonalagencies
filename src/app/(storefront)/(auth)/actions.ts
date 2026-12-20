"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getPublicOrigin,
  getSafeCustomerRedirect,
} from "@/lib/auth/customer";
import { checkServerActionRateLimit } from "@/lib/security/rate-limit";

export interface CustomerAuthActionState {
  error: string | null;
  success: string | null;
  pendingVerificationEmail?: string | null;
}

const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Please enter your full name (at least 2 characters).")
      .max(100, "Name must be 100 characters or fewer."),
    email: z.string().trim().email("Please enter a valid email address."),
    phone: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined))
      .refine(
        (v) => !v || /^[0-9+\-\s()]{10,16}$/.test(v),
        "Please enter a valid 10-digit mobile number."
      ),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters long.")
      .max(72, "Password must be 72 characters or fewer."),
    confirmPassword: z.string(),
    nextPath: z.string().optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Please enter your password."),
  nextPath: z.string().optional(),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
});

const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "New password must be at least 8 characters long.")
      .max(72, "Password must be 72 characters or fewer."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export async function signUpCustomerAction(
  _prev: CustomerAuthActionState,
  formData: FormData
): Promise<CustomerAuthActionState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        "Customer accounts are not enabled in this local preview environment yet.",
      success: null,
    };
  }

  const rl = await checkServerActionRateLimit({
    scope: "auth:customer:signup",
    maxRequests: 10,
    windowSeconds: 900,
  });
  if (!rl.allowed) {
    return {
      error:
        "Too many sign-up attempts. Please wait a few minutes and try again.",
      success: null,
    };
  }

  const parsed = registerSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    phone: formData.get("phone") ?? "",
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
    nextPath: formData.get("nextPath") ?? undefined,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Please check your details.",
      success: null,
    };
  }

  const safeNext = getSafeCustomerRedirect(parsed.data.nextPath, "/account");
  const origin = await getPublicOrigin();
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email.toLowerCase(),
    password: parsed.data.password,
    options: {
      data: {
        full_name: parsed.data.fullName,
        phone: parsed.data.phone ?? null,
      },
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(safeNext)}`,
    },
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("already registered") || msg.includes("already exists")) {
      return {
        error:
          "An account with this email already exists. Try signing in or resetting your password.",
        success: null,
      };
    }
    return {
      error: error.message || "Could not create your account. Please try again.",
      success: null,
    };
  }

  // Supabase returns an empty identities array when email already exists with confirmation enabled
  if (
    data.user &&
    Array.isArray(data.user.identities) &&
    data.user.identities.length === 0
  ) {
    return {
      error:
        "An account with this email already exists. Please sign in or reset your password.",
      success: null,
    };
  }

  // If email confirmation is disabled in Supabase, session is immediately active
  if (data.session) {
    revalidatePath("/", "layout");
    redirect(safeNext);
  }

  return {
    error: null,
    success: `Account created! We sent a verification link to ${parsed.data.email.toLowerCase()}. Please verify your email before signing in.`,
    pendingVerificationEmail: parsed.data.email.toLowerCase(),
  };
}

export async function resendVerificationEmailAction(
  email: string
): Promise<{ error: string | null; success: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Authentication service is unavailable.", success: null };
  }

  const rl = await checkServerActionRateLimit({
    scope: "auth:customer:resend",
    maxRequests: 6,
    windowSeconds: 900,
  });
  if (!rl.allowed) {
    return {
      error: "Too many verification email requests. Please wait a few minutes.",
      success: null,
    };
  }

  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    return { error: "Please enter your email address first.", success: null };
  }

  const origin = await getPublicOrigin();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: cleanEmail,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/account`,
    },
  });

  if (error) {
    return {
      error: error.message || "Could not resend verification email right now.",
      success: null,
    };
  }

  return {
    error: null,
    success: `Verification link resent to ${cleanEmail}. Check your inbox and spam folder.`,
  };
}

export async function signInCustomerAction(
  _prev: CustomerAuthActionState,
  formData: FormData
): Promise<CustomerAuthActionState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        "Customer sign-in is not enabled in this local preview environment yet.",
      success: null,
    };
  }

  const rl = await checkServerActionRateLimit({
    scope: "auth:customer:signin",
    maxRequests: 15,
    windowSeconds: 900,
  });
  if (!rl.allowed) {
    return {
      error:
        "Too many sign-in attempts. Please wait a few minutes and try again.",
      success: null,
    };
  }

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    nextPath: formData.get("nextPath") ?? undefined,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Please check your credentials.",
      success: null,
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email.toLowerCase(),
    password: parsed.data.password,
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("email not confirmed")) {
      return {
        error:
          "Please verify your email address before signing in. You can resend the verification email below.",
        success: null,
        pendingVerificationEmail: parsed.data.email.toLowerCase(),
      };
    }
    return {
      error: "Invalid email or password. Please try again.",
      success: null,
    };
  }

  revalidatePath("/", "layout");
  redirect(getSafeCustomerRedirect(parsed.data.nextPath, "/account"));
}

export async function requestPasswordResetAction(
  _prev: CustomerAuthActionState,
  formData: FormData
): Promise<CustomerAuthActionState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        "Password reset is not enabled in this local preview environment yet.",
      success: null,
    };
  }

  const rl = await checkServerActionRateLimit({
    scope: "auth:customer:reset",
    maxRequests: 6,
    windowSeconds: 900,
  });
  if (!rl.allowed) {
    return {
      error: "Too many password reset requests. Please wait a few minutes.",
      success: null,
    };
  }

  const parsed = forgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Enter a valid email address.",
      success: null,
    };
  }

  const origin = await getPublicOrigin();
  const supabase = await createSupabaseServerClient();

  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email.toLowerCase(),
    {
      redirectTo: `${origin}/auth/callback?type=recovery&next=/reset-password`,
    }
  );

  if (error && error.status === 429) {
    return {
      error: "Too many reset attempts. Please wait a minute and try again.",
      success: null,
    };
  }

  // Always return a non-enumerating confirmation message
  return {
    error: null,
    success:
      "If an account is registered with that email, we have sent a password reset link. Please check your inbox.",
  };
}

export async function updatePasswordAction(
  _prev: CustomerAuthActionState,
  formData: FormData
): Promise<CustomerAuthActionState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        "Password update is not enabled in this local preview environment yet.",
      success: null,
    };
  }

  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Please check your password.",
      success: null,
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      error:
        "Your password reset link has expired or is invalid. Please request a new reset email.",
      success: null,
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return {
      error: error.message || "Could not update password. Please try again.",
      success: null,
    };
  }

  revalidatePath("/", "layout");
  redirect("/account?notice=password-updated");
}

export async function signOutCustomerAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  revalidatePath("/", "layout");
  redirect("/");
}
