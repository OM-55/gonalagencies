"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAdminSession, recordAuditLog } from "@/lib/auth/admin";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters."),
  nextPath: z.string().optional(),
});

export interface AdminLoginActionState {
  error: string | null;
}

function getSafeAdminRedirect(rawNext: string | undefined): string {
  if (!rawNext) return "/admin";
  if (rawNext.startsWith("/admin") && !rawNext.startsWith("//")) {
    return rawNext;
  }
  return "/admin";
}

export async function signInAdminAction(
  _prevState: AdminLoginActionState,
  formData: FormData
): Promise<AdminLoginActionState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        "Supabase authentication is not configured yet. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in your environment.",
    };
  }

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    nextPath: formData.get("nextPath") ?? undefined,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid login details.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return {
      error: "Invalid email or password. Please try again.",
    };
  }

  // Verify the authenticated account actually has an admin RBAC role
  const adminSession = await getAdminSession();
  if (!adminSession) {
    await supabase.auth.signOut();
    return {
      error:
        "This account does not have Gonal Admin access. Ask the store owner to assign an admin role.",
    };
  }

  await recordAuditLog({
    actorId: adminSession.userId,
    actorEmail: adminSession.email,
    action: "admin.sign_in",
    entityType: "session",
  });

  redirect(getSafeAdminRedirect(parsed.data.nextPath));
}

export async function signOutAdminAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  redirect("/admin/login");
}
