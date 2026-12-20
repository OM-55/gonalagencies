import { NextResponse, type NextRequest } from "next/server";
import { getAdminSession, recordAuditLog } from "@/lib/auth/admin";
import { parseAnalyticsFilters } from "@/lib/analytics/date-ranges";
import { getAdminAnalyticsDashboardData } from "@/lib/analytics/server";
import {
  buildAnalyticsCsv,
  buildAnalyticsXlsx,
} from "@/lib/analytics/exporters";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/admin/analytics/export
 * Strictly restricted to `owner` and `manager` roles (`analytics:read`).
 * Supports `format=csv` and `format=xlsx`, respecting all active date,
 * status, fulfillment, category, and brand filters. Every export is audited.
 */
export async function GET(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  const canAccessAnalytics = session.roles.some(
    (role) => role === "owner" || role === "manager"
  );
  if (!canAccessAnalytics) {
    return NextResponse.json(
      { error: "Forbidden: Analytics exports require Owner or Manager role." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") === "xlsx" ? "xlsx" : "csv";

  const filters = parseAnalyticsFilters({
    preset: searchParams.get("preset"),
    start: searchParams.get("start"),
    end: searchParams.get("end"),
    granularity: searchParams.get("granularity"),
    status: searchParams.get("status"),
    fulfillment: searchParams.get("fulfillment"),
    categoryId: searchParams.get("categoryId"),
    brandId: searchParams.get("brandId"),
    productId: searchParams.get("productId"),
  });

  const data = await getAdminAnalyticsDashboardData(filters);
  if (data.loadError) {
    return NextResponse.json(
      { error: `Export failed: ${data.loadError}` },
      { status: 500 }
    );
  }

  await recordAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "analytics.exported",
    entityType: "analytics_report",
    afterData: {
      format,
      startDate: filters.startDate,
      endDate: filters.endDate,
      status: filters.status || null,
      fulfillment: filters.fulfillment || null,
      categoryId: filters.categoryId || null,
      brandId: filters.brandId || null,
    },
  });

  const fileSlug = `gonal-analytics-${filters.startDate}-to-${filters.endDate}`;

  if (format === "xlsx") {
    const buffer = buildAnalyticsXlsx(data);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileSlug}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const csv = buildAnalyticsCsv(data);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileSlug}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
