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
  alternates: { canonical: "/search" },
  robots: { index: false, follow: true },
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
    <div className="mx-auto max-w-[1360px] space-y-6 px-3.5 py-5 sm:space-y-8 sm:px-4 sm:py-9 lg:px-6">
      <div className="space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-7">
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-primary">
            <span className="inline-block h-[2px] w-5 rounded-full bg-brand-accent" />
            <span>Catalogue Search</span>
          </p>
          <h1 className="font-display text-2xl font-extrabold tracking-[-0.025em] text-ink-primary sm:text-3xl">
            {query ? `Search results for "${query}"` : "Search Appliances"}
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
              className="h-11 rounded-xl pl-10"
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
          <Button type="submit" variant="primary" className="h-11 px-5">
            Search
          </Button>
        </form>

        {matchingCategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-line pt-3.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-secondary">
              {query ? "Matching Departments:" : "Departments:"}
            </span>
            {matchingCategories.map((cat) => (
              <Link
                key={cat.id}
                href={`/categories/${cat.slug}`}
                className="rounded-full border border-line bg-canvas px-3.5 py-1 text-xs font-semibold text-ink-primary transition-colors hover:border-brand-primary hover:text-brand-primary"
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
