import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const ADMIN_LOGIN_PATH = "/admin/login";
const CUSTOMER_LOGIN_PATH = "/login";
const REFRESH_BUFFER_MS = 90_000;

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isAdminRoute =
    pathname === "/admin" || pathname.startsWith("/admin/");
  const isAdminLoginRoute = pathname === ADMIN_LOGIN_PATH;
  const isAccountRoute =
    pathname === "/account" || pathname.startsWith("/account/");

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Fail closed: if Supabase is not configured yet, NEVER expose protected routes.
  if (!supabaseUrl || !supabaseAnonKey) {
    if (isAdminRoute && !isAdminLoginRoute) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = ADMIN_LOGIN_PATH;
      loginUrl.search = "";
      loginUrl.searchParams.set("setup", "required");
      return NextResponse.redirect(loginUrl);
    }
    if (isAccountRoute) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = CUSTOMER_LOGIN_PATH;
      loginUrl.search = "";
      loginUrl.searchParams.set("setup", "required");
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  // Zero-network fast path when no Supabase session cookie is present:
  // - Protected routes redirect immediately (0ms).
  // - Public storefront & API routes skip Supabase SSR initialization completely.
  if (!hasSupabaseAuthCookie(request)) {
    if (isAdminRoute && !isAdminLoginRoute) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = ADMIN_LOGIN_PATH;
      loginUrl.search = "";
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
    if (isAccountRoute) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = CUSTOMER_LOGIN_PATH;
      loginUrl.search = "";
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // Read cookie-stored session locally (0ms, no network round-trip).
  // Only call Supabase Auth `getUser()` in middleware when the access token is
  // missing or within 90 seconds of expiring so cookies stay refreshed.
  // Authoritative server-side verification (`supabase.auth.getUser()` + RBAC/RLS)
  // ALWAYS runs in Server Components (`requireAdminSession`, `requireCustomerSession`),
  // Server Actions, and API routes before any protected data is queried.
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const needsRefresh =
    !session ||
    !session.expires_at ||
    session.expires_at * 1000 < Date.now() + REFRESH_BUFFER_MS;

  let isAuthenticated = Boolean(session?.user);

  if (needsRefresh) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    isAuthenticated = Boolean(user);
  }

  if (isAdminRoute && !isAdminLoginRoute && !isAuthenticated) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = ADMIN_LOGIN_PATH;
    loginUrl.search = "";
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (isAccountRoute && !isAuthenticated) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = CUSTOMER_LOGIN_PATH;
    loginUrl.search = "";
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|images/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
