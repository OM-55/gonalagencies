"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  Clock,
  Globe,
  Heart,
  LayoutGrid,
  MapPin,
  Menu,
  Phone,
  Search,
  ShoppingCart,
  Store,
  X,
} from "lucide-react";
import type { CategoryNavItem, StoreBrandConfig } from "@/lib/config/store";
import { BrandMark } from "./brand-mark";
import { CategoryIcon } from "./category-icon";
import { useStorefrontState } from "./storefront-state-provider";
import { ColorModeToggle } from "@/components/theme/color-mode-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const MAX_INLINE_DESKTOP_CATEGORIES = 7;

export function StorefrontHeader({
  brand,
  categories,
}: {
  brand: StoreBrandConfig;
  categories: readonly CategoryNavItem[];
}) {
  const router = useRouter();
  const { cartCount, wishlistIds, setCartDrawerOpen } = useStorefrontState();
  const activeCategories = React.useMemo(
    () => categories.filter((c) => c.isActive),
    [categories]
  );
  const inlineCategories = activeCategories.slice(
    0,
    MAX_INLINE_DESKTOP_CATEGORIES
  );
  const hasOverflow = activeCategories.length > MAX_INLINE_DESKTOP_CATEGORIES;

  const [openMegaId, setOpenMegaId] = React.useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [searchFocused, setSearchFocused] = React.useState(false);

  const searchMatches = React.useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return [];
    return activeCategories.filter(
      (cat) =>
        cat.name.toLowerCase().includes(trimmed) ||
        (cat.tagline?.toLowerCase().includes(trimmed) ?? false) ||
        cat.subcategories.some((s) => s.name.toLowerCase().includes(trimmed))
    );
  }, [activeCategories, query]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    setSearchFocused(false);
    if (trimmed) {
      router.push(`/search?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/search");
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur-md">
      {/* Tier 1: Desktop Utility Strip */}
      <div className="hidden border-b border-line bg-subtle text-xs text-ink-secondary md:block">
        <div className="mx-auto flex h-9 max-w-[1360px] items-center justify-between px-6">
          <div className="flex items-center gap-5">
            {brand.contactPhone ? (
              <a
                href={`tel:${brand.contactPhone}`}
                className="inline-flex items-center gap-1.5 font-medium text-ink-primary hover:text-brand-primary"
              >
                <Phone className="h-3.5 w-3.5 text-brand-primary" aria-hidden="true" />
                <span>Showroom Help: {brand.contactPhone}</span>
              </a>
            ) : (
              <Link
                href="/support"
                className="inline-flex items-center gap-1.5 font-medium text-ink-primary hover:text-brand-primary"
              >
                <Store className="h-3.5 w-3.5 text-brand-primary" aria-hidden="true" />
                <span>Local Showroom &amp; Customer Assistance</span>
              </Link>
            )}
            {brand.storeHours && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{brand.storeHours}</span>
              </span>
            )}
            {brand.storeAddress && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="max-w-[260px] truncate">{brand.storeAddress}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-ink-secondary">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>English</span>
            </span>
            <ColorModeToggle />
          </div>
        </div>
      </div>

      {/* Tier 2: Main Bar */}
      <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-3 px-4 py-2.5 md:px-6 md:py-3">
        <div className="flex items-center gap-2">
          <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Open categories menu"
                className="inline-flex h-11 w-11 items-center justify-center rounded-token-md border border-line bg-surface text-ink-primary hover:bg-subtle lg:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
            </SheetTrigger>
            <SheetContent side="left" title={`${brand.storeName} Categories`}>
              <div className="flex flex-col gap-5">
                <div className="flex items-center justify-between rounded-token-md bg-subtle p-3">
                  <span className="text-sm font-medium text-ink-primary">
                    Display Theme
                  </span>
                  <ColorModeToggle />
                </div>

                <nav aria-label="Store categories" className="space-y-1.5">
                  <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                    Appliance Categories
                  </p>
                  <Link
                    href="/products"
                    onClick={() => setDrawerOpen(false)}
                    className="flex min-h-[44px] items-center justify-between rounded-token-md bg-subtle/60 px-3 py-2 text-sm font-semibold text-brand-primary"
                  >
                    <span>Browse All Appliances</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  {activeCategories.map((cat) => (
                    <div key={cat.id} className="space-y-1">
                      <Link
                        href={`/categories/${cat.slug}`}
                        onClick={() => setDrawerOpen(false)}
                        className="flex min-h-[48px] items-center justify-between rounded-token-md px-2.5 py-2 text-sm font-semibold text-ink-primary hover:bg-subtle"
                      >
                        <span className="flex items-center gap-3">
                          {cat.imageUrl ? (
                            <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-token-sm bg-product-stage">
                              <Image
                                src={cat.imageUrl}
                                alt=""
                                fill
                                sizes="36px"
                                className="object-cover"
                              />
                            </span>
                          ) : (
                            <CategoryIcon
                              iconKey={cat.iconKey}
                              className="h-5 w-5 text-brand-primary"
                            />
                          )}
                          <span>{cat.name}</span>
                        </span>
                        <ChevronRight
                          className="h-4 w-4 text-ink-secondary"
                          aria-hidden="true"
                        />
                      </Link>
                      {cat.subcategories.length > 0 && (
                        <div className="ml-12 space-y-0.5 border-l border-line pl-3">
                          {cat.subcategories
                            .filter((sub) => sub.isActive)
                            .map((sub) => (
                              <Link
                                key={sub.id}
                                href={`/categories/${cat.slug}?sub=${encodeURIComponent(sub.slug)}`}
                                onClick={() => setDrawerOpen(false)}
                                className="block py-1.5 text-sm text-ink-secondary hover:text-brand-primary"
                              >
                                {sub.name}
                              </Link>
                            ))}
                        </div>
                      )}
                    </div>
                  ))}
                </nav>

                <div className="space-y-2 border-t border-line pt-4">
                  <Button asChild variant="outline" className="w-full justify-start">
                    <Link href="/wishlist" onClick={() => setDrawerOpen(false)}>
                      <Heart className="h-4 w-4" aria-hidden="true" />
                      <span>Saved Wishlist ({wishlistIds.length})</span>
                    </Link>
                  </Button>
                  <Button asChild variant="outline" className="w-full justify-start">
                    <Link href="/support" onClick={() => setDrawerOpen(false)}>
                      <Store className="h-4 w-4" aria-hidden="true" />
                      <span>Showroom Information &amp; Support</span>
                    </Link>
                  </Button>
                </div>
              </div>
            </SheetContent>
          </Sheet>

          <BrandMark brand={brand} />
        </div>

        {/* Desktop Prominent Search */}
        <div className="relative hidden max-w-xl flex-1 md:block">
          <form
            role="search"
            aria-label="Search store catalog"
            onSubmit={handleSearchSubmit}
          >
            <div className="relative flex w-full items-center">
              <Search
                className="pointer-events-none absolute left-3.5 h-5 w-5 text-ink-secondary"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                placeholder="Search refrigerators, ACs, washing machines, fans, coolers..."
                aria-label="Search appliances"
                className="pr-24 pl-11"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                  className="absolute right-20 inline-flex h-7 w-7 items-center justify-center rounded-full text-ink-secondary hover:bg-subtle hover:text-ink-primary"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <Button
                type="submit"
                size="sm"
                variant="primary"
                className="absolute right-1.5 min-h-[34px] px-3.5"
              >
                Search
              </Button>
            </div>
          </form>

          {searchFocused && query.trim().length > 0 && (
            <div className="absolute top-full right-0 left-0 z-50 mt-1.5 overflow-hidden rounded-token-md border border-line bg-surface shadow-xl">
              <ul className="divide-y divide-line">
                <li>
                  <button
                    type="button"
                    onMouseDown={() => {
                      router.push(`/search?q=${encodeURIComponent(query.trim())}`);
                      setSearchFocused(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 bg-subtle/50 px-4 py-2.5 text-left text-sm font-semibold text-brand-primary hover:bg-subtle"
                  >
                    <span>Search catalogue for &ldquo;{query.trim()}&rdquo;</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </li>
                {searchMatches.map((cat) => (
                  <li key={cat.id}>
                    <Link
                      href={`/categories/${cat.slug}`}
                      onClick={() => {
                        setQuery("");
                        setSearchFocused(false);
                      }}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-subtle"
                    >
                      <div className="flex items-center gap-3">
                        {cat.imageUrl && (
                          <span className="relative h-9 w-9 overflow-hidden rounded-token-sm bg-product-stage">
                            <Image
                              src={cat.imageUrl}
                              alt=""
                              fill
                              sizes="36px"
                              className="object-cover"
                            />
                          </span>
                        )}
                        <div>
                          <p className="font-semibold text-ink-primary">
                            {cat.name}
                          </p>
                          {cat.tagline && (
                            <p className="text-xs text-ink-secondary">
                              {cat.tagline}
                            </p>
                          )}
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-ink-secondary" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Action Cluster */}
        <div className="flex items-center gap-2">
          <div className="md:hidden">
            <ColorModeToggle compact />
          </div>

          <Link
            href="/wishlist"
            aria-label={`Saved items (${wishlistIds.length})`}
            className="relative hidden min-h-[44px] items-center gap-1.5 rounded-token-md px-3 text-sm font-semibold text-ink-primary transition-colors hover:bg-subtle sm:inline-flex"
          >
            <Heart className="h-5 w-5" aria-hidden="true" />
            <span className="hidden lg:inline">Saved</span>
            {wishlistIds.length > 0 && (
              <span className="price-numeric inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-primary px-1.5 text-xs font-bold text-brand-primary-fg">
                {wishlistIds.length}
              </span>
            )}
          </Link>

          <Button
            type="button"
            variant="outline"
            onClick={() => setCartDrawerOpen(true)}
            className="relative"
            aria-label={`Open cart with ${cartCount} items`}
          >
            <ShoppingCart className="h-5 w-5" aria-hidden="true" />
            <span className="hidden sm:inline">Cart</span>
            <span className="price-numeric inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-accent px-1.5 text-xs font-bold text-brand-accent-fg">
              {cartCount}
            </span>
          </Button>
        </div>
      </div>

      {/* Mobile Persistent Search Bar */}
      <div className="border-t border-line px-4 py-2 md:hidden">
        <form
          role="search"
          aria-label="Search store catalog"
          className="relative flex w-full items-center"
          onSubmit={handleSearchSubmit}
        >
          <Search
            className="pointer-events-none absolute left-3.5 h-4 w-4 text-ink-secondary"
            aria-hidden="true"
          />
          <Input
            id="mobile-search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search refrigerators, ACs, TVs, fans..."
            aria-label="Search appliances"
            className="min-h-[42px] pr-20 pl-10 text-sm"
          />
          <Button
            type="submit"
            size="sm"
            variant="primary"
            className="absolute right-1.5 min-h-[32px] px-3 text-xs"
          >
            Go
          </Button>
        </form>
      </div>

      {/* Tier 3: Desktop Dynamic Category Navigation Bar */}
      <nav
        aria-label="Primary categories"
        className="hidden border-t border-line bg-surface lg:block"
        onMouseLeave={() => setOpenMegaId(null)}
      >
        <div className="mx-auto flex max-w-[1360px] items-center gap-1 px-6">
          <Link
            href="/products"
            className="inline-flex min-h-[44px] items-center gap-2 border-r border-line pr-4 text-sm font-semibold text-brand-primary hover:opacity-80"
          >
            <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            <span>All Appliances</span>
          </Link>

          <div className="flex flex-1 items-center gap-1 overflow-x-auto pl-2">
            {inlineCategories.map((cat) => {
              const hasSubs = cat.subcategories.some((s) => s.isActive);
              const isOpen = openMegaId === cat.id;

              return (
                <div
                  key={cat.id}
                  className="relative"
                  onMouseEnter={() => setOpenMegaId(hasSubs ? cat.id : null)}
                >
                  <Link
                    href={`/categories/${cat.slug}`}
                    className={cn(
                      "inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-token-sm px-3 text-sm font-medium text-ink-primary transition-colors hover:bg-subtle hover:text-brand-primary",
                      isOpen && "bg-subtle text-brand-primary"
                    )}
                  >
                    <span>{cat.name}</span>
                    {hasSubs && (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </Link>

                  {hasSubs && isOpen && (
                    <div className="absolute top-full left-0 z-50 w-72 rounded-b-token-md border border-line bg-surface p-3 shadow-xl">
                      <div className="mb-2 flex items-center gap-3 border-b border-line pb-2.5">
                        {cat.imageUrl && (
                          <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-token-sm bg-product-stage">
                            <Image
                              src={cat.imageUrl}
                              alt=""
                              fill
                              sizes="48px"
                              className="object-cover"
                            />
                          </span>
                        )}
                        <div>
                          <p className="font-display text-sm font-bold text-ink-primary">
                            {cat.name}
                          </p>
                          {cat.tagline && (
                            <p className="text-xs text-ink-secondary">
                              {cat.tagline}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="space-y-0.5">
                        {cat.subcategories
                          .filter((s) => s.isActive)
                          .map((sub) => (
                            <Link
                              key={sub.id}
                              href={`/categories/${cat.slug}?sub=${encodeURIComponent(sub.slug)}`}
                              onClick={() => setOpenMegaId(null)}
                              className="block rounded-token-sm px-2.5 py-2 text-sm text-ink-primary hover:bg-subtle hover:text-brand-primary"
                            >
                              {sub.name}
                            </Link>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {hasOverflow && (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-1 whitespace-nowrap rounded-token-sm px-3 text-sm font-semibold text-brand-primary hover:bg-subtle"
              >
                <span>+{activeCategories.length - inlineCategories.length} More</span>
              </button>
            )}
          </div>
        </div>
      </nav>
    </header>
  );
}
