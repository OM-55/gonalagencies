"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  ExternalLink,
  FileText,
  FolderTree,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Palette,
  RefreshCw,
  ShoppingBag,
  Store,
  Tag,
  Truck,
  Wrench,
} from "lucide-react";
import { signOutAdminAction } from "@/app/(admin-auth)/admin/login/actions";
import { ColorModeToggle } from "@/components/theme/color-mode-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import type { AdminRole } from "@/lib/auth/admin";
import { DEFAULT_STORE_BRAND_CONFIG } from "@/lib/config/store";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  status?: "ready" | "upcoming";
  roles?: readonly AdminRole[];
}

const ADMIN_NAV_ITEMS: readonly NavItem[] = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard, status: "ready" },
  {
    label: "Analytics & BI",
    href: "/admin/analytics",
    icon: BarChart3,
    status: "ready",
    roles: ["owner", "manager"],
  },
  { label: "Orders", href: "/admin/orders", icon: ShoppingBag, status: "ready" },
  { label: "Billing & Invoices", href: "/admin/billing", icon: FileText, status: "ready" },
  { label: "Operations & Care", href: "/admin/operations", icon: Wrench, status: "ready" },
  { label: "Notifications", href: "/admin/notifications", icon: Bell, status: "ready" },
  { label: "Delivery & Pickup", href: "/admin/delivery", icon: Truck, status: "ready" },
  { label: "Inventory & Sale", href: "/admin/inventory", icon: Boxes, status: "ready" },
  { label: "Products", href: "/admin/products", icon: Package, status: "ready" },
  { label: "Categories", href: "/admin/categories", icon: FolderTree, status: "ready" },
  { label: "Subcategories", href: "/admin/subcategories", icon: Layers, status: "ready" },
  { label: "Brands", href: "/admin/brands", icon: Tag, status: "ready" },
  { label: "Branding & Homepage", href: "/admin/homepage", icon: Store, status: "ready" },
  { label: "Theme Studio", href: "/admin/theme-studio", icon: Palette, status: "ready" },
  {
    label: "System Health",
    href: "/admin/system-health",
    icon: Activity,
    status: "ready",
    roles: ["owner", "manager"],
  },
  { label: "Owner Guide", href: "/admin/guide", icon: BookOpen, status: "ready" },
];

const WARM_PREFETCH_ROUTES = [
  "/admin",
  "/admin/analytics",
  "/admin/orders",
  "/admin/billing",
  "/admin/operations",
  "/admin/notifications",
  "/admin/delivery",
  "/admin/inventory",
  "/admin/products",
  "/admin/categories",
  "/admin/subcategories",
  "/admin/brands",
  "/admin/homepage",
] as const;

const ROUTE_TITLES: Record<string, string> = {
  "/admin": "Admin Overview",
  "/admin/analytics": "Analytics & Business Intelligence",
  "/admin/orders": "Orders & Fulfillment",
  "/admin/billing": "Billing & GST Invoices",
  "/admin/operations": "Operations & After-Sales",
  "/admin/notifications": "Notifications & Alerts",
  "/admin/delivery": "Delivery & Pickup",
  "/admin/inventory": "Inventory & Quick Sale",
  "/admin/products": "Products & Catalogue",
  "/admin/categories": "Categories",
  "/admin/subcategories": "Subcategories",
  "/admin/brands": "Brands",
  "/admin/homepage": "Branding & Homepage",
  "/admin/theme-studio": "Theme Studio",
  "/admin/system-health": "System Health & Backups",
  "/admin/guide": "Owner Operations Guide",
};

function SidebarLinks({
  pathname,
  pendingHref,
  primaryRole,
  unreadAlertCount,
  onSelectHref,
  onPrefetchHref,
}: {
  pathname: string;
  pendingHref: string | null;
  primaryRole: AdminRole;
  unreadAlertCount: number;
  onSelectHref: (href: string) => void;
  onPrefetchHref: (href: string) => void;
}) {
  const effectivePath = pendingHref ?? pathname;
  const visibleItems = ADMIN_NAV_ITEMS.filter(
    (item) => !item.roles || item.roles.includes(primaryRole)
  );

  return (
    <nav aria-label="Admin navigation" className="space-y-1">
      {visibleItems.map((item) => {
        const Icon = item.icon;
        const isPlanned = item.status === "upcoming";
        const isActive =
          !isPlanned &&
          (item.href === "/admin"
            ? effectivePath === "/admin"
            : effectivePath.startsWith(item.href));

        if (isPlanned) {
          return (
            <div
              key={item.label}
              aria-disabled="true"
              className="flex min-h-[42px] items-center justify-between gap-2 rounded-token-md px-3 py-2 text-sm text-ink-secondary/70"
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              <Badge variant="subtle" className="px-1.5 text-[10px]">
                Soon
              </Badge>
            </div>
          );
        }

        return (
          <Link
            key={item.label}
            href={item.href}
            prefetch={true}
            onMouseEnter={() => onPrefetchHref(item.href)}
            onFocus={() => onPrefetchHref(item.href)}
            onClick={() => onSelectHref(item.href)}
            className={cn(
              "flex min-h-[44px] items-center gap-2.5 rounded-token-md px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-brand-primary text-brand-primary-fg"
                : "text-ink-primary hover:bg-subtle"
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="flex-1 truncate">{item.label}</span>
            {item.href === "/admin/notifications" && unreadAlertCount > 0 && (
              <span
                className={cn(
                  "inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-brand-accent text-brand-accent-fg"
                )}
              >
                {unreadAlertCount > 99 ? "99+" : unreadAlertCount}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminShell({
  children,
  adminEmail,
  adminName,
  primaryRole,
  unreadAlertCount = 0,
}: {
  children: React.ReactNode;
  adminEmail: string;
  adminName: string | null;
  primaryRole: AdminRole;
  unreadAlertCount?: number;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [pendingHref, setPendingHref] = React.useState<string | null>(null);
  const [isRefreshing, startRefreshTransition] = React.useTransition();
  const prefetchedRef = React.useRef<Set<string>>(new Set());

  // Clear optimistic pending highlight once pathname settles
  React.useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  // Background-warm core admin tabs once after initial hydration so switching
  // between Overview, Orders, Products, Categories, Subcategories & Brands is near-instant.
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      for (const route of WARM_PREFETCH_ROUTES) {
        if (route !== pathname && !prefetchedRef.current.has(route)) {
          prefetchedRef.current.add(route);
          router.prefetch(route);
        }
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [pathname, router]);

  const handlePrefetchHref = React.useCallback(
    (href: string) => {
      if (!prefetchedRef.current.has(href)) {
        prefetchedRef.current.add(href);
        router.prefetch(href);
      }
    },
    [router]
  );

  const handleSelectHref = React.useCallback(
    (href: string) => {
      if (href !== pathname) {
        setPendingHref(href);
      }
      setMobileOpen(false);
    },
    [pathname]
  );

  const handleManualRefresh = React.useCallback(() => {
    startRefreshTransition(() => {
      router.refresh();
    });
  }, [router]);

  const pageTitle =
    ROUTE_TITLES[pathname] ??
    (pathname.startsWith("/admin/orders")
      ? "Orders & Fulfillment"
      : pathname.startsWith("/admin/products")
        ? "Products & Catalogue"
        : "Admin Control Room");

  return (
    <div className="admin-theme flex min-h-dvh bg-canvas text-ink-primary">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-surface print:hidden lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-line px-5">
          <Link href="/admin" prefetch={true} className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-token-sm bg-brand-primary font-display text-sm font-bold text-brand-primary-fg">
              {DEFAULT_STORE_BRAND_CONFIG.storeName.charAt(0)}
            </span>
            <div>
              <p className="font-display text-sm font-bold leading-none text-ink-primary">
                {DEFAULT_STORE_BRAND_CONFIG.storeName} Admin
              </p>
              <p className="mt-0.5 text-[11px] text-ink-secondary">
                Control Room
              </p>
            </div>
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5">
          <SidebarLinks
            pathname={pathname}
            pendingHref={pendingHref}
            primaryRole={primaryRole}
            unreadAlertCount={unreadAlertCount}
            onSelectHref={handleSelectHref}
            onPrefetchHref={handlePrefetchHref}
          />
        </div>

        <div className="space-y-3 border-t border-line p-3.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs font-semibold text-ink-primary">
                {adminName || adminEmail}
              </p>
              <Badge variant="primary" className="text-[10px] uppercase">
                {primaryRole}
              </Badge>
            </div>
            <p className="truncate text-[11px] text-ink-secondary">
              {adminEmail}
            </p>
          </div>

          <form action={signOutAdminAction}>
            <Button
              type="submit"
              size="sm"
              variant="outline"
              className="w-full justify-start"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign Out</span>
            </Button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-line bg-surface px-3.5 print:hidden sm:gap-3 lg:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  aria-label="Open admin menu"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-token-md border border-line bg-surface text-ink-primary hover:bg-subtle lg:hidden"
                >
                  <Menu className="h-5 w-5" aria-hidden="true" />
                </button>
              </SheetTrigger>
              <SheetContent
                side="left"
                title={`${DEFAULT_STORE_BRAND_CONFIG.storeName} Admin`}
              >
                <div className="flex h-full flex-col justify-between gap-6">
                  <SidebarLinks
                    pathname={pathname}
                    pendingHref={pendingHref}
                    primaryRole={primaryRole}
                    unreadAlertCount={unreadAlertCount}
                    onSelectHref={handleSelectHref}
                    onPrefetchHref={handlePrefetchHref}
                  />
                  <div className="space-y-2.5 border-t border-line pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-ink-primary">
                        {adminEmail}
                      </span>
                      <Badge variant="primary" className="text-[10px] uppercase">
                        {primaryRole}
                      </Badge>
                    </div>
                    <form action={signOutAdminAction}>
                      <Button
                        type="submit"
                        size="sm"
                        variant="outline"
                        className="w-full justify-start"
                      >
                        <LogOut className="h-4 w-4" aria-hidden="true" />
                        <span>Sign Out</span>
                      </Button>
                    </form>
                  </div>
                </div>
              </SheetContent>
            </Sheet>

            <span className="truncate font-display text-sm font-semibold text-ink-primary sm:text-base">
              {pageTitle}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              aria-label="Refresh admin data"
              title="Refresh live data"
              className="px-2 sm:px-2.5"
            >
              <RefreshCw
                className={cn("h-4 w-4", isRefreshing && "animate-spin")}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <div className="sm:hidden">
              <ColorModeToggle compact />
            </div>
            <div className="hidden sm:block">
              <ColorModeToggle />
            </div>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="px-2.5 sm:px-3"
            >
              <Link href="/" aria-label="View Storefront">
                <span className="hidden sm:inline">View Storefront</span>
                <span className="sm:hidden">Store</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </header>

        <main id="main-content" className="flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
