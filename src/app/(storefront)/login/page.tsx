import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { CustomerLoginForm } from "@/components/storefront/auth/customer-login-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  getCustomerSession,
  getSafeCustomerRedirect,
} from "@/lib/auth/customer";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Sign In",
  description:
    "Sign in to your Gonal customer account to sync your cart, saved appliances, and delivery addresses.",
  robots: { index: false, follow: false },
};

export default async function CustomerLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; setup?: string }>;
}) {
  const params = await searchParams;
  const supabaseReady = isSupabaseConfigured();
  const safeNext = getSafeCustomerRedirect(params.next, "/account");

  if (supabaseReady) {
    const existing = await getCustomerSession();
    if (existing) {
      redirect(safeNext);
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-10 sm:py-16">
      <Card>
        <CardHeader className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Customer Account</span>
          </div>
          <CardTitle className="font-display text-2xl">
            Sign In to Gonal
          </CardTitle>
          <CardDescription>
            Access your saved delivery addresses, wishlist, and cart across
            devices.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {(!supabaseReady || params.setup === "required") && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-token-md border border-status-warning/40 bg-status-warning-bg p-3 text-xs leading-relaxed text-status-warning"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                Customer sign-in requires live Supabase configuration. Guest
                browsing, cart, wishlist, and comparison remain available.
              </span>
            </div>
          )}

          {params.error === "verification-failed" && (
            <div
              role="alert"
              className="rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-sm text-status-danger"
            >
              That email verification link is invalid or has expired. Sign in
              below to resend a fresh link.
            </div>
          )}

          <CustomerLoginForm
            nextPath={params.next}
            disabled={!supabaseReady}
          />

          <div className="border-t border-line pt-4 text-center text-sm text-ink-secondary">
            New to Gonal?{" "}
            <Link
              href={
                params.next
                  ? `/register?next=${encodeURIComponent(safeNext)}`
                  : "/register"
              }
              className="font-semibold text-brand-primary hover:underline"
            >
              Create an account
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
