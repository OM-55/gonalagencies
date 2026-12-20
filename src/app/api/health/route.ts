import { NextResponse, type NextRequest } from "next/server";
import { getAdminSession } from "@/lib/auth/admin";
import {
  getAdminSystemHealthReport,
  runMinimalPublicHealthProbe,
} from "@/lib/ops/health";

export const dynamic = "force-dynamic";

/**
 * GET /api/health
 * - Default (public): returns minimal `{ status, timestamp }` suitable for
 *   free external uptime monitors (UptimeRobot / Better Stack) without leaking
 *   internal schema, bucket names, error details, or environment info.
 * - `?detail=1`: requires authenticated `owner` or `manager` session and
 *   returns full database/storage latency and operational telemetry.
 */
export async function GET(request: NextRequest) {
  const wantsDetail = request.nextUrl.searchParams.get("detail") === "1";

  if (wantsDetail) {
    const admin = await getAdminSession();
    if (!admin) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const canView = admin.roles.some(
      (role) => role === "owner" || role === "manager"
    );
    if (!canView) {
      return NextResponse.json(
        { error: "Forbidden: System Health requires Owner or Manager role." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    const report = await getAdminSystemHealthReport();
    return NextResponse.json(report, {
      status: report.status === "healthy" ? 200 : 503,
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  const probe = await runMinimalPublicHealthProbe();
  return NextResponse.json(
    {
      status: probe.ok ? "ok" : "degraded",
      timestamp: probe.timestamp,
    },
    {
      status: probe.ok ? 200 : 503,
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "X-Robots-Tag": "noindex, nofollow",
      },
    }
  );
}
