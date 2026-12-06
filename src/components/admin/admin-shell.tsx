"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ExternalLink,
  FolderTree,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Palette,
  ShoppingBag,
  Store,
  Tag,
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
}

const ADMIN_NAV_ITEMS: readonly NavItem[] = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard, status: "ready" },
  { label: "Orders", href: "/admin/orders", icon: ShoppingBag, status: "ready" },
  { label: "Products", href: "/admin/products", icon: Package, status: "ready" },
  { label: "Categories", href: "/admin/categories", icon: FolderTree, status: "ready" },
  { label: "Subcategories", href: "/admin/subcategories", icon: Layers, status: "ready" },
  { label: "Brands", href: "/admin/brands", icon: Tag, status: "ready" },
  { label: "Theme Studio", href: "/admin/theme-studio", icon: Palette, status: "ready" },
  { label: "Branding & Homepage", href: "/admin", icon: Store, status: "upcoming" },
];

const ROUTE_TITLES: Record<string, string> = {
  "/admin": "Admin Overview",
  "/admin/orders": "Orders & Fulfillment",
  "/admin/products": "Products & Catalogue",
  "/admin/categories": "Categories",
  "/admin/subcategories": "Subcategories",
  "/admin/brands": "Brands",
  "/admin/theme-studio": "Theme Studio",
};

function SidebarLinks({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Admin navigation" className="space-y-1">
      {ADMIN_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isPlanned = item.status === "upcoming";
        const isActive =
          !isPlanned &&
          (item.href === "/admin"
            ? pathname === "/admin"
            : pathname.startsWith(item.href));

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
                M5–M6
              </Badge>
            </div>
          );
        }

        return (
          <Link
            key={item.label}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex min-h-[44px] items-center gap-2.5 rounded-token-md px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-brand-primary text-brand-primary-fg"
                : "text-ink-primary hover:bg-subtle"
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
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
}: {
  children: React.ReactNode;
  adminEmail: string;
  adminName: string | null;
  primaryRole: AdminRole;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const pageTitle =
    ROUTE_TITLES[pathname] ??
    (pathname.startsWith("/admin/orders")
      ? "Orders & Fulfillment"
      : pathname.startsWith("/admin/products")
        ? "Products & Catalogue"
        : "Admin Control Room");

  return (
    <div className="admin-theme flex min-h-dvh bg-canvas text-ink-primary">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-line px-5">
          <Link href="/admin" className="flex items-center gap-2.5">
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
          <SidebarLinks pathname={pathname} />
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
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-surface px-4 lg:px-6">
          <div className="flex items-center gap-2.5">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  aria-label="Open admin menu"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-token-md border border-line bg-surface text-ink-primary hover:bg-subtle lg:hidden"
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
                    onNavigate={() => setMobileOpen(false)}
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

            <span className="font-display text-base font-semibold text-ink-primary">
              {pageTitle}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <ColorModeToggle />
            <Button asChild size="sm" variant="outline">
              <Link href="/">
                <span>View Storefront</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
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
