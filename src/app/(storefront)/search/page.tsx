import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import {
  getPublicCategories,
  searchPublishedProducts,
} from "@/lib/catalog/server";
import { ProductGridClient } from "@/components/storefront/product-grid-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const metadata: Metadata = {
  title: "Search Appliances",
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const query = q.trim();

  const [products, categories] = await Promise.all([
    searchPublishedProducts(query),
    getPublicCategories(),
  ]);

  const matchingCategories = query
    ? categories.filter(
        (c) =>
          c.name.toLowerCase().includes(query.toLowerCase()) ||
          (c.tagline?.toLowerCase().includes(query.toLowerCase()) ?? false)
      )
    : categories;

  return (
    <div className="mx-auto max-w-[1360px] space-y-8 px-4 py-8 sm:py-10 lg:px-6">
      <div className="space-y-4 border-b border-line pb-6">
        <h1 className="font-display text-3xl font-bold text-ink-primary">
          {query ? `Search results for "${query}"` : "Search Catalogue"}
        </h1>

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
              className="pl-10"
            />
          </div>
          <Button type="submit" variant="primary">
            Search
          </Button>
        </form>

        {matchingCategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
              Matching Departments:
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

      <ProductGridClient
        products={products}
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
