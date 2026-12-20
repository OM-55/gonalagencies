"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAdminSession, recordAuditLog } from "@/lib/auth/admin";
import { checkServerActionRateLimit } from "@/lib/security/rate-limit";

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

  const rl = await checkServerActionRateLimit({
    scope: "auth:admin:signin",
    maxRequests: 10,
    windowSeconds: 900,
  });
  if (!rl.allowed) {
    return {
      error:
        "Too many admin login attempts. Please wait a few minutes and try again.",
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
  const { data: signInData, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !signInData.user) {
    return {
      error: "Invalid email or password. Please try again.",
    };
  }

  // Reuse the SAME authenticated server client whose in-memory session storage
  // already holds the freshly issued JWT (before Set-Cookie round-trips).
  const adminSession = await getAdminSession(supabase, signInData.user);
  if (!adminSession) {
    await supabase.auth.signOut();
    return {
      error:
        "This account does not have Gonal Admin access. Ask the store owner to assign an admin role.",
    };
  }

  await recordAuditLog(
    {
      actorId: adminSession.userId,
      actorEmail: adminSession.email,
      action: "admin.sign_in",
      entityType: "session",
    },
    supabase
  );

  redirect(getSafeAdminRedirect(parsed.data.nextPath));
}

export async function signOutAdminAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  redirect("/admin/login");
}
