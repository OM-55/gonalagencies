import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, KeyRound } from "lucide-react";
import { ForgotPasswordForm } from "@/components/storefront/auth/forgot-password-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Forgot Password",
  robots: { index: false, follow: false },
};

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const supabaseReady = isSupabaseConfigured();

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-10 sm:py-16">
      <Card>
        <CardHeader className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>Account Recovery</span>
          </div>
          <CardTitle className="font-display text-2xl">
            Reset Your Password
          </CardTitle>
          <CardDescription>
            Enter the email linked to your customer account and we&apos;ll send
            a secure password reset link.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {!supabaseReady && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-token-md border border-status-warning/40 bg-status-warning-bg p-3 text-xs leading-relaxed text-status-warning"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                Password recovery requires live Supabase configuration.
              </span>
            </div>
          )}

          {params.error === "expired" && (
            <div
              role="alert"
              className="rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-sm text-status-danger"
            >
              That password reset link has expired or was already used. Request
              a new link below.
            </div>
          )}

          <ForgotPasswordForm disabled={!supabaseReady} />

          <div className="border-t border-line pt-4 text-center">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-primary hover:underline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Sign In</span>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
