import type { Metadata } from "next";
import Link from "next/link";
import {
  getPublicBrands,
  getPublicCategories,
  queryPublishedCatalogue,
} from "@/lib/catalog/server";
import { parseCatalogueSearchParams } from "@/lib/catalog/params";
import { CatalogueBrowser } from "@/components/storefront/catalogue-browser";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "All Appliances",
  description:
    "Browse refrigerators, washing machines, air conditioners, TVs, fans, and coolers with real showroom pricing, filters, and side-by-side comparison.",
};

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawParams = await searchParams;
  const activeFilters = parseCatalogueSearchParams(rawParams);

  const [categories, brands, catalogue] = await Promise.all([
    getPublicCategories(),
    getPublicBrands(),
    queryPublishedCatalogue(activeFilters),
  ]);

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 px-3.5 py-5 sm:space-y-8 sm:px-4 sm:py-10 lg:px-6">
      <div className="space-y-2.5 border-b border-line pb-4 sm:space-y-3 sm:pb-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-primary sm:text-xs">
          Storefront Catalogue
        </p>
        <h1 className="font-display text-2xl font-bold text-ink-primary sm:text-4xl">
          All Home Appliances
        </h1>
        <p className="max-w-2xl text-xs text-ink-secondary sm:text-sm">
          Filter by appliance department, brand, price range, or availability,
          and compare up to 3 models side by side.
        </p>

        {/* Quick Department Pills — compact wrap on all viewports, zero horizontal page bleed */}
        <div className="flex flex-wrap gap-1.5 pt-1 sm:gap-2 sm:pt-2">
          <Link
            href="/products"
            className={cn(
              "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors sm:px-4",
              !activeFilters.category
                ? "bg-brand-primary text-brand-primary-fg"
                : "border border-line bg-surface text-ink-primary hover:border-brand-primary hover:text-brand-primary"
            )}
          >
            All Categories
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/categories/${cat.slug}`}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors sm:px-4",
                activeFilters.category === cat.slug
                  ? "bg-brand-primary text-brand-primary-fg"
                  : "border border-line bg-surface text-ink-primary hover:border-brand-primary hover:text-brand-primary"
              )}
            >
              {cat.name}
            </Link>
          ))}
        </div>
      </div>

      <CatalogueBrowser
        basePath="/products"
        categories={categories}
        brands={brands}
        products={catalogue.products}
        activeFilters={activeFilters}
        priceBounds={catalogue.priceBounds}
        emptyTitle="Live Catalogue Is Being Stocked"
        emptyDescription="Real products published in the Gonal Admin panel appear here automatically with verified pricing, specifications, and stock status."
      />
    </div>
  );
}
