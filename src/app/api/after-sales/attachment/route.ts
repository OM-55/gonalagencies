import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { getAdminSession } from "@/lib/auth/admin";
import { getCustomerSession } from "@/lib/auth/customer";

export const dynamic = "force-dynamic";

/**
 * GET /api/after-sales/attachment?path=<orderId>/<file>
 * Redirects to a short-lived (15-min) signed URL for private customer evidence files
 * strictly after verifying Admin role or Customer ownership of the scoped orderId.
 */
export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Storage unavailable." }, { status: 503 });
  }

  const rawPath = request.nextUrl.searchParams.get("path")?.trim() ?? "";
  if (
    !rawPath ||
    rawPath.includes("..") ||
    !/^[0-9a-f-]{36}\/[A-Za-z0-9._-]+$/i.test(rawPath)
  ) {
    return NextResponse.json({ error: "Attachment not found." }, { status: 404 });
  }

  const orderIdPrefix = rawPath.split("/")[0];
  const [admin, customer] = await Promise.all([
    getAdminSession(),
    getCustomerSession(),
  ]);

  const service = createSupabaseServiceClient();
  let allowed = Boolean(admin);

  if (!allowed && customer) {
    const { data: ord } = await service
      .from("orders")
      .select("user_id")
      .eq("id", orderIdPrefix)
      .maybeSingle();
    allowed = Boolean(ord && ord.user_id === customer.userId);
  }

  if (!allowed) {
    return NextResponse.json({ error: "Attachment not found." }, { status: 404 });
  }

  const { data, error } = await service.storage
    .from("support-attachments")
    .createSignedUrl(rawPath, 900);

  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: "Attachment not found." }, { status: 404 });
  }

  return NextResponse.redirect(data.signedUrl, {
    status: 302,
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
