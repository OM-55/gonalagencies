"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  BarChart3,
  Boxes,
  Calendar,
  Download,
  FileSpreadsheet,
  Filter,
  IndianRupee,
  Info,
  Package,
  Printer,
  RotateCcw,
  ShoppingBag,
  Store,
  TrendingUp,
  Truck,
  Users,
} from "lucide-react";
import type {
  AdminAnalyticsDashboardData,
  AnalyticsDatePreset,
  AnalyticsFilterState,
  AnalyticsGranularity,
} from "@/lib/analytics/types";
import {
  computePeriodDelta,
  formatShortDateIST,
} from "@/lib/analytics/date-ranges";
import {
  ALL_ORDER_STATUSES,
  formatOrderDateTimeIST,
  ORDER_STATUS_META,
} from "@/lib/orders/constants";
import {
  HorizontalShareBars,
  ProductTrendChart,
  RevenueTrendChart,
} from "@/components/admin/analytics/charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn, formatINR } from "@/lib/utils";

type AnalyticsTabId = "sales" | "orders" | "products" | "inventory" | "customers";

const DATE_PRESETS: readonly { id: AnalyticsDatePreset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "this_week", label: "This Week" },
  { id: "last_7d", label: "Last 7D" },
  { id: "this_month", label: "This Month" },
  { id: "last_30d", label: "Last 30D" },
  { id: "this_year", label: "This Year" },
  { id: "custom", label: "Custom" },
];

function buildQueryString(
  next: Partial<AnalyticsFilterState> & { tab?: AnalyticsTabId },
  current: AnalyticsFilterState,
  activeTab: AnalyticsTabId
): string {
  const merged: AnalyticsFilterState = {
    preset: next.preset ?? current.preset,
    startDate: next.startDate ?? current.startDate,
    endDate: next.endDate ?? current.endDate,
    granularity: next.granularity ?? current.granularity,
    status: next.status !== undefined ? next.status : current.status,
    fulfillment:
      next.fulfillment !== undefined ? next.fulfillment : current.fulfillment,
    categoryId:
      next.categoryId !== undefined ? next.categoryId : current.categoryId,
    brandId: next.brandId !== undefined ? next.brandId : current.brandId,
    productId:
      next.productId !== undefined ? next.productId : current.productId,
  };
  const params = new URLSearchParams();
  params.set("preset", merged.preset);
  if (merged.preset === "custom") {
    params.set("start", merged.startDate);
    params.set("end", merged.endDate);
  }
  params.set("granularity", merged.granularity);
  if (merged.status) params.set("status", merged.status);
  if (merged.fulfillment) params.set("fulfillment", merged.fulfillment);
  if (merged.categoryId) params.set("categoryId", merged.categoryId);
  if (merged.brandId) params.set("brandId", merged.brandId);
  if (merged.productId) params.set("productId", merged.productId);
  params.set("tab", next.tab ?? activeTab);
  return params.toString();
}

function DeltaPill({
  current,
  previous,
}: {
  current: number;
  previous: number;
}) {
  const delta = computePeriodDelta(current, previous);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold",
        delta.direction === "up"
          ? "bg-status-success-bg text-status-success"
          : delta.direction === "down"
            ? "bg-status-danger-bg text-status-danger"
            : "bg-subtle text-ink-secondary"
      )}
    >
      {delta.direction === "up" && <ArrowUpRight className="h-3 w-3" />}
      {delta.direction === "down" && <ArrowDownRight className="h-3 w-3" />}
      <span>{delta.label}</span>
    </span>
  );
}

export function AnalyticsDashboardClient({
  data,
  initialTab = "sales",
}: {
  data: AdminAnalyticsDashboardData;
  initialTab?: AnalyticsTabId;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<AnalyticsTabId>(initialTab);
  const [isNavigating, startTransition] = React.useTransition();
  const [bestsellerSort, setBestsellerSort] = React.useState<"revenue" | "qty">(
    "revenue"
  );

  // Local custom date inputs
  const [customStart, setCustomStart] = React.useState(data.filters.startDate);
  const [customEnd, setCustomEnd] = React.useState(data.filters.endDate);

  React.useEffect(() => {
    setCustomStart(data.filters.startDate);
    setCustomEnd(data.filters.endDate);
  }, [data.filters.startDate, data.filters.endDate]);

  const applyFilters = (
    patch: Partial<AnalyticsFilterState> & { tab?: AnalyticsTabId }
  ) => {
    const qs = buildQueryString(patch, data.filters, activeTab);
    startTransition(() => {
      router.push(`/admin/analytics?${qs}`, { scroll: false });
    });
  };

  const handleResetFilters = () => {
    startTransition(() => {
      router.push(`/admin/analytics?preset=this_month&tab=${activeTab}`, {
        scroll: false,
      });
    });
  };

  const exportQueryBase = React.useMemo(() => {
    const params = new URLSearchParams();
    params.set("preset", data.filters.preset);
    if (data.filters.preset === "custom") {
      params.set("start", data.filters.startDate);
      params.set("end", data.filters.endDate);
    }
    params.set("granularity", data.filters.granularity);
    if (data.filters.status) params.set("status", data.filters.status);
    if (data.filters.fulfillment)
      params.set("fulfillment", data.filters.fulfillment);
    if (data.filters.categoryId)
      params.set("categoryId", data.filters.categoryId);
    if (data.filters.brandId) params.set("brandId", data.filters.brandId);
    if (data.filters.productId) params.set("productId", data.filters.productId);
    return params.toString();
  }, [data.filters]);

  const c = data.salesOrders.current;
  const p = data.salesOrders.previous;
  const sb = data.salesOrders.statusBreakdown;
  const inv = data.inventory.summary;
  const ch = data.inventory.channelComparison;
  const cu = data.customers.summary;

  const hasActiveDimensionFilter = Boolean(
    data.filters.status ||
      data.filters.fulfillment ||
      data.filters.categoryId ||
      data.filters.brandId
  );

  const bestsellerList =
    bestsellerSort === "revenue"
      ? data.products.topByRevenue
      : data.products.topByQuantity;

  const statusBars = [
    { key: "pending", label: "Pending (Placed)", count: sb.pending },
    { key: "confirmed", label: "Confirmed", count: sb.confirmed },
    { key: "processing", label: "Preparing / Ready", count: sb.processing },
    { key: "dispatched", label: "Dispatched", count: sb.dispatched },
    { key: "out_for_delivery", label: "Out for Delivery", count: sb.outForDelivery },
    { key: "delivered", label: "Delivered / Collected", count: sb.delivered },
    { key: "failed", label: "Failed Deliveries", count: sb.failedDeliveries },
    { key: "cancelled", label: "Cancelled (Excluded from Sales)", count: sb.cancelled },
    { key: "returned", label: "Returned / Refunded", count: sb.returned + sb.refunded },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header + Export Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-ink-primary">
              Analytics &amp; Business Intelligence
            </h1>
            <Badge variant="subtle">IST · Asia/Kolkata</Badge>
          </div>
          <p className="text-xs sm:text-sm text-ink-secondary">
            {formatShortDateIST(data.filters.startDate)} –{" "}
            {formatShortDateIST(data.filters.endDate)} · Compared vs{" "}
            {formatShortDateIST(p.startDate)} – {formatShortDateIST(p.endDate)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button asChild size="sm" variant="outline">
            <a href={`/api/admin/analytics/export?format=csv&${exportQueryBase}`}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </a>
          </Button>
          <Button asChild size="sm" variant="outline">
            <a
              href={`/api/admin/analytics/export?format=xlsx&${exportQueryBase}`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export Excel</span>
            </a>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="primary"
            onClick={() => window.print()}
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print Report</span>
          </Button>
        </div>
      </div>

      {/* Print-Only Report Header */}
      <div className="hidden border-b border-line pb-3 text-xs text-ink-secondary print:block">
        <p className="font-display text-base font-bold text-ink-primary">
          Gonal — Executive Business Intelligence Report
        </p>
        <p>
          Generated: {formatOrderDateTimeIST(data.generatedAtIso)} · Period:{" "}
          {data.filters.startDate} to {data.filters.endDate} (IST)
        </p>
      </div>

      {/* Error Alert if RPC failed */}
      {data.loadError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-token-lg border border-status-danger/40 bg-status-danger-bg px-4 py-3 text-sm text-status-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Analytics query error</p>
            <p className="text-xs">{data.loadError}</p>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <Card className="p-4 print:hidden">
        <div className="space-y-3">
          {/* Row 1: Date Presets + Granularity */}
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-ink-secondary">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Period:</span>
              </span>
              {DATE_PRESETS.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  disabled={isNavigating}
                  onClick={() => {
                    if (pr.id === "custom") {
                      applyFilters({
                        preset: "custom",
                        startDate: customStart,
                        endDate: customEnd,
                      });
                    } else {
                      applyFilters({ preset: pr.id });
                    }
                  }}
                  className={cn(
                    "min-h-[32px] rounded-token-sm border px-2.5 py-1 text-xs font-semibold transition-colors",
                    data.filters.preset === pr.id
                      ? "border-brand-primary bg-brand-primary text-brand-primary-fg"
                      : "border-line bg-canvas text-ink-primary hover:bg-subtle"
                  )}
                >
                  {pr.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-semibold text-ink-secondary">Trend:</span>
              {(["day", "week", "month"] as AnalyticsGranularity[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  disabled={isNavigating}
                  onClick={() => applyFilters({ granularity: g })}
                  className={cn(
                    "rounded-token-sm border px-2.5 py-1 text-xs font-semibold capitalize",
                    data.filters.granularity === g
                      ? "border-brand-accent bg-brand-accent text-brand-accent-fg"
                      : "border-line bg-canvas text-ink-primary hover:bg-subtle"
                  )}
                >
                  {g === "day" ? "Daily" : g === "week" ? "Weekly" : "Monthly"}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Date Range Pickers */}
          {data.filters.preset === "custom" && (
            <div className="flex flex-wrap items-end gap-2.5 rounded-token-md border border-line bg-subtle/40 p-3">
              <div className="space-y-1">
                <label
                  htmlFor="analytics-start-date"
                  className="block text-[11px] font-semibold text-ink-secondary"
                >
                  Start Date (IST)
                </label>
                <Input
                  id="analytics-start-date"
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="h-9 w-40 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="analytics-end-date"
                  className="block text-[11px] font-semibold text-ink-secondary"
                >
                  End Date (IST)
                </label>
                <Input
                  id="analytics-end-date"
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="h-9 w-40 text-xs"
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="accent"
                disabled={isNavigating}
                onClick={() =>
                  applyFilters({
                    preset: "custom",
                    startDate: customStart,
                    endDate: customEnd,
                  })
                }
              >
                Apply Custom Range
              </Button>
            </div>
          )}

          {/* Row 2: Dimension Filters */}
          <div className="grid grid-cols-2 gap-2.5 border-t border-line pt-3 sm:grid-cols-4 lg:grid-cols-5">
            <select
              aria-label="Filter by order status"
              value={data.filters.status}
              onChange={(e) => applyFilters({ status: e.target.value })}
              className="h-9 rounded-token-md border border-line bg-canvas px-2.5 text-xs font-medium text-ink-primary"
            >
              <option value="">All Order Statuses</option>
              {ALL_ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {ORDER_STATUS_META[st]?.label ?? st}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by fulfillment method"
              value={data.filters.fulfillment}
              onChange={(e) =>
                applyFilters({
                  fulfillment: e.target.value as
                    | ""
                    | "delivery"
                    | "store_pickup",
                })
              }
              className="h-9 rounded-token-md border border-line bg-canvas px-2.5 text-xs font-medium text-ink-primary"
            >
              <option value="">All Fulfillment Methods</option>
              <option value="delivery">Home Delivery</option>
              <option value="store_pickup">Showroom Pickup (Sakoli)</option>
            </select>

            <select
              aria-label="Filter by category"
              value={data.filters.categoryId}
              onChange={(e) => applyFilters({ categoryId: e.target.value })}
              className="h-9 rounded-token-md border border-line bg-canvas px-2.5 text-xs font-medium text-ink-primary"
            >
              <option value="">All Categories</option>
              {data.filterOptions.categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by brand"
              value={data.filters.brandId}
              onChange={(e) => applyFilters({ brandId: e.target.value })}
              className="h-9 rounded-token-md border border-line bg-canvas px-2.5 text-xs font-medium text-ink-primary"
            >
              <option value="">All Brands</option>
              {data.filterOptions.brands.map((br) => (
                <option key={br.id} value={br.id}>
                  {br.name}
                </option>
              ))}
            </select>

            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={!hasActiveDimensionFilter && data.filters.preset === "this_month"}
              onClick={handleResetFilters}
              className="col-span-2 h-9 sm:col-span-4 lg:col-span-1"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </Button>
          </div>
        </div>
      </Card>

      {/* Top 6 Executive KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card className="space-y-1.5 p-3.5">
          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-ink-secondary">
            <span>Net Online Revenue</span>
            <IndianRupee className="h-3.5 w-3.5 text-brand-primary" />
          </div>
          <p className="price-numeric font-display text-xl font-bold text-ink-primary">
            {formatINR(c.netOrderValue)}
          </p>
          <DeltaPill current={c.netOrderValue} previous={p.netOrderValue} />
          <p className="text-[11px] text-ink-secondary">
            Delivered: {formatINR(c.deliveredRevenue)}
          </p>
        </Card>

        <Card className="space-y-1.5 p-3.5">
          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-ink-secondary">
            <span>Showroom Sales</span>
            <Store className="h-3.5 w-3.5 text-brand-accent" />
          </div>
          <p className="price-numeric font-display text-xl font-bold text-ink-primary">
            {formatINR(c.showroomSalesRevenue)}
          </p>
          <DeltaPill
            current={c.showroomSalesRevenue}
            previous={p.showroomSalesRevenue}
          />
          <p className="text-[11px] text-ink-secondary">
            Combined: {formatINR(c.combinedStoreRevenue)}
          </p>
        </Card>

        <Card className="space-y-1.5 p-3.5">
          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-ink-secondary">
            <span>Valid Orders</span>
            <ShoppingBag className="h-3.5 w-3.5 text-brand-primary" />
          </div>
          <p className="price-numeric font-display text-xl font-bold text-ink-primary">
            {c.validOrdersCount}
          </p>
          <DeltaPill
            current={c.validOrdersCount}
            previous={p.validOrdersCount}
          />
          <p className="text-[11px] text-ink-secondary">
            {c.totalOrdersCount} total ({c.cancelledOrderCount} cancelled)
          </p>
        </Card>

        <Card className="space-y-1.5 p-3.5">
          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-ink-secondary">
            <span>Avg Order Value</span>
            <TrendingUp className="h-3.5 w-3.5 text-brand-primary" />
          </div>
          <p className="price-numeric font-display text-xl font-bold text-ink-primary">
            {formatINR(c.averageOrderValue)}
          </p>
          <DeltaPill
            current={c.averageOrderValue}
            previous={p.averageOrderValue}
          />
          <p className="text-[11px] text-ink-secondary">
            Excludes cancelled orders
          </p>
        </Card>

        <Card className="space-y-1.5 p-3.5">
          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-ink-secondary">
            <span>COD Outstanding</span>
            <Banknote className="h-3.5 w-3.5 text-status-warning" />
          </div>
          <p className="price-numeric font-display text-xl font-bold text-ink-primary">
            {formatINR(c.codOutstandingAmount)}
          </p>
          <p className="text-[11px] font-medium text-status-success">
            Collected: {formatINR(c.codCollectedAmount)}
          </p>
          <p className="text-[11px] text-ink-secondary">
            {c.codOutstandingCount} unpaid · {c.codCollectedCount} paid
          </p>
        </Card>

        <Card className="space-y-1.5 p-3.5">
          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-ink-secondary">
            <span>Stock Health</span>
            <Boxes className="h-3.5 w-3.5 text-brand-primary" />
          </div>
          <p className="price-numeric font-display text-xl font-bold text-ink-primary">
            {inv.totalUnitsInStock}
            <span className="ml-1 text-xs font-normal text-ink-secondary">
              units
            </span>
          </p>
          <div className="flex flex-wrap gap-1">
            <Badge
              variant={inv.lowStockCount > 0 ? "warning" : "success"}
              className="text-[10px]"
            >
              Low: {inv.lowStockCount}
            </Badge>
            <Badge
              variant={inv.outOfStockCount > 0 ? "danger" : "subtle"}
              className="text-[10px]"
            >
              Out: {inv.outOfStockCount}
            </Badge>
          </div>
        </Card>
      </div>

      {/* 5-Tab Workspace Bar */}
      <div
        role="tablist"
        aria-label="Analytics sections"
        className="flex flex-wrap gap-2 border-b border-line pb-3 print:hidden"
      >
        {(
          [
            { id: "sales", label: "Sales & Trends", icon: BarChart3 },
            { id: "orders", label: "Orders & COD", icon: Truck },
            { id: "products", label: "Products & Brands", icon: Package },
            { id: "inventory", label: "Inventory Health", icon: Boxes },
            { id: "customers", label: "Customers & Financials", icon: Users },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex min-h-[40px] items-center gap-2 rounded-token-md border px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm",
                active
                  ? "border-brand-primary bg-brand-primary text-brand-primary-fg"
                  : "border-line bg-surface text-ink-primary hover:bg-subtle"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: SALES & TRENDS                                               */}
      {/* =================================================================== */}
      <div
        className={cn(
          "space-y-5",
          activeTab !== "sales" && "hidden print:block"
        )}
      >
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-8">
            <CardHeader className="border-b border-line pb-3">
              <CardTitle className="text-base sm:text-lg">
                Revenue Trend (Online + Sakoli Showroom)
              </CardTitle>
              <CardDescription>
                Cancelled, returned, and refunded orders are excluded from
                revenue totals.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <RevenueTrendChart data={data.salesOrders.trends} />
            </CardContent>
          </Card>

          <Card className="lg:col-span-4">
            <CardHeader className="border-b border-line pb-3">
              <CardTitle className="text-base sm:text-lg">
                Sales Revenue Breakdown
              </CardTitle>
              <CardDescription>
                Exact reconciliation of online &amp; counter revenue (not profit).
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-line pt-3 text-xs sm:text-sm">
              {[
                {
                  label: "Gross Product Sales (Online)",
                  value: formatINR(c.grossProductSales),
                },
                {
                  label: "Order Discounts",
                  value: `−${formatINR(c.discounts)}`,
                },
                {
                  label: "Delivery Charges (Porter/Area)",
                  value: `+${formatINR(c.deliveryCharges)}`,
                },
                {
                  label: "Net Order Value (Online Revenue)",
                  value: formatINR(c.netOrderValue),
                  strong: true,
                },
                {
                  label: "Delivered / Realized Revenue",
                  value: formatINR(c.deliveredRevenue),
                },
                {
                  label: "Physical Showroom Sales",
                  value: formatINR(c.showroomSalesRevenue),
                },
                {
                  label: "Combined Store Revenue",
                  value: formatINR(c.combinedStoreRevenue),
                  strong: true,
                },
                {
                  label: "MRP Catalogue Savings (Info)",
                  value: formatINR(c.mrpSavings),
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className={cn(
                    "flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0",
                    row.strong && "font-bold text-ink-primary"
                  )}
                >
                  <span className={row.strong ? "text-ink-primary" : "text-ink-secondary"}>
                    {row.label}
                  </span>
                  <span className="price-numeric shrink-0">{row.value}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* =================================================================== */}
      {/* TAB 2: ORDERS & COD                                                 */}
      {/* =================================================================== */}
      <div
        className={cn(
          "space-y-5",
          activeTab !== "orders" && "hidden print:block"
        )}
      >
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="border-b border-line pb-3">
              <CardTitle className="text-base sm:text-lg">
                Order Status Distribution ({sb.totalOrders} total)
              </CardTitle>
              <CardDescription>
                Breakdown across fulfillment states, cancellations, and failed
                deliveries.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <HorizontalShareBars
                items={statusBars.map((s) => ({
                  key: s.key,
                  label: s.label,
                  primaryValue: `${s.count}`,
                  numericValue: s.count,
                  percent:
                    sb.totalOrders > 0
                      ? Number(((s.count / sb.totalOrders) * 100).toFixed(1))
                      : 0,
                }))}
                emptyLabel="No orders in the selected period."
              />
            </CardContent>
          </Card>

          <div className="space-y-5 lg:col-span-5">
            <Card>
              <CardHeader className="border-b border-line pb-3">
                <CardTitle className="text-base">
                  Fulfillment Mix (Delivery vs Pickup)
                </CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 pt-4">
                <div className="rounded-token-md border border-line bg-canvas p-3.5">
                  <p className="text-xs font-medium text-ink-secondary">
                    Home Delivery
                  </p>
                  <p className="price-numeric mt-1 font-display text-2xl font-bold text-ink-primary">
                    {sb.deliveryOrders}
                  </p>
                  <p className="text-[11px] text-ink-secondary">
                    Failed attempts: {sb.failedDeliveries}
                  </p>
                </div>
                <div className="rounded-token-md border border-line bg-canvas p-3.5">
                  <p className="text-xs font-medium text-ink-secondary">
                    Showroom Pickup (Sakoli)
                  </p>
                  <p className="price-numeric mt-1 font-display text-2xl font-bold text-ink-primary">
                    {sb.pickupOrders}
                  </p>
                  <p className="text-[11px] text-status-success">
                    Free ₹0 showroom pickup
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b border-line pb-3">
                <CardTitle className="text-base">
                  Cash on Delivery (COD) Collection Status
                </CardTitle>
                <CardDescription>
                  Total COD orders in period: {sb.codOrders} (cancelled COD
                  excluded from amounts below)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 pt-4 text-sm">
                <div className="flex items-center justify-between rounded-token-md border border-status-success/30 bg-status-success-bg/60 p-3">
                  <div>
                    <p className="text-xs font-semibold text-status-success">
                      COD Collected (Verified Paid)
                    </p>
                    <p className="text-[11px] text-ink-secondary">
                      {c.codCollectedCount} paid COD order
                      {c.codCollectedCount === 1 ? "" : "s"}
                    </p>
                  </div>
                  <p className="price-numeric font-display text-lg font-bold text-status-success">
                    {formatINR(c.codCollectedAmount)}
                  </p>
                </div>

                <div className="flex items-center justify-between rounded-token-md border border-status-warning/40 bg-status-warning-bg/60 p-3">
                  <div>
                    <p className="text-xs font-semibold text-ink-primary">
                      COD Outstanding (Unpaid / Pending)
                    </p>
                    <p className="text-[11px] text-ink-secondary">
                      {c.codOutstandingCount} open COD order
                      {c.codOutstandingCount === 1 ? "" : "s"}
                    </p>
                  </div>
                  <p className="price-numeric font-display text-lg font-bold text-ink-primary">
                    {formatINR(c.codOutstandingAmount)}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* TAB 3: PRODUCTS, CATEGORIES & BRANDS                                */}
      {/* =================================================================== */}
      <div
        className={cn(
          "space-y-5",
          activeTab !== "products" && "hidden print:block"
        )}
      >
        {/* Product Summary Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card className="p-3.5">
            <p className="text-xs text-ink-secondary">Units Sold (Online)</p>
            <p className="price-numeric mt-1 font-display text-xl font-bold text-ink-primary">
              {data.products.summary.totalUnitsSold}
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-xs text-ink-secondary">Product Revenue</p>
            <p className="price-numeric mt-1 font-display text-xl font-bold text-ink-primary">
              {formatINR(data.products.summary.totalProductRevenue)}
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-xs text-ink-secondary">Average Selling Price</p>
            <p className="price-numeric mt-1 font-display text-xl font-bold text-ink-primary">
              {formatINR(data.products.summary.averageSellingPrice)}
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-xs text-ink-secondary">Distinct SKUs Sold</p>
            <p className="price-numeric mt-1 font-display text-xl font-bold text-ink-primary">
              {data.products.summary.activeSkusSold}
            </p>
          </Card>
        </div>

        {/* Bestsellers Table */}
        <Card>
          <CardHeader className="flex flex-col gap-3 border-b border-line pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base sm:text-lg">
                Bestselling Products
              </CardTitle>
              <CardDescription>
                Ranked over valid (non-cancelled) online orders.
              </CardDescription>
            </div>
            <div className="inline-flex rounded-token-md border border-line bg-canvas p-0.5 text-xs print:hidden">
              <button
                type="button"
                onClick={() => setBestsellerSort("revenue")}
                className={cn(
                  "rounded-token-sm px-2.5 py-1 font-semibold",
                  bestsellerSort === "revenue"
                    ? "bg-brand-primary text-brand-primary-fg"
                    : "text-ink-secondary"
                )}
              >
                By Revenue
              </button>
              <button
                type="button"
                onClick={() => setBestsellerSort("qty")}
                className={cn(
                  "rounded-token-sm px-2.5 py-1 font-semibold",
                  bestsellerSort === "qty"
                    ? "bg-brand-primary text-brand-primary-fg"
                    : "text-ink-secondary"
                )}
              >
                By Quantity
              </button>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {bestsellerList.length === 0 ? (
              <p className="py-6 text-center text-xs text-ink-secondary">
                No valid product sales recorded in this period.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead className="border-b border-line text-[11px] uppercase text-ink-secondary">
                    <tr>
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 pr-3">Category / Brand</th>
                      <th className="py-2 pr-3 text-right">Units</th>
                      <th className="py-2 pr-3 text-right">Revenue</th>
                      <th className="py-2 pr-3 text-right">ASP</th>
                      <th className="py-2 text-right">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {bestsellerList.map((item) => (
                      <tr key={`${item.productId ?? item.sku}`}>
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold text-ink-primary">
                            {item.name}
                          </p>
                          <p className="font-mono text-[11px] text-ink-secondary">
                            {item.sku}
                          </p>
                        </td>
                        <td className="py-2.5 pr-3 text-ink-secondary">
                          {item.categoryName} · {item.brandName}
                        </td>
                        <td className="price-numeric py-2.5 pr-3 text-right font-semibold text-ink-primary">
                          {item.unitsSold}
                        </td>
                        <td className="price-numeric py-2.5 pr-3 text-right font-bold text-ink-primary">
                          {formatINR(item.revenue)}
                        </td>
                        <td className="price-numeric py-2.5 pr-3 text-right text-ink-secondary">
                          {formatINR(item.asp)}
                        </td>
                        <td className="price-numeric py-2.5 text-right">
                          <Badge
                            variant={
                              item.currentStock <= 0
                                ? "danger"
                                : item.currentStock <= 3
                                  ? "warning"
                                  : "subtle"
                            }
                          >
                            {item.currentStock}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Category & Brand Breakdown */}
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader className="border-b border-line pb-3">
              <CardTitle className="text-base">Category-Wise Sales</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <HorizontalShareBars
                items={data.products.categories.map((cat) => ({
                  key: cat.categoryId ?? cat.categoryName,
                  label: cat.categoryName,
                  primaryValue: formatINR(cat.revenue),
                  secondaryLabel: `${cat.unitsSold} unit${cat.unitsSold === 1 ? "" : "s"} · ${cat.orderCount} order${cat.orderCount === 1 ? "" : "s"}`,
                  numericValue: cat.revenue,
                  percent: cat.sharePercent,
                }))}
                emptyLabel="No category sales in selected period."
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-line pb-3">
              <CardTitle className="text-base">Brand-Wise Sales</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <HorizontalShareBars
                tone="accent"
                items={data.products.brands.map((br) => ({
                  key: br.brandId ?? br.brandName,
                  label: br.brandName,
                  primaryValue: formatINR(br.revenue),
                  secondaryLabel: `${br.unitsSold} unit${br.unitsSold === 1 ? "" : "s"} · ${br.orderCount} order${br.orderCount === 1 ? "" : "s"}`,
                  numericValue: br.revenue,
                  percent: br.sharePercent,
                }))}
                emptyLabel="No brand sales in selected period."
              />
            </CardContent>
          </Card>
        </div>

        {/* Product Performance Over Time */}
        <Card>
          <CardHeader className="flex flex-col gap-3 border-b border-line pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">
                Product Performance Over Time
              </CardTitle>
              <CardDescription>
                Inspect units sold and revenue trend for all filtered products
                or a specific SKU.
              </CardDescription>
            </div>
            <select
              aria-label="Select product for trend chart"
              value={data.filters.productId}
              onChange={(e) => applyFilters({ productId: e.target.value })}
              className="h-9 max-w-xs rounded-token-md border border-line bg-canvas px-2.5 text-xs font-medium text-ink-primary print:hidden"
            >
              <option value="">All Filtered Products</option>
              {data.filterOptions.products.map((pr) => (
                <option key={pr.id} value={pr.id}>
                  {pr.name} ({pr.meta})
                </option>
              ))}
            </select>
          </CardHeader>
          <CardContent className="pt-4">
            <ProductTrendChart data={data.products.productTrend} />
          </CardContent>
        </Card>

        {/* Slow-Moving Products (Strict 30-Day History Guardrail) */}
        <Card>
          <CardHeader className="border-b border-line pb-3">
            <CardTitle className="text-base">
              Slow-Moving Products (30-Day History Guard)
            </CardTitle>
            <CardDescription>
              Only evaluates published in-stock SKUs listed for at least{" "}
              {data.products.slowMoving.minRequiredDays} days when the store has
              ≥ {data.products.slowMoving.minRequiredDays} days of order
              history.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            {!data.products.slowMoving.hasSufficientHistory ? (
              <div className="flex items-start gap-2.5 rounded-token-md border border-line bg-subtle/40 p-3.5 text-xs text-ink-secondary">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" />
                <div>
                  <p className="font-semibold text-ink-primary">
                    Insufficient historical data to classify slow-moving
                    products
                  </p>
                  <p className="mt-0.5">
                    Store order history: {data.products.slowMoving.storeHistoryDays}{" "}
                    day(s) · Eligible SKUs older than 30 days:{" "}
                    {data.products.slowMoving.eligibleSkuCount}. To avoid
                    mislabeling newly added appliances, slow-moving alerts
                    activate automatically after 30 days of live history.
                  </p>
                </div>
              </div>
            ) : data.products.slowMoving.items.length === 0 ? (
              <p className="py-4 text-xs text-status-success font-medium">
                No slow-moving SKUs detected across eligible 30+ day published
                products.
              </p>
            ) : (
              <div className="divide-y divide-line text-xs">
                {data.products.slowMoving.items.map((item) => (
                  <div
                    key={item.productId}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-ink-primary">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-ink-secondary">
                        {item.sku} · {item.categoryName} · Listed{" "}
                        {item.daysListed} days · Sold {item.unitsSold30d} in 30d
                      </p>
                    </div>
                    <div className="text-right">
                      <Badge variant="warning">{item.stockQty} in stock</Badge>
                      <p className="price-numeric mt-0.5 text-[11px] text-ink-secondary">
                        Retail value: {formatINR(item.tiedRetailValue)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* =================================================================== */}
      {/* TAB 4: INVENTORY HEALTH & CHANNEL COMPARISON                        */}
      {/* =================================================================== */}
      <div
        className={cn(
          "space-y-5",
          activeTab !== "inventory" && "hidden print:block"
        )}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card className="p-3.5">
            <p className="text-xs text-ink-secondary">Total Units in Stock</p>
            <p className="price-numeric mt-1 font-display text-xl font-bold text-ink-primary">
              {inv.totalUnitsInStock}
            </p>
            <p className="text-[11px] text-ink-secondary">
              {inv.publishedSkus} published / {inv.totalSkus} active SKUs
            </p>
          </Card>

          <Card className="p-3.5">
            <p className="text-xs text-ink-secondary">
              Retail Catalogue Value
            </p>
            <p className="price-numeric mt-1 font-display text-xl font-bold text-ink-primary">
              {formatINR(inv.retailStockValue)}
            </p>
            <p className="text-[11px] text-ink-secondary">
              Σ(stock × selling price)
            </p>
          </Card>

          <Card className="p-3.5">
            <p className="text-xs text-ink-secondary">
              Cost-Based Valuation
            </p>
            <p className="price-numeric mt-1 font-display text-xl font-bold text-ink-primary">
              {inv.costStockValue !== null
                ? formatINR(inv.costStockValue)
                : "Not Configured"}
            </p>
            <p className="text-[11px] text-ink-secondary">
              Cost price entered on {inv.costCoveredSkus}/{inv.totalSkus} SKUs
            </p>
          </Card>

          <Card className="p-3.5">
            <p className="text-xs text-ink-secondary">Stock Alerts</p>
            <p className="price-numeric mt-1 font-display text-xl font-bold text-ink-primary">
              {inv.lowStockCount + inv.outOfStockCount}
            </p>
            <p className="text-[11px] text-ink-secondary">
              {inv.lowStockCount} low · {inv.outOfStockCount} out of stock
            </p>
          </Card>
        </div>

        {/* Online vs Physical Showroom Sales Comparison */}
        <Card>
          <CardHeader className="border-b border-line pb-3">
            <CardTitle className="text-base">
              Online Store vs Physical Sakoli Showroom Sales
            </CardTitle>
            <CardDescription>
              Computed strictly from valid online orders vs counter in-store
              sales (zero double-counting with stock movements).
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 pt-4 sm:grid-cols-2">
            <div className="rounded-token-md border border-line bg-canvas p-4 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">
                Online Storefront
              </p>
              <p className="price-numeric font-display text-2xl font-bold text-ink-primary">
                {formatINR(ch.onlineRevenue)}
              </p>
              <p className="text-xs text-ink-secondary">
                {ch.onlineUnits} unit{ch.onlineUnits === 1 ? "" : "s"} sold ·{" "}
                {ch.totalRevenue > 0
                  ? `${((ch.onlineRevenue / ch.totalRevenue) * 100).toFixed(1)}% of combined revenue`
                  : "0% share"}
              </p>
            </div>
            <div className="rounded-token-md border border-line bg-canvas p-4 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-accent">
                Physical Showroom (Sakoli)
              </p>
              <p className="price-numeric font-display text-2xl font-bold text-ink-primary">
                {formatINR(ch.showroomRevenue)}
              </p>
              <p className="text-xs text-ink-secondary">
                {ch.showroomUnits} unit{ch.showroomUnits === 1 ? "" : "s"} sold
                ·{" "}
                {ch.totalRevenue > 0
                  ? `${((ch.showroomRevenue / ch.totalRevenue) * 100).toFixed(1)}% of combined revenue`
                  : "0% share"}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Low/Out of Stock Warnings + Stock Movement Breakdown */}
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between border-b border-line pb-3">
              <div>
                <CardTitle className="flex items-center gap-1.5 text-base">
                  <AlertTriangle className="h-4 w-4 text-status-warning" />
                  <span>Inventory Warnings</span>
                </CardTitle>
              </div>
              <Link
                href="/admin/inventory"
                className="text-xs font-semibold text-brand-primary hover:underline print:hidden"
              >
                Manage Stock →
              </Link>
            </CardHeader>
            <CardContent className="pt-4">
              {data.inventory.warnings.length === 0 ? (
                <p className="py-6 text-center text-xs font-medium text-status-success">
                  All active appliances are comfortably above their low-stock
                  thresholds.
                </p>
              ) : (
                <div className="divide-y divide-line text-xs">
                  {data.inventory.warnings.map((w) => (
                    <div
                      key={w.productId}
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink-primary">
                          {w.name}
                        </p>
                        <p className="text-[11px] text-ink-secondary">
                          {w.sku} · Threshold ≤ {w.lowStockThreshold}
                        </p>
                      </div>
                      <Badge variant={w.stockQty <= 0 ? "danger" : "warning"}>
                        {w.stockQty <= 0 ? "Out of Stock" : `${w.stockQty} left`}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-line pb-3">
              <CardTitle className="text-base">
                Stock Adjustments by Reason (Period)
              </CardTitle>
              <CardDescription>
                Operational inventory ledger (never added on top of sales
                totals).
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              {data.inventory.movementsByReason.length === 0 ? (
                <p className="py-6 text-center text-xs text-ink-secondary">
                  No stock movements recorded in this period.
                </p>
              ) : (
                <div className="divide-y divide-line text-xs">
                  {data.inventory.movementsByReason.map((m) => (
                    <div
                      key={m.reason}
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div>
                        <p className="font-semibold capitalize text-ink-primary">
                          {m.reason.replaceAll("_", " ")}
                        </p>
                        <p className="text-[11px] text-ink-secondary">
                          {m.movementCount} event
                          {m.movementCount === 1 ? "" : "s"} (+{m.unitsAdded} / −
                          {m.unitsDeducted})
                        </p>
                      </div>
                      <Badge
                        variant={
                          m.netDelta > 0
                            ? "success"
                            : m.netDelta < 0
                              ? "warning"
                              : "subtle"
                        }
                        className="price-numeric"
                      >
                        {m.netDelta > 0 ? `+${m.netDelta}` : m.netDelta}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Recent Stock Movements Table */}
        <Card>
          <CardHeader className="border-b border-line pb-3">
            <CardTitle className="text-base">
              Recent Stock Movements (Latest 25 in Range)
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {data.inventory.recentMovements.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-secondary">
                No inventory movements in selected range.
              </p>
            ) : (
              <div className="divide-y divide-line text-xs">
                {data.inventory.recentMovements.map((mov) => (
                  <div
                    key={mov.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-ink-primary">
                        {mov.productName}{" "}
                        <span className="font-mono text-[11px] font-normal text-ink-secondary">
                          ({mov.sku})
                        </span>
                      </p>
                      <p className="text-[11px] text-ink-secondary">
                        {mov.reason.replaceAll("_", " ")}
                        {mov.stockBefore !== null && mov.stockAfter !== null
                          ? ` (${mov.stockBefore} → ${mov.stockAfter})`
                          : ""}
                        {mov.note ? ` · ${mov.note}` : ""} ·{" "}
                        {formatOrderDateTimeIST(mov.createdAt)}
                      </p>
                    </div>
                    <Badge
                      variant={mov.delta > 0 ? "success" : "warning"}
                      className="price-numeric"
                    >
                      {mov.delta > 0 ? `+${mov.delta}` : mov.delta}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* =================================================================== */}
      {/* TAB 5: CUSTOMERS & FINANCIAL LEDGER                                 */}
      {/* =================================================================== */}
      <div
        className={cn(
          "space-y-5",
          activeTab !== "customers" && "hidden print:block"
        )}
      >
        {/* Customer Privacy-Preserving KPIs */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Card className="p-3.5">
            <p className="text-xs text-ink-secondary">Unique Buyers</p>
            <p className="price-numeric mt-1 font-display text-xl font-bold text-ink-primary">
              {cu.totalUniqueBuyers}
            </p>
            <p className="text-[11px] text-ink-secondary">
              Anonymized server-side
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-xs text-ink-secondary">New Customers</p>
            <p className="price-numeric mt-1 font-display text-xl font-bold text-ink-primary">
              {cu.newCustomers}
            </p>
            <p className="text-[11px] text-ink-secondary">
              First valid order in range
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-xs text-ink-secondary">Returning Customers</p>
            <p className="price-numeric mt-1 font-display text-xl font-bold text-ink-primary">
              {cu.returningCustomers}
            </p>
            <p className="text-[11px] text-ink-secondary">
              Ordered prior to range
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-xs text-ink-secondary">Repeat Purchase Rate</p>
            <p className="price-numeric mt-1 font-display text-xl font-bold text-ink-primary">
              {cu.repeatPurchaseRate}%
            </p>
            <p className="text-[11px] text-ink-secondary">
              {cu.repeatBuyersCount} repeat buyer
              {cu.repeatBuyersCount === 1 ? "" : "s"}
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-xs text-ink-secondary">Guest vs Registered</p>
            <p className="price-numeric mt-1 font-display text-lg font-bold text-ink-primary">
              {cu.guestOrders} / {cu.registeredOrders}
            </p>
            <p className="text-[11px] text-ink-secondary">
              {formatINR(cu.guestRevenue)} / {formatINR(cu.registeredRevenue)}
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-xs text-ink-secondary">New Account Signups</p>
            <p className="price-numeric mt-1 font-display text-xl font-bold text-ink-primary">
              {cu.newRegisteredSignups}
            </p>
            <p className="text-[11px] text-ink-secondary">
              Customer accounts created
            </p>
          </Card>
        </div>

        {/* Financial Summary Ledger + Strict Revenue ≠ Profit Disclaimer */}
        <Card>
          <CardHeader className="border-b border-line pb-3">
            <CardTitle className="text-base sm:text-lg">
              Financial Breakdown (Revenue, Collections &amp; Cancellations)
            </CardTitle>
            <CardDescription>
              Strict separation of product revenue, discounts, delivery fees,
              COD status, and cancellations/refunds.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            <div className="divide-y divide-line text-xs sm:text-sm">
              {[
                {
                  label: "Online Product Revenue (Subtotal)",
                  value: formatINR(c.grossProductSales),
                  note: "Excludes cancelled, returned & refunded orders",
                },
                {
                  label: "Order-Level Discounts",
                  value: `−${formatINR(c.discounts)}`,
                  note: "Coupon / promotional order discounts",
                },
                {
                  label: "Delivery Charges Billed",
                  value: formatINR(c.deliveryCharges),
                  note: "Porter / area / product delivery charges",
                },
                {
                  label: "Net Online Order Revenue",
                  value: formatINR(c.netOrderValue),
                  note: "Product Revenue − Discounts + Delivery Charges",
                  strong: true,
                },
                {
                  label: "Physical Showroom Counter Revenue",
                  value: formatINR(c.showroomSalesRevenue),
                  note: `${c.showroomSalesCount} counter sale(s), ${c.showroomSalesUnits} unit(s)`,
                },
                {
                  label: "COD Collected (Verified Paid)",
                  value: formatINR(c.codCollectedAmount),
                  note: `${c.codCollectedCount} paid COD order(s)`,
                },
                {
                  label: "COD Outstanding (Unpaid / Pending)",
                  value: formatINR(c.codOutstandingAmount),
                  note: `${c.codOutstandingCount} open COD order(s)`,
                },
                {
                  label: "Cancelled Order Value (Excluded)",
                  value: formatINR(c.cancelledOrderValue),
                  note: `${c.cancelledOrderCount} cancelled order(s)`,
                },
                {
                  label: "Returned / Refunded Order Value (Excluded)",
                  value: formatINR(c.refundedOrderValue),
                  note: `${c.refundedOrderCount} returned/refunded order(s)${c.partialRefundCount > 0 ? ` · ${c.partialRefundCount} partial refund(s)` : ""}`,
                },
                {
                  label: "Estimated Gross Margin (Conditional)",
                  value:
                    c.estimatedGrossProfit !== null
                      ? formatINR(c.estimatedGrossProfit)
                      : "Hidden (Enter product cost prices first)",
                  note:
                    c.estimatedGrossProfit !== null
                      ? `Computed ONLY on ${c.costCoveredUnits}/${c.totalValidUnits} sold units with cost price (${formatINR(c.costCoveredRevenue)} covered revenue)`
                      : "Add optional Cost Price in Products to unlock estimated gross margin",
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p
                      className={cn(
                        row.strong
                          ? "font-bold text-ink-primary"
                          : "font-medium text-ink-primary"
                      )}
                    >
                      {row.label}
                    </p>
                    <p className="text-[11px] text-ink-secondary">{row.note}</p>
                  </div>
                  <span
                    className={cn(
                      "price-numeric shrink-0",
                      row.strong
                        ? "font-display text-base font-bold text-ink-primary"
                        : "font-semibold text-ink-primary"
                    )}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>

            {/* Mandatory Revenue != Profit Disclaimer */}
            <div className="flex items-start gap-2.5 rounded-token-md border border-status-warning/40 bg-status-warning-bg/60 p-3.5 text-xs text-ink-primary">
              <Filter
                className="mt-0.5 h-4 w-4 shrink-0 text-status-warning"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="font-semibold">
                  Accounting Notice: Revenue is NOT Net Profit
                </p>
                <p className="text-ink-secondary">
                  All figures above represent gross/net order revenue and
                  collections. Any estimated gross margin (when cost prices are
                  entered) explicitly excludes GST / income taxes, showroom rent
                  and electricity, staff salaries, Porter delivery subsidies,
                  packaging, warranty handling, and payment gateway charges.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
