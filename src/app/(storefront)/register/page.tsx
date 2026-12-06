import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, UserPlus } from "lucide-react";
import { CustomerRegisterForm } from "@/components/storefront/auth/customer-register-form";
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
  title: "Create Account",
  description:
    "Create your Gonal customer account to save delivery addresses and sync your cart and wishlist across devices.",
  robots: { index: false, follow: false },
};

export default async function CustomerRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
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
    <div className="mx-auto flex max-w-lg flex-col justify-center px-4 py-10 sm:py-16">
      <Card>
        <CardHeader className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>New Customer</span>
          </div>
          <CardTitle className="font-display text-2xl">
            Create Your Gonal Account
          </CardTitle>
          <CardDescription>
            Save your cart, shortlist appliances with family, and store delivery
            addresses for faster orders.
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
                Account registration requires live Supabase configuration.
              </span>
            </div>
          )}

          <CustomerRegisterForm
            nextPath={params.next}
            disabled={!supabaseReady}
          />

          <div className="border-t border-line pt-4 text-center text-sm text-ink-secondary">
            Already have an account?{" "}
            <Link
              href={
                params.next
                  ? `/login?next=${encodeURIComponent(safeNext)}`
                  : "/login"
              }
              className="font-semibold text-brand-primary hover:underline"
            >
              Sign in
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
