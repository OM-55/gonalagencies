import { Suspense } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  Boxes,
  FolderTree,
  Layers,
  Package,
  Palette,
  ShoppingBag,
  Store,
  Tag,
  Truck,
} from "lucide-react";
import { getAdminCatalogMetrics } from "@/lib/catalog/server";
import { getAdminOperationsDashboardData } from "@/lib/after-sales/server";
import { getAdminOpsDashboardMetrics } from "@/lib/inventory/server";
import { getAdminSupportQueue } from "@/lib/support/server";
import { formatOrderDateTimeIST } from "@/lib/orders/constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatINR } from "@/lib/utils";

async function AdminOperationsAndMetrics() {
  const [catalog, ops, afterSales, support] = await Promise.all([
    getAdminCatalogMetrics(),
    getAdminOpsDashboardMetrics(),
    getAdminOperationsDashboardData(),
    getAdminSupportQueue(),
  ]);

  return (
    <div className="space-y-6">
      {/* Delivery & Stock Operational Indicators */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold uppercase tracking-[0.14em] text-ink-secondary">
            Live Delivery &amp; Inventory Operations
          </h2>
          <Button asChild size="sm" variant="accent">
            <Link href="/admin/inventory">
              <Boxes className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Quick In-Store Sale</span>
            </Link>
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
          {[
            {
              label: "Awaiting Dispatch",
              value: ops.ordersAwaitingDispatch,
              href: "/admin/orders?deliveryFilter=awaiting_dispatch",
              warn: ops.ordersAwaitingDispatch > 0,
            },
            {
              label: "Out for Delivery",
              value: ops.ordersOutForDelivery,
              href: "/admin/orders?deliveryFilter=out_for_delivery",
            },
            {
              label: "Delivered Orders",
              value: ops.ordersDelivered,
              href: "/admin/orders?status=delivered",
            },
            {
              label: "Failed Deliveries",
              value: ops.ordersFailedDelivery,
              href: "/admin/orders?deliveryFilter=failed",
              danger: ops.ordersFailedDelivery > 0,
            },
            {
              label: "Pickup Awaiting",
              value: ops.pickupOrdersAwaitingCollection,
              href: "/admin/orders?deliveryFilter=pickup_awaiting",
              warn: ops.pickupOrdersAwaitingCollection > 0,
            },
            {
              label: "Low Stock",
              value: ops.lowStockCount,
              href: "/admin/inventory?filter=low",
              warn: ops.lowStockCount > 0,
            },
            {
              label: "Out of Stock",
              value: ops.outOfStockCount,
              href: "/admin/inventory?filter=out",
              danger: ops.outOfStockCount > 0,
            },
          ].map((stat) => (
            <Link
              key={stat.label}
              href={stat.href}
              className="group block rounded-token-lg border border-line bg-surface p-3.5 transition-colors hover:border-brand-primary/50"
            >
              <p className="text-[11px] font-semibold text-ink-secondary group-hover:text-brand-primary">
                {stat.label}
              </p>
              <p className="price-numeric mt-1 flex items-center gap-1.5 font-display text-2xl font-bold text-ink-primary">
                <span>{stat.value}</span>
                {stat.danger && (
                  <AlertTriangle
                    className="h-4 w-4 text-status-danger"
                    aria-hidden="true"
                  />
                )}
                {!stat.danger && stat.warn && (
                  <AlertTriangle
                    className="h-4 w-4 text-status-warning"
                    aria-hidden="true"
                  />
                )}
              </p>
            </Link>
          ))}
        </div>
      </div>

      {/* Customer Support & After-Sales Operations Strip (M13.6) */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold uppercase tracking-[0.14em] text-ink-secondary">
            Customer Support, Billing &amp; After-Sales
          </h2>
          <div className="flex gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/billing">Billing &amp; Invoices</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/operations">Open Operations Desk</Link>
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            {
              label: "Open Tickets",
              value: support.openTicketsCount,
              href: "/admin/operations?tab=tickets",
              warn: support.openTicketsCount > 0,
            },
            {
              label: "Pending Returns",
              value: afterSales.kpis.pendingReturns,
              href: "/admin/operations?tab=returns",
              warn: afterSales.kpis.pendingReturns > 0,
            },
            {
              label: "Warranty Claims",
              value: afterSales.kpis.openWarrantyClaims,
              href: "/admin/operations?tab=warranties",
              warn: afterSales.kpis.openWarrantyClaims > 0,
            },
            {
              label: "Installations",
              value: afterSales.kpis.openInstallations,
              href: "/admin/operations?tab=installations",
            },
            {
              label: "Invoice Failures",
              value: afterSales.kpis.failedInvoices,
              href: "/admin/billing",
              danger: afterSales.kpis.failedInvoices > 0,
            },
            {
              label: "Resolved Cases",
              value:
                afterSales.kpis.resolvedRecent + support.resolvedTicketsCount,
              href: "/admin/operations",
            },
          ].map((stat) => (
            <Link
              key={stat.label}
              href={stat.href}
              className="group block rounded-token-lg border border-line bg-surface p-3.5 transition-colors hover:border-brand-primary/50"
            >
              <p className="text-[11px] font-semibold text-ink-secondary group-hover:text-brand-primary">
                {stat.label}
              </p>
              <p className="price-numeric mt-1 flex items-center gap-1.5 font-display text-2xl font-bold text-ink-primary">
                <span>{stat.value}</span>
                {stat.danger && (
                  <AlertTriangle
                    className="h-4 w-4 text-status-danger"
                    aria-hidden="true"
                  />
                )}
                {!stat.danger && stat.warn && (
                  <AlertTriangle
                    className="h-4 w-4 text-status-warning"
                    aria-hidden="true"
                  />
                )}
              </p>
            </Link>
          ))}
        </div>
      </div>

      {/* Catalogue Totals Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Total Orders", value: catalog.ordersCount },
          { label: "Published SKUs", value: catalog.publishedProductsCount },
          { label: "Draft SKUs", value: catalog.draftProductsCount },
          { label: "Categories", value: catalog.categoriesCount },
          { label: "Subcategories", value: catalog.subcategoriesCount },
          { label: "Brands", value: catalog.brandsCount },
        ].map((stat) => (
          <Card key={stat.label} className="p-3.5">
            <p className="text-xs font-medium text-ink-secondary">
              {stat.label}
            </p>
            <p className="price-numeric mt-1 font-display text-xl font-bold text-ink-primary">
              {stat.value}
            </p>
          </Card>
        ))}
      </div>

      {/* Recent In-Store Sales & Recent Inventory Adjustments */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between border-b border-line pb-3">
            <CardTitle className="text-sm font-bold">
              Recent In-Store Sales
            </CardTitle>
            <Link
              href="/admin/inventory?tab=history"
              className="text-xs font-semibold text-brand-primary hover:underline"
            >
              View All →
            </Link>
          </CardHeader>
          <CardContent className="pt-3">
            {ops.recentInStoreSales.length === 0 ? (
              <p className="py-4 text-xs text-ink-secondary">
                No counter sales recorded yet. Use Quick In-Store Sale whenever
                an appliance is sold offline at the Sakoli showroom.
              </p>
            ) : (
              <div className="divide-y divide-line">
                {ops.recentInStoreSales.map((sale) => (
                  <div
                    key={sale.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink-primary">
                        {sale.productTitle}
                      </p>
                      <p className="text-[11px] text-ink-secondary">
                        Qty ×{sale.quantity} ·{" "}
                        {formatOrderDateTimeIST(sale.soldAt)}
                      </p>
                    </div>
                    <span className="price-numeric shrink-0 font-bold text-ink-primary">
                      {formatINR(sale.saleAmount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between border-b border-line pb-3">
            <CardTitle className="text-sm font-bold">
              Recent Inventory Adjustments
            </CardTitle>
            <Link
              href="/admin/inventory?tab=history"
              className="text-xs font-semibold text-brand-primary hover:underline"
            >
              Full Ledger →
            </Link>
          </CardHeader>
          <CardContent className="pt-3">
            {ops.recentAdjustments.length === 0 ? (
              <p className="py-4 text-xs text-ink-secondary">
                No inventory movements logged yet.
              </p>
            ) : (
              <div className="divide-y divide-line">
                {ops.recentAdjustments.map((mov) => (
                  <div
                    key={mov.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink-primary">
                        {mov.productName}
                      </p>
                      <p className="truncate text-[11px] text-ink-secondary">
                        {mov.reason.replaceAll("_", " ")}
                        {mov.stockBefore !== null && mov.stockAfter !== null
                          ? ` (${mov.stockBefore} → ${mov.stockAfter})`
                          : ""}{" "}
                        · {formatOrderDateTimeIST(mov.createdAt)}
                      </p>
                    </div>
                    <Badge
                      variant={mov.delta > 0 ? "success" : "warning"}
                      className="price-numeric shrink-0"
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
    </div>
  );
}

function AdminMetricsSkeleton() {
  return (
    <div
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7"
      aria-busy="true"
      aria-label="Loading live store metrics"
    >
      {Array.from({ length: 7 }).map((_, i) => (
        <Card key={i} className="space-y-2 p-4">
          <div className="h-3 w-20 animate-pulse rounded bg-subtle" />
          <div className="h-7 w-12 animate-pulse rounded bg-subtle" />
        </Card>
      ))}
    </div>
  );
}

export default function AdminOverviewPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-bold text-ink-primary">
          Store Control Room
        </h1>
        <p className="text-sm text-ink-secondary">
          Live delivery, Sakoli showroom pickup, inventory sync, and catalogue
          operations.
        </p>
      </div>

      {/* Live Operations & Metrics — streamed independently */}
      <Suspense fallback={<AdminMetricsSkeleton />}>
        <AdminOperationsAndMetrics />
      </Suspense>

      {/* Active Admin Modules */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {[
          {
            title: "Analytics & BI",
            description:
              "Sales trends, order funnel, product & brand performance, inventory valuation, customer insights, financial ledger, and CSV/Excel/Print exports.",
            href: "/admin/analytics",
            cta: "Open Analytics",
            icon: BarChart3,
          },
          {
            title: "Orders & Fulfillment",
            description:
              "Manage delivery dispatch, Porter overrides, Sakoli pickup collection, payment verification, and cancellations.",
            href: "/admin/orders",
            cta: "Manage Orders",
            icon: ShoppingBag,
          },
          {
            title: "Notifications & Alerts",
            description:
              "WhatsApp & Email customer updates, operational alerts inbox, delivery logs, safe retries, and Sandbox testing.",
            href: "/admin/notifications",
            cta: "Open Notifications",
            icon: Bell,
          },
          {
            title: "Delivery Areas & Pickup",
            description:
              "Configure Sakoli, Bhandara, Nagpur PIN codes, Porter area charges, and Free Showroom Pickup.",
            href: "/admin/delivery",
            cta: "Configure Delivery",
            icon: Truck,
          },
          {
            title: "Inventory & Quick Sale",
            description:
              "Mobile-first Quick In-Store Sale deduction, stock restocks, low-stock alerts, and full movement ledger.",
            href: "/admin/inventory",
            cta: "Open Inventory & Sale",
            icon: Boxes,
          },
          {
            title: "Products & Catalogue",
            description:
              "Add, edit, duplicate, upload multi-photos, set technical specs, product delivery rates, and publish SKUs.",
            href: "/admin/products",
            cta: "Manage Products",
            icon: Package,
          },
          {
            title: "Categories",
            description:
              "Create, reorder, enable/disable top-level appliance categories with safe delete protection.",
            href: "/admin/categories",
            cta: "Manage Categories",
            icon: FolderTree,
          },
          {
            title: "Subcategories",
            description:
              "Define subcategories (Split AC, Front Load, Double Door) for mega-menus and filtering.",
            href: "/admin/subcategories",
            cta: "Manage Subcategories",
            icon: Layers,
          },
          {
            title: "Brands",
            description:
              "Manage electronics brands stocked at Gonal with optional logos and department focus.",
            href: "/admin/brands",
            cta: "Manage Brands",
            icon: Tag,
          },
          {
            title: "Branding & Homepage",
            description:
              "Build curated cross-category collections, upload banners, reorder sections, preview desktop/mobile, and publish live.",
            href: "/admin/homepage",
            cta: "Open Homepage Builder",
            icon: Store,
          },
          {
            title: "Theme Studio",
            description:
              "Switch presets, edit Light & Dark tokens independently, audit WCAG contrast, and publish globally.",
            href: "/admin/theme-studio",
            cta: "Open Theme Studio",
            icon: Palette,
          },
        ].map((mod) => {
          const Icon = mod.icon;
          return (
            <Card key={mod.title} className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-token-md bg-subtle text-brand-accent">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <Badge variant="success">Live</Badge>
                </div>
                <CardTitle className="pt-2">{mod.title}</CardTitle>
                <CardDescription>{mod.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  asChild
                  variant="outline"
                  className="w-full justify-between"
                >
                  <Link href={mod.href} prefetch={true}>
                    <span>{mod.cta}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
