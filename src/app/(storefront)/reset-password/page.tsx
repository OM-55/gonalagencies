import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, KeyRound } from "lucide-react";
import { ResetPasswordForm } from "@/components/storefront/auth/reset-password-form";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCustomerSession } from "@/lib/auth/customer";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Set New Password",
  robots: { index: false, follow: false },
};

export default async function ResetPasswordPage() {
  const supabaseReady = isSupabaseConfigured();
  const session = supabaseReady ? await getCustomerSession() : null;

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-10 sm:py-16">
      <Card>
        <CardHeader className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>Account Security</span>
          </div>
          <CardTitle className="font-display text-2xl">
            Choose a New Password
          </CardTitle>
          <CardDescription>
            Enter a strong password of at least 8 characters for your Gonal
            account.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {!supabaseReady || !session ? (
            <div className="space-y-4">
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-token-md border border-status-warning/40 bg-status-warning-bg p-3.5 text-sm text-status-warning"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Open the password reset link from your email to verify your
                  session before setting a new password.
                </span>
              </div>
              <Button asChild variant="outline" className="w-full">
                <Link href="/forgot-password">Request a New Reset Link</Link>
              </Button>
            </div>
          ) : (
            <ResetPasswordForm />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
