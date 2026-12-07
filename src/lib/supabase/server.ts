import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { getSupabasePublicEnv } from "./env";

/**
 * Request-scoped Supabase SSR client (deduplicated per React server render
 * via `React.cache` to avoid repeated cookie reads and client initialization).
 */
export const createSupabaseServerClient = cache(async () => {
  const { url, anonKey } = getSupabasePublicEnv();
  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called from a Server Component where mutating cookies is not allowed;
          // middleware refreshes sessions before Server Components render.
        }
      },
    },
  });
});

/**
 * Zero-network check for whether a Supabase auth cookie exists in the request.
 */
export async function hasSupabaseAuthCookieServer(): Promise<boolean> {
  const cookieStore = await cookies();
  return cookieStore
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));
}
