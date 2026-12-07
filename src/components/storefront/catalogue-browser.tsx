"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpDown,
  Filter,
  LayoutGrid,
  List,
  PackageOpen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type {
  BrandShowcaseItem,
  CategoryNavItem,
  ProductCardData,
} from "@/lib/config/store";
import type {
  CatalogueSortOption,
  ParsedCatalogueFilters,
} from "@/lib/catalog/params";
import { ProductCard } from "./product-card";
import { useStorefrontState } from "./storefront-state-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { cn, formatINR } from "@/lib/utils";

const SORT_OPTIONS: { value: CatalogueSortOption; label: string }[] = [
  { value: "newest", label: "Newest First" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "discount_desc", label: "Highest Discount" },
];

export interface CatalogueBrowserProps {
  basePath: string;
  lockedCategorySlug?: string;
  categories: readonly CategoryNavItem[];
  brands: readonly BrandShowcaseItem[];
  products: readonly ProductCardData[];
  activeFilters: ParsedCatalogueFilters;
  priceBounds: { min: number; max: number };
  emptyTitle?: string;
  emptyDescription?: string;
}

export function CatalogueBrowser({
  basePath,
  lockedCategorySlug,
  categories,
  brands,
  products,
  activeFilters,
  priceBounds,
  emptyTitle = "No published appliances yet",
  emptyDescription = "Our showroom team is updating live inventory. Browse other categories or contact the showroom for current model availability.",
}: CatalogueBrowserProps) {
  const router = useRouter();
  const [layout, setLayout] = React.useState<"grid" | "list">("grid");
  const [mobileFiltersOpen, setMobileFiltersOpen] = React.useState(false);

  const [minPriceInput, setMinPriceInput] = React.useState(
    activeFilters.minPrice !== undefined ? String(activeFilters.minPrice) : ""
  );
  const [maxPriceInput, setMaxPriceInput] = React.useState(
    activeFilters.maxPrice !== undefined ? String(activeFilters.maxPrice) : ""
  );

  React.useEffect(() => {
    setMinPriceInput(
      activeFilters.minPrice !== undefined ? String(activeFilters.minPrice) : ""
    );
    setMaxPriceInput(
      activeFilters.maxPrice !== undefined ? String(activeFilters.maxPrice) : ""
    );
  }, [activeFilters.minPrice, activeFilters.maxPrice]);

  const {
    addToCart,
    toggleWishlist,
    openQuickView,
    isWishlisted,
    isComparing,
    toggleCompare,
  } = useStorefrontState();

  const activeCategorySlug = lockedCategorySlug ?? activeFilters.category;
  const activeCategory = React.useMemo(
    () => categories.find((c) => c.slug === activeCategorySlug),
    [categories, activeCategorySlug]
  );

  const availableSubcategories = React.useMemo(
    () => (activeCategory?.subcategories ?? []).filter((s) => s.isActive),
    [activeCategory]
  );

  const navigateWithFilters = React.useCallback(
    (patch: Partial<ParsedCatalogueFilters>) => {
      const next: ParsedCatalogueFilters = {
        ...activeFilters,
        ...patch,
      };

      const params = new URLSearchParams();
      if (next.q && next.q.trim()) params.set("q", next.q.trim());
      if (!lockedCategorySlug && next.category) {
        params.set("category", next.category);
      }
      if (next.sub) params.set("sub", next.sub);
      if (next.brand) params.set("brand", next.brand);
      if (next.minPrice !== undefined && next.minPrice >= 0) {
        params.set("minPrice", String(next.minPrice));
      }
      if (next.maxPrice !== undefined && next.maxPrice > 0) {
        params.set("maxPrice", String(next.maxPrice));
      }
      if (next.inStockOnly) params.set("inStock", "1");
      if (next.sort && next.sort !== "newest") params.set("sort", next.sort);

      const qs = params.toString();
      router.push(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
    },
    [activeFilters, basePath, lockedCategorySlug, router]
  );

  const handleApplyPrice = (e: React.FormEvent) => {
    e.preventDefault();
    const minVal =
      minPriceInput.trim() !== "" && Number.isFinite(Number(minPriceInput))
        ? Math.max(0, Math.round(Number(minPriceInput)))
        : undefined;
    const maxVal =
      maxPriceInput.trim() !== "" && Number.isFinite(Number(maxPriceInput))
        ? Math.max(0, Math.round(Number(maxPriceInput)))
        : undefined;

    navigateWithFilters({
      minPrice: minVal,
      maxPrice: maxVal && maxVal > 0 ? maxVal : undefined,
    });
    setMobileFiltersOpen(false);
  };

  const handleClearAll = () => {
    setMinPriceInput("");
    setMaxPriceInput("");
    const params = new URLSearchParams();
    if (basePath === "/search" && activeFilters.q) {
      params.set("q", activeFilters.q);
    }
    const qs = params.toString();
    router.push(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
    setMobileFiltersOpen(false);
  };

  // Compute active filter chips for clarity
  const filterChips: { key: string; label: string; onRemove: () => void }[] = [];

  if (!lockedCategorySlug && activeFilters.category) {
    const catName =
      categories.find((c) => c.slug === activeFilters.category)?.name ??
      activeFilters.category;
    filterChips.push({
      key: "category",
      label: `Category: ${catName}`,
      onRemove: () =>
        navigateWithFilters({ category: undefined, sub: undefined }),
    });
  }

  if (activeFilters.sub) {
    const subName =
      availableSubcategories.find((s) => s.slug === activeFilters.sub)?.name ??
      activeFilters.sub;
    filterChips.push({
      key: "sub",
      label: `Type: ${subName}`,
      onRemove: () => navigateWithFilters({ sub: undefined }),
    });
  }

  if (activeFilters.brand) {
    const brandName =
      brands.find((b) => b.slug === activeFilters.brand)?.name ??
      activeFilters.brand;
    filterChips.push({
      key: "brand",
      label: `Brand: ${brandName}`,
      onRemove: () => navigateWithFilters({ brand: undefined }),
    });
  }

  if (activeFilters.minPrice !== undefined) {
    filterChips.push({
      key: "minPrice",
      label: `Min ${formatINR(activeFilters.minPrice)}`,
      onRemove: () => navigateWithFilters({ minPrice: undefined }),
    });
  }

  if (activeFilters.maxPrice !== undefined) {
    filterChips.push({
      key: "maxPrice",
      label: `Max ${formatINR(activeFilters.maxPrice)}`,
      onRemove: () => navigateWithFilters({ maxPrice: undefined }),
    });
  }

  if (activeFilters.inStockOnly) {
    filterChips.push({
      key: "inStock",
      label: "In Stock Only",
      onRemove: () => navigateWithFilters({ inStockOnly: undefined }),
    });
  }

  const activeFilterCount = filterChips.length;

  const renderFilterControls = (onApplied?: () => void) => (
    <div className="space-y-6">
      {/* Category Filter (hidden when already inside /categories/[slug]) */}
      {!lockedCategorySlug && categories.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
            Appliance Category
          </h3>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                navigateWithFilters({ category: undefined, sub: undefined });
                onApplied?.();
              }}
              className={cn(
                "flex min-h-[38px] w-full items-center justify-between rounded-token-sm px-2.5 text-left text-sm transition-colors",
                !activeFilters.category
                  ? "bg-brand-primary/10 font-semibold text-brand-primary"
                  : "text-ink-primary hover:bg-subtle"
              )}
            >
              <span>All Categories</span>
            </button>
            {categories.map((cat) => {
              const selected = activeFilters.category === cat.slug;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    navigateWithFilters({
                      category: selected ? undefined : cat.slug,
                      sub: undefined,
                    });
                    onApplied?.();
                  }}
                  className={cn(
                    "flex min-h-[38px] w-full items-center justify-between rounded-token-sm px-2.5 text-left text-sm transition-colors",
                    selected
                      ? "bg-brand-primary/10 font-semibold text-brand-primary"
                      : "text-ink-primary hover:bg-subtle"
                  )}
                >
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Subcategory Filter (when a category is active & has subcategories) */}
      {availableSubcategories.length > 0 && (
        <div className="space-y-2.5 border-t border-line pt-5 first:border-t-0 first:pt-0">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
            {activeCategory?.name ?? "Subcategory"} Type
          </h3>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                navigateWithFilters({ sub: undefined });
                onApplied?.();
              }}
              className={cn(
                "flex min-h-[38px] w-full items-center rounded-token-sm px-2.5 text-left text-sm transition-colors",
                !activeFilters.sub
                  ? "bg-brand-primary/10 font-semibold text-brand-primary"
                  : "text-ink-primary hover:bg-subtle"
              )}
            >
              All Types
            </button>
            {availableSubcategories.map((sub) => {
              const selected = activeFilters.sub === sub.slug;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    navigateWithFilters({
                      sub: selected ? undefined : sub.slug,
                    });
                    onApplied?.();
                  }}
                  className={cn(
                    "flex min-h-[38px] w-full items-center rounded-token-sm px-2.5 text-left text-sm transition-colors",
                    selected
                      ? "bg-brand-primary/10 font-semibold text-brand-primary"
                      : "text-ink-primary hover:bg-subtle"
                  )}
                >
                  {sub.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Brand Filter */}
      {brands.length > 0 && (
        <div className="space-y-2.5 border-t border-line pt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
            Brand
          </h3>
          <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
            <button
              type="button"
              onClick={() => {
                navigateWithFilters({ brand: undefined });
                onApplied?.();
              }}
              className={cn(
                "flex min-h-[38px] w-full items-center rounded-token-sm px-2.5 text-left text-sm transition-colors",
                !activeFilters.brand
                  ? "bg-brand-primary/10 font-semibold text-brand-primary"
                  : "text-ink-primary hover:bg-subtle"
              )}
            >
              All Brands
            </button>
            {brands.map((brand) => {
              const selected = activeFilters.brand === brand.slug;
              return (
                <button
                  key={brand.id}
                  type="button"
                  onClick={() => {
                    navigateWithFilters({
                      brand: selected ? undefined : brand.slug,
                    });
                    onApplied?.();
                  }}
                  className={cn(
                    "flex min-h-[38px] w-full items-center rounded-token-sm px-2.5 text-left text-sm transition-colors",
                    selected
                      ? "bg-brand-primary/10 font-semibold text-brand-primary"
                      : "text-ink-primary hover:bg-subtle"
                  )}
                >
                  {brand.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Price Range Filter (INR) */}
      <form
        onSubmit={handleApplyPrice}
        className="space-y-3 border-t border-line pt-5"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
            Price Range (₹)
          </h3>
          {priceBounds.max > 0 && (
            <span className="price-numeric text-[11px] text-ink-secondary">
              {formatINR(priceBounds.min)} – {formatINR(priceBounds.max)}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label
              htmlFor="filter-min-price"
              className="text-[11px] font-medium text-ink-secondary"
            >
              Min (₹)
            </label>
            <Input
              id="filter-min-price"
              type="number"
              min={0}
              step={500}
              inputMode="numeric"
              placeholder={priceBounds.min > 0 ? String(priceBounds.min) : "0"}
              value={minPriceInput}
              onChange={(e) => setMinPriceInput(e.target.value)}
              className="min-h-[40px] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label
              htmlFor="filter-max-price"
              className="text-[11px] font-medium text-ink-secondary"
            >
              Max (₹)
            </label>
            <Input
              id="filter-max-price"
              type="number"
              min={0}
              step={500}
              inputMode="numeric"
              placeholder={
                priceBounds.max > 0 ? String(priceBounds.max) : "Any"
              }
              value={maxPriceInput}
              onChange={(e) => setMaxPriceInput(e.target.value)}
              className="min-h-[40px] text-sm"
            />
          </div>
        </div>
        <Button type="submit" size="sm" variant="outline" className="w-full">
          Apply Price Filter
        </Button>
      </form>

      {/* Availability Filter */}
      <div className="space-y-2.5 border-t border-line pt-5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
          Availability
        </h3>
        <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-token-sm px-1 text-sm font-medium text-ink-primary">
          <input
            type="checkbox"
            checked={Boolean(activeFilters.inStockOnly)}
            onChange={(e) => {
              navigateWithFilters({
                inStockOnly: e.target.checked ? true : undefined,
              });
              onApplied?.();
            }}
            className="h-4 w-4 rounded border-line accent-brand-primary"
          />
          <span>In Stock Only</span>
        </label>
      </div>

      {activeFilterCount > 0 && (
        <div className="border-t border-line pt-4">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClearAll}
            className="w-full justify-center text-ink-secondary hover:text-ink-primary"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Reset All Filters</span>
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Desktop Sticky Filter Rail */}
      <aside
        aria-label="Catalogue filters"
        className="hidden rounded-token-lg border border-line bg-surface p-5 lg:sticky lg:top-28 lg:col-span-3 lg:block"
      >
        <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
          <span className="inline-flex items-center gap-2 font-display text-sm font-bold text-ink-primary">
            <SlidersHorizontal
              className="h-4 w-4 text-brand-primary"
              aria-hidden="true"
            />
            <span>Filter Appliances</span>
          </span>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="text-xs font-semibold text-brand-primary hover:underline"
            >
              Clear ({activeFilterCount})
            </button>
          )}
        </div>
        {renderFilterControls()}
      </aside>

      {/* Main Results Column */}
      <div className="min-w-0 space-y-4 lg:col-span-9">
        {/* Top Toolbar: Mobile Filter Trigger + Count + Sort + View Toggle */}
        <div className="flex flex-col gap-2.5 rounded-token-md border border-line bg-surface p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-3.5 sm:py-2.5">
          <div className="flex items-center justify-between gap-2.5 sm:justify-start">
            <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-[38px] lg:hidden"
                >
                  <Filter className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
                  </span>
                </Button>
              </SheetTrigger>
              <SheetContent side="bottom" title="Filter Appliances">
                {renderFilterControls(() => setMobileFiltersOpen(false))}
              </SheetContent>
            </Sheet>

            <p className="text-xs text-ink-secondary sm:text-sm">
              Showing{" "}
              <strong className="price-numeric text-ink-primary">
                {products.length}
              </strong>{" "}
              appliance{products.length === 1 ? "" : "s"}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 sm:justify-end">
            {/* Sort Select */}
            <label className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-xs font-semibold text-ink-secondary sm:flex-initial">
              <ArrowUpDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Sort:</span>
              <select
                aria-label="Sort appliances"
                value={activeFilters.sort}
                onChange={(e) =>
                  navigateWithFilters({
                    sort: e.target.value as CatalogueSortOption,
                  })
                }
                className="min-h-[38px] w-full min-w-0 rounded-token-sm border border-line bg-canvas px-2.5 py-1.5 text-xs font-semibold text-ink-primary focus:border-brand-primary focus:outline-none sm:w-auto"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {/* Grid / List Toggle */}
            <div className="inline-flex shrink-0 rounded-token-md border border-line bg-canvas p-0.5">
              <button
                type="button"
                onClick={() => setLayout("grid")}
                aria-label="Grid view"
                aria-pressed={layout === "grid"}
                className={cn(
                  "inline-flex min-h-[34px] items-center gap-1.5 rounded-token-sm px-2.5 text-xs font-semibold transition-colors",
                  layout === "grid"
                    ? "bg-surface text-ink-primary shadow-xs"
                    : "text-ink-secondary hover:text-ink-primary"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setLayout("list")}
                aria-label="List view"
                aria-pressed={layout === "list"}
                className={cn(
                  "inline-flex min-h-[34px] items-center gap-1.5 rounded-token-sm px-2.5 text-xs font-semibold transition-colors",
                  layout === "list"
                    ? "bg-surface text-ink-primary shadow-xs"
                    : "text-ink-secondary hover:text-ink-primary"
                )}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">List</span>
              </button>
            </div>
          </div>
        </div>

        {/* Active Filter Chips */}
        {filterChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {filterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onRemove}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-brand-primary/30 bg-brand-primary/10 px-3 py-1 text-xs font-semibold text-brand-primary hover:bg-brand-primary/15"
              >
                <span>{chip.label}</span>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ))}
            <button
              type="button"
              onClick={handleClearAll}
              className="px-2 py-1 text-xs font-semibold text-ink-secondary hover:text-ink-primary hover:underline"
            >
              Clear All
            </button>
          </div>
        )}

        {/* Product Results or Empty State */}
        {products.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 rounded-token-lg border border-line bg-surface px-6 py-14 text-center">
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-subtle text-brand-primary">
              <PackageOpen className="h-7 w-7" aria-hidden="true" />
            </span>
            <div className="max-w-md space-y-1.5">
              <h2 className="font-display text-lg font-bold text-ink-primary">
                {activeFilterCount > 0
                  ? "No appliances match your selected filters"
                  : emptyTitle}
              </h2>
              <p className="text-sm leading-relaxed text-ink-secondary">
                {activeFilterCount > 0
                  ? "Try clearing one or more filters or broadening your price range to see available showroom models."
                  : emptyDescription}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              {activeFilterCount > 0 ? (
                <Button type="button" variant="accent" onClick={handleClearAll}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Clear All Filters</span>
                </Button>
              ) : (
                <Button asChild variant="accent">
                  <Link href="/products">Explore All Appliances</Link>
                </Button>
              )}
              <Button asChild variant="outline">
                <Link href="/support">Contact Showroom</Link>
              </Button>
            </div>
          </div>
        ) : layout === "list" ? (
          <div className="space-y-3">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                layout="list"
                wishlisted={isWishlisted(product.id)}
                onToggleWishlist={toggleWishlist}
                comparing={isComparing(product.id)}
                onToggleCompare={toggleCompare}
                onQuickView={openQuickView}
                onAddToCart={addToCart}
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                layout="grid"
                wishlisted={isWishlisted(product.id)}
                onToggleWishlist={toggleWishlist}
                comparing={isComparing(product.id)}
                onToggleCompare={toggleCompare}
                onQuickView={openQuickView}
                onAddToCart={addToCart}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
