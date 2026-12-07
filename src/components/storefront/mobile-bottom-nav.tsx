"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  LayoutGrid,
  Search,
  ShoppingCart,
  User,
} from "lucide-react";
import { useStorefrontState } from "./storefront-state-provider";
import { cn } from "@/lib/utils";

export function MobileBottomNav() {
  const pathname = usePathname();
  const { customer, cartCount } = useStorefrontState();

  const navItems = [
    { label: "Home", href: "/", icon: Home },
    { label: "Catalog", href: "/products", icon: LayoutGrid },
    { label: "Search", href: "/search", icon: Search },
    { label: "Cart", href: "/cart", icon: ShoppingCart, isCart: true },
    {
      label: customer ? "Account" : "Sign In",
      href: customer ? "/account" : "/login",
      icon: User,
      matchPrefix: customer ? "/account" : "/login",
    },
  ] as const;

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(15,23,42,0.06)] md:hidden"
    >
      <ul className="grid h-16 grid-cols-5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : item.href === "/products"
                ? pathname.startsWith("/products") ||
                  pathname.startsWith("/categories")
                : pathname.startsWith(item.href);

          return (
            <li key={item.label} className="min-w-0">
              <Link
                href={item.href}
                prefetch={item.href === "/products" || item.href === "/cart"}
                className={cn(
                  "relative flex h-full flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold transition-colors active:scale-95",
                  isActive
                    ? "text-brand-primary"
                    : "text-ink-secondary hover:text-ink-primary"
                )}
              >
                <span
                  className={cn(
                    "relative inline-flex h-7 w-11 items-center justify-center rounded-full transition-colors",
                    isActive && "bg-brand-primary/12"
                  )}
                >
                  <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
                  {"isCart" in item && item.isCart && cartCount > 0 && (
                    <span className="price-numeric absolute -top-0.5 right-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-accent px-1 text-[10px] font-bold text-brand-accent-fg">
                      {cartCount}
                    </span>
                  )}
                </span>
                <span className="truncate leading-none">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
