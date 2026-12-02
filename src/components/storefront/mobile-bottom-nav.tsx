"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, Search, ShoppingCart, Store } from "lucide-react";
import { useStorefrontState } from "./storefront-state-provider";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { label: "Home", href: "/#top", icon: Home },
  { label: "Categories", href: "/#categories", icon: LayoutGrid },
  { label: "Search", href: "/#mobile-search-input", icon: Search },
  { label: "Cart", href: "/#bestsellers", icon: ShoppingCart, isCart: true },
  { label: "Showroom", href: "/#showroom-info", icon: Store },
] as const;

/**
 * Fixed 5-item mobile bottom navigation bar.
 * Customer-focused tabs with explicit icon + text label and live cart counter.
 */
export function MobileBottomNav() {
  const pathname = usePathname();
  const { cartCount } = useStorefrontState();

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <ul className="grid h-16 grid-cols-5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = item.label === "Home" && pathname === "/";

          return (
            <li key={item.label}>
              <Link
                href={item.href}
                className={cn(
                  "relative flex h-full flex-col items-center justify-center gap-1 px-1 text-[12px] font-medium transition-colors",
                  isActive
                    ? "text-brand-primary"
                    : "text-ink-secondary hover:text-ink-primary"
                )}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {"isCart" in item && item.isCart && cartCount > 0 && (
                    <span className="price-numeric absolute -top-1.5 -right-2.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-accent px-1 text-[10px] font-bold text-brand-accent-fg">
                      {cartCount}
                    </span>
                  )}
                </span>
                <span className="leading-none">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
