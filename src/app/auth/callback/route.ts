import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSafeCustomerRedirect } from "@/lib/auth/customer";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

/**
 * Handles Supabase Auth email verification and password recovery callbacks
 * cleanly for customer accounts without ever redirecting into `/admin`.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const typeParam = searchParams.get("type") as EmailOtpType | null;
  const nextParam = searchParams.get("next") ?? undefined;

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=unavailable`);
  }

  const supabase = await createSupabaseServerClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      if (typeParam === "recovery" || nextParam === "/reset-password") {
        return NextResponse.redirect(`${origin}/reset-password`);
      }
      const target = getSafeCustomerRedirect(nextParam, "/account");
      const separator = target.includes("?") ? "&" : "?";
      return NextResponse.redirect(
        `${origin}${target}${separator}verified=1`
      );
    }
  } else if (tokenHash && typeParam && ALLOWED_OTP_TYPES.has(typeParam)) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: typeParam,
    });
    if (!error) {
      if (typeParam === "recovery") {
        return NextResponse.redirect(`${origin}/reset-password`);
      }
      const target = getSafeCustomerRedirect(nextParam, "/account");
      const separator = target.includes("?") ? "&" : "?";
      return NextResponse.redirect(
        `${origin}${target}${separator}verified=1`
      );
    }
  }

  const fallbackPath =
    typeParam === "recovery" || nextParam === "/reset-password"
      ? "/forgot-password?error=expired"
      : "/login?error=verification-failed";

  return NextResponse.redirect(`${origin}${fallbackPath}`);
}
