import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import {
  getPublicBrands,
  getPublicCategories,
  queryPublishedCatalogue,
} from "@/lib/catalog/server";
import { parseCatalogueSearchParams } from "@/lib/catalog/params";
import { CatalogueBrowser } from "@/components/storefront/catalogue-browser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const metadata: Metadata = {
  title: "Search Appliances",
  description:
    "Search across Gonal appliances by product name, brand, model number, SKU, or category with price and availability filters.",
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawParams = await searchParams;
  const activeFilters = parseCatalogueSearchParams(rawParams);
  const query = activeFilters.q ?? "";

  const [catalogue, categories, brands] = await Promise.all([
    queryPublishedCatalogue(activeFilters),
    getPublicCategories(),
    getPublicBrands(),
  ]);

  const matchingCategories = query
    ? categories.filter(
        (c) =>
          c.name.toLowerCase().includes(query.toLowerCase()) ||
          (c.tagline?.toLowerCase().includes(query.toLowerCase()) ?? false) ||
          c.subcategories.some((s) =>
            s.name.toLowerCase().includes(query.toLowerCase())
          )
      )
    : categories;

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 px-3.5 py-5 sm:space-y-8 sm:px-4 sm:py-10 lg:px-6">
      <div className="space-y-3 border-b border-line pb-4 sm:space-y-4 sm:pb-6">
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-primary sm:text-xs">
            Catalogue Search
          </p>
          <h1 className="font-display text-2xl font-bold text-ink-primary sm:text-3xl">
            {query ? `Search results for "${query}"` : "Search Catalogue"}
          </h1>
        </div>

        <form action="/search" method="get" className="flex max-w-xl gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-secondary"
              aria-hidden="true"
            />
            <Input
              name="q"
              type="search"
              defaultValue={query}
              placeholder="Search by appliance name, brand, SKU, or model number..."
              aria-label="Search appliances"
              className="pl-10"
            />
          </div>
          {activeFilters.category && (
            <input
              type="hidden"
              name="category"
              value={activeFilters.category}
            />
          )}
          {activeFilters.brand && (
            <input type="hidden" name="brand" value={activeFilters.brand} />
          )}
          {activeFilters.sort !== "newest" && (
            <input type="hidden" name="sort" value={activeFilters.sort} />
          )}
          <Button type="submit" variant="primary">
            Search
          </Button>
        </form>

        {matchingCategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
              {query ? "Matching Departments:" : "Browse Departments:"}
            </span>
            {matchingCategories.map((cat) => (
              <Link
                key={cat.id}
                href={`/categories/${cat.slug}`}
                className="rounded-full border border-line bg-surface px-3.5 py-1 text-xs font-semibold text-ink-primary hover:border-brand-primary hover:text-brand-primary"
              >
                {cat.name}
              </Link>
            ))}
          </div>
        )}
      </div>

      <CatalogueBrowser
        basePath="/search"
        categories={categories}
        brands={brands}
        products={catalogue.products}
        activeFilters={activeFilters}
        priceBounds={catalogue.priceBounds}
        emptyTitle={
          query
            ? `No published products matched "${query}"`
            : "Search across Gonal appliances"
        }
        emptyDescription="Try searching by category (Refrigerator, AC, Washing Machine, TV, Fan, Cooler) or browse departments above."
      />
    </div>
  );
}
