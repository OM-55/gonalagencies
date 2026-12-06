import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  FolderTree,
  Layers,
  Package,
  Palette,
  ShoppingBag,
  Tag,
} from "lucide-react";
import { getAdminCatalogMetrics } from "@/lib/catalog/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function AdminOverviewPage() {
  const metrics = await getAdminCatalogMetrics();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-bold text-ink-primary">
          Store Control Room
        </h1>
        <p className="text-sm text-ink-secondary">
          Live PostgreSQL catalogue overview. Manage departments, brands, real
          products, and storefront branding below.
        </p>
      </div>

      {/* Live Metrics Strip */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-7">
        {[
          { label: "Total Orders", value: metrics.ordersCount },
          { label: "Published Products", value: metrics.publishedProductsCount },
          { label: "Draft Products", value: metrics.draftProductsCount },
          { label: "Categories", value: metrics.categoriesCount },
          { label: "Subcategories", value: metrics.subcategoriesCount },
          { label: "Brands", value: metrics.brandsCount },
          { label: "Low Stock", value: metrics.lowStockCount, warn: metrics.lowStockCount > 0 },
        ].map((stat) => (
          <Card key={stat.label} className="p-4">
            <p className="text-xs font-medium text-ink-secondary">
              {stat.label}
            </p>
            <p className="price-numeric mt-1 flex items-center gap-1.5 font-display text-2xl font-bold text-ink-primary">
              <span>{stat.value}</span>
              {stat.warn && (
                <AlertTriangle
                  className="h-4 w-4 text-status-warning"
                  aria-hidden="true"
                />
              )}
            </p>
          </Card>
        ))}
      </div>

      {/* Active Admin Modules */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {[
          {
            title: "Orders & Fulfillment",
            description:
              "Review customer orders, delivery snapshots, payment verification, and fulfillment status history.",
            href: "/admin/orders",
            cta: "Manage Orders",
            icon: ShoppingBag,
          },
          {
            title: "Products & Catalogue",
            description:
              "Add, edit, duplicate, upload multi-photos, set technical specs, stock, and publish SKUs.",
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
                <Button asChild variant="outline" className="w-full justify-between">
                  <Link href={mod.href}>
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
