import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  createSupabaseServerClient,
  hasSupabaseAuthCookieServer,
} from "@/lib/supabase/server";

export type AdminRole = "owner" | "manager" | "staff";
export const ALL_ADMIN_ROLES: readonly AdminRole[] = [
  "owner",
  "manager",
  "staff",
];

const ROLE_PRIORITY: Record<AdminRole, number> = {
  owner: 3,
  manager: 2,
  staff: 1,
};

export interface AdminSession {
  userId: string;
  email: string;
  fullName: string | null;
  roles: AdminRole[];
  primaryRole: AdminRole;
}

interface UserRoleRow {
  roles: { name: string } | { name: string }[] | null;
}

function extractAdminRoles(rows: UserRoleRow[] | null): AdminRole[] {
  if (!rows) return [];
  const found = new Set<AdminRole>();

  for (const row of rows) {
    const rel = row.roles;
    const names = Array.isArray(rel)
      ? rel.map((r) => r.name)
      : rel
        ? [rel.name]
        : [];

    for (const name of names) {
      if (name === "owner" || name === "manager" || name === "staff") {
        found.add(name);
      }
    }
  }

  return Array.from(found).sort((a, b) => ROLE_PRIORITY[b] - ROLE_PRIORITY[a]);
}

async function resolveAdminSession(
  existingClient?: SupabaseClient,
  authenticatedUser?: User
): Promise<AdminSession | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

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

    if (authError) {
      if (!authError.message.toLowerCase().includes("auth session missing")) {
        console.error("[admin-auth] getUser failed:", authError.message);
      }
      return null;
    }
    user = fetchedUser;
  }

  if (!user) {
    return null;
  }

  const [
    { data: roleRows, error: roleError },
    { data: profile, error: profileError },
  ] = await Promise.all([
    supabase
      .from("user_roles")
      .select("roles(name)")
      .eq("user_id", user.id),
    supabase
      .from("profiles")
      .select("full_name, email")
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  if (roleError) {
    console.error("[admin-auth] user_roles query failed:", {
      userId: user.id,
      code: roleError.code,
      message: roleError.message,
    });
    return null;
  }

  if (profileError) {
    console.error("[admin-auth] profiles query failed:", {
      userId: user.id,
      code: profileError.code,
      message: profileError.message,
    });
  }

  const roles = extractAdminRoles(roleRows as UserRoleRow[] | null);
  if (roles.length === 0) {
    console.warn("[admin-auth] no admin role resolved for authenticated user:", {
      userId: user.id,
      rawRowCount: roleRows?.length ?? 0,
    });
    return null;
  }

  return {
    userId: user.id,
    email: profile?.email ?? user.email ?? "",
    fullName: profile?.full_name ?? null,
    roles,
    primaryRole: roles[0],
  };
}

/**
 * Request-scoped deduplicated admin session lookup (eliminates duplicate
 * `getUser()` + `user_roles` + `profiles` queries between AdminLayout and child pages).
 */
const getCachedAdminSession = cache(async (): Promise<AdminSession | null> => {
  return resolveAdminSession();
});

/**
 * Verifies the current authenticated user directly against Supabase Auth (`getUser()`)
 * and resolves their RBAC roles from `public.user_roles` under the user's own RLS JWT.
 *
 * Accepts an optional already-authenticated server client & user (e.g. immediately
 * after `signInWithPassword` inside a Server Action, before outgoing Set-Cookie
 * headers have been round-tripped by the browser).
 */
export async function getAdminSession(
  existingClient?: SupabaseClient,
  authenticatedUser?: User
): Promise<AdminSession | null> {
  if (!existingClient && !authenticatedUser) {
    return getCachedAdminSession();
  }
  return resolveAdminSession(existingClient, authenticatedUser);
}

/**
 * Server-side route & Server Action authorization guard.
 * Redirects unauthenticated or unauthorized visitors to `/admin/login`.
 */
export async function requireAdminSession(
  allowedRoles: readonly AdminRole[] = ALL_ADMIN_ROLES
): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) {
    redirect("/admin/login");
  }

  const hasPermission = session.roles.some((role) =>
    allowedRoles.includes(role)
  );
  if (!hasPermission) {
    redirect("/admin/login?error=forbidden");
  }

  return session;
}

/**
 * Throws a clean Error for Server Actions when the caller lacks required role.
 */
export async function assertAdminActionRole(
  allowedRoles: readonly AdminRole[] = ALL_ADMIN_ROLES
): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) {
    throw new Error("Authentication required. Please sign in to the Admin panel.");
  }
  const hasPermission = session.roles.some((role) =>
    allowedRoles.includes(role)
  );
  if (!hasPermission) {
    throw new Error("You do not have permission to perform this action.");
  }
  return session;
}

export async function recordAuditLog(
  params: {
    actorId: string;
    actorEmail: string;
    action: string;
    entityType: string;
    entityId?: string;
    beforeData?: unknown;
    afterData?: unknown;
  },
  existingClient?: SupabaseClient
): Promise<void> {
  if (!isSupabaseConfigured()) return;

  try {
    const supabase = existingClient ?? (await createSupabaseServerClient());
    const { error } = await supabase.from("audit_logs").insert({
      actor_id: params.actorId,
      actor_email: params.actorEmail,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? null,
      before_data: params.beforeData ?? null,
      after_data: params.afterData ?? null,
    });
    if (error) {
      console.error("[admin-auth] audit_logs insert failed:", {
        action: params.action,
        code: error.code,
        message: error.message,
      });
    }
  } catch {
    // Audit logging failures should never crash a completed business action,
    // but are kept strictly inside server-side handlers.
  }
}
