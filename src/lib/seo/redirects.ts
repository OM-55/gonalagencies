import "server-only";

import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

function createPublicReadClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function normalizePath(path: string): string {
  const trimmed = path.trim();
  if (!trimmed.startsWith("/")) return `/${trimmed}`;
  return trimmed.length > 1 ? trimmed.replace(/\/+$/, "") : trimmed;
}

/**
 * Resolves a stored 301 redirect target for an obsolete product/category URL.
 * Guards against loops by rejecting self-redirects.
 */
export async function resolveSeoRedirect(
  pathname: string
): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  const client = createPublicReadClient();
  if (!client) return null;

  const cleanPath = normalizePath(pathname);
  try {
    const { data, error } = await client
      .from("seo_redirects")
      .select("new_path")
      .eq("old_path", cleanPath)
      .maybeSingle();

    if (error || !data?.new_path) return null;
    const target = normalizePath(String(data.new_path));
    if (!target || target === cleanPath) return null;
    return target;
  } catch {
    return null;
  }
}

/**
 * Records a loop-free 301 redirect when an admin renames an existing product
 * or category URL slug. Automatically flattens chains (A->B + B->C becomes A->C)
 * and deletes any reverse redirect (B->A) so redirect loops are impossible.
 */
export async function upsertSeoRedirect(params: {
  oldPath: string;
  newPath: string;
  entityType: "product" | "category" | "page";
}): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const oldPath = normalizePath(params.oldPath);
  const newPath = normalizePath(params.newPath);
  if (!oldPath || !newPath || oldPath === newPath) return;

  try {
    const service = createSupabaseServiceClient();

    // 1. Delete any reverse entry that would create a loop (newPath -> oldPath)
    await service
      .from("seo_redirects")
      .delete()
      .eq("old_path", newPath);

    // 2. Flatten any existing chain pointing to oldPath so max hops stays 1
    await service
      .from("seo_redirects")
      .update({ new_path: newPath })
      .eq("new_path", oldPath)
      .neq("old_path", newPath);

    // 3. Upsert the canonical redirect
    await service.from("seo_redirects").upsert(
      {
        old_path: oldPath,
        new_path: newPath,
        status_code: 301,
        entity_type: params.entityType,
      },
      { onConflict: "old_path" }
    );
  } catch {
    // Non-blocking: never fail a product/category save if redirect log fails
  }
}
