import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, ArrowLeft, ShieldCheck } from "lucide-react";
import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DEFAULT_STORE_BRAND_CONFIG } from "@/lib/config/store";
import { getAdminSession } from "@/lib/auth/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Admin Sign In",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; setup?: string }>;
}) {
  const params = await searchParams;
  const supabaseReady = isSupabaseConfigured();

  // If already signed in as an admin, go straight to dashboard
  if (supabaseReady) {
    const existing = await getAdminSession();
    if (existing) {
      redirect("/admin");
    }
  }

  return (
    <div className="admin-theme flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 py-12 text-ink-primary">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-token-md bg-brand-primary font-display text-xl font-bold text-brand-primary-fg">
            {DEFAULT_STORE_BRAND_CONFIG.storeName.charAt(0)}
          </span>
          <h1 className="font-display text-2xl font-bold text-ink-primary">
            {DEFAULT_STORE_BRAND_CONFIG.storeName} Owner Control Room
          </h1>
          <p className="text-sm text-ink-secondary">
            Authorized store owners, managers, and staff only.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ShieldCheck
                className="h-5 w-5 text-brand-accent"
                aria-hidden="true"
              />
              <span>Secure Admin Sign In</span>
            </CardTitle>
            <CardDescription>
              Sign in with your verified Gonal Supabase staff credentials.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {!supabaseReady && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-token-md border border-status-warning/40 bg-status-warning-bg p-3.5 text-xs leading-relaxed text-status-warning"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Admin access locked — Supabase environment variables required
                  </p>
                  <p>
                    Configure{" "}
                    <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
                    <code className="font-mono">
                      NEXT_PUBLIC_SUPABASE_ANON_KEY
                    </code>
                    , and{" "}
                    <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code>{" "}
                    in <code className="font-mono">.env.local</code> and Vercel,
                    then run the SQL migrations in{" "}
                    <code className="font-mono">supabase/migrations/</code>.
                  </p>
                </div>
              </div>
            )}

            {params.error === "forbidden" && (
              <div
                role="alert"
                className="rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-sm text-status-danger"
              >
                Your account does not have permission to access that admin
                section.
              </div>
            )}

            <AdminLoginForm
              nextPath={params.next}
              disabled={!supabaseReady}
            />
          </CardContent>
        </Card>

        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to {DEFAULT_STORE_BRAND_CONFIG.storeName} Storefront</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
