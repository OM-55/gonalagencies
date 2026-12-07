import "server-only";

import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  createSupabaseServerClient,
  hasSupabaseAuthCookieServer,
} from "@/lib/supabase/server";

export type StorefrontAdminRole = "owner" | "manager" | "staff";

const ADMIN_ROLE_PRIORITY: Record<StorefrontAdminRole, number> = {
  owner: 3,
  manager: 2,
  staff: 1,
};

interface UserRoleRow {
  roles: { name: string } | { name: string }[] | null;
}

function extractPrimaryAdminRole(
  rows: UserRoleRow[] | null
): StorefrontAdminRole | null {
  if (!rows) return null;
  const found: StorefrontAdminRole[] = [];
  for (const row of rows) {
    const rel = row.roles;
    const names = Array.isArray(rel)
      ? rel.map((r) => r.name)
      : rel
        ? [rel.name]
        : [];
    for (const name of names) {
      if (name === "owner" || name === "manager" || name === "staff") {
        found.push(name);
      }
    }
  }
  if (found.length === 0) return null;
  found.sort((a, b) => ADMIN_ROLE_PRIORITY[b] - ADMIN_ROLE_PRIORITY[a]);
  return found[0];
}

export interface CustomerSession {
  userId: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  emailVerified: boolean;
  isAdmin: boolean;
  adminRole: StorefrontAdminRole | null;
  whatsappOptIn: boolean;
  emailOptIn: boolean;
}

export interface StorefrontCustomerSummary {
  userId: string;
  email: string;
  fullName: string | null;
  isAdmin?: boolean;
  adminRole?: StorefrontAdminRole | null;
}

/**
 * Allows only safe relative storefront paths and explicitly blocks
 * open redirects and `/admin` routes to maintain strict auth separation.
 */
export function getSafeCustomerRedirect(
  rawNext: string | undefined,
  fallback = "/account"
): string {
  if (!rawNext) return fallback;
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return fallback;
  }
  if (trimmed === "/admin" || trimmed.startsWith("/admin/")) {
    return fallback;
  }
  if (
    trimmed.startsWith("/login") ||
    trimmed.startsWith("/register") ||
    trimmed.startsWith("/auth/")
  ) {
    return fallback;
  }
  return trimmed;
}

/**
 * Resolves the canonical public origin for email verification and password reset links
 * across both localhost development and Vercel Production deployments.
 */
export async function getPublicOrigin(): Promise<string> {
  const hdrs = await headers();
  const forwardedHost = hdrs.get("x-forwarded-host");
  const host = forwardedHost || hdrs.get("host");
  const proto =
    hdrs.get("x-forwarded-proto") ||
    (host?.startsWith("localhost") || host?.startsWith("127.0.0.1")
      ? "http"
      : "https");

  if (host) {
    return `${proto}://${host}`;
  }

  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, "");
  }

  return "http://localhost:3000";
}

async function resolveCustomerSession(
  existingClient?: SupabaseClient,
  authenticatedUser?: User
): Promise<CustomerSession | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  // Zero-network fast path for guest visitors with no Supabase auth cookie
  if (!existingClient && !authenticatedUser) {
    const hasCookie = await hasSupabaseAuthCookieServer();
    if (!hasCookie) {
      return null;
    }
  }

  const supabase = existingClient ?? (await createSupabaseServerClient());

  let user = authenticatedUser ?? null;
  if (!user) {
    const {
      data: { user: fetchedUser },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !fetchedUser) {
      return null;
    }
    user = fetchedUser;
  }

  const [{ data: profile }, { data: roleRows }] = await Promise.all([
    supabase
      .from("profiles")
      .select("email, full_name, phone, whatsapp_opt_in, email_opt_in")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("user_roles")
      .select("roles(name)")
      .eq("user_id", user.id),
  ]);

  const adminRole = extractPrimaryAdminRole(roleRows as UserRoleRow[] | null);

  const metaName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : null;
  const metaPhone =
    typeof user.user_metadata?.phone === "string"
      ? user.user_metadata.phone
      : null;

  return {
    userId: user.id,
    email: profile?.email || user.email || "",
    fullName: profile?.full_name?.trim() || metaName?.trim() || null,
    phone: profile?.phone?.trim() || metaPhone?.trim() || null,
    emailVerified: Boolean(user.email_confirmed_at),
    isAdmin: adminRole !== null,
    adminRole,
    whatsappOptIn: profile?.whatsapp_opt_in !== false,
    emailOptIn: profile?.email_opt_in !== false,
  };
}

/**
 * Request-scoped deduplicated customer session lookup (prevents duplicate
 * `getUser()` + `profiles` calls between StorefrontLayout and Account/Checkout pages).
 */
const getCachedCustomerSession = cache(
  async (): Promise<CustomerSession | null> => resolveCustomerSession()
);

/**
 * Resolves the currently signed-in customer session using Supabase Auth `getUser()`
 * and loads their profile under their own RLS JWT (`auth.uid() = id`).
 */
export async function getCustomerSession(
  existingClient?: SupabaseClient,
  authenticatedUser?: User
): Promise<CustomerSession | null> {
  if (!existingClient && !authenticatedUser) {
    return getCachedCustomerSession();
  }
  return resolveCustomerSession(existingClient, authenticatedUser);
}

/**
 * Server-side route guard for protected customer routes (`/account/*`).
 */
export async function requireCustomerSession(
  nextPath = "/account"
): Promise<CustomerSession> {
  const session = await getCustomerSession();
  if (!session) {
    const safeNext = getSafeCustomerRedirect(nextPath, "/account");
    redirect(`/login?next=${encodeURIComponent(safeNext)}`);
  }
  return session;
}
