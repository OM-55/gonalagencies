import type { Metadata } from "next";
import { requireAdminSession } from "@/lib/auth/admin";
import { parseAnalyticsFilters } from "@/lib/analytics/date-ranges";
import { getAdminAnalyticsDashboardData } from "@/lib/analytics/server";
import { AnalyticsDashboardClient } from "@/components/admin/analytics/analytics-dashboard-client";

export const metadata: Metadata = {
  title: "Analytics & Business Intelligence · Admin",
};

export const dynamic = "force-dynamic";

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{
    preset?: string;
    start?: string;
    end?: string;
    granularity?: string;
    status?: string;
    fulfillment?: string;
    categoryId?: string;
    brandId?: string;
    productId?: string;
    tab?: string;
  }>;
}) {
  // Strictly restricted to owner & manager (`analytics:read`); blocks staff/customer/anon
  await requireAdminSession(["owner", "manager"]);

  const sp = await searchParams;
  const filters = parseAnalyticsFilters({
    preset: sp.preset,
    start: sp.start,
    end: sp.end,
    granularity: sp.granularity,
    status: sp.status,
    fulfillment: sp.fulfillment,
    categoryId: sp.categoryId,
    brandId: sp.brandId,
    productId: sp.productId,
  });

  const data = await getAdminAnalyticsDashboardData(filters);

  const initialTab =
    sp.tab === "orders" ||
    sp.tab === "products" ||
    sp.tab === "inventory" ||
    sp.tab === "customers"
      ? sp.tab
      : "sales";

  return <AnalyticsDashboardClient data={data} initialTab={initialTab} />;
}
