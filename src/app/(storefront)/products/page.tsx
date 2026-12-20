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

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const rawParams = await searchParams;
  const parsed = parseCatalogueSearchParams(rawParams);
  const hasFilters = Boolean(
    parsed.category ||
      parsed.sub ||
      parsed.brand ||
      parsed.minPrice !== undefined ||
      parsed.maxPrice !== undefined ||
      parsed.inStockOnly ||
      (parsed.sort && parsed.sort !== "newest") ||
      parsed.q
  );

  return {
    title: "All Home Appliances — Sakoli, Bhandara & Nagpur",
    description:
      "Browse refrigerators, washing machines, air conditioners, Smart TVs, ceiling fans, table fans, and coolers from Gonal Showroom, Sakoli (near Bhandara, Maharashtra).",
    alternates: {
      canonical: "/products",
    },
    robots: hasFilters ? { index: false, follow: true } : undefined,
  };
}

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
    <div className="mx-auto max-w-[1360px] space-y-6 px-3.5 py-5 sm:space-y-8 sm:px-4 sm:py-9 lg:px-6">
      <div className="overflow-hidden rounded-2xl border border-line bg-surface p-5 sm:p-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-primary">
              <span className="inline-block h-[2px] w-5 rounded-full bg-brand-accent" />
              <span>Storefront Catalogue</span>
            </p>
            <h1 className="font-display text-2xl font-extrabold tracking-[-0.025em] text-ink-primary sm:text-4xl">
              All Home Appliances
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-ink-secondary sm:text-sm">
              Filter by appliance department, brand, price range, or availability,
              and compare up to 3 models side by side.
            </p>
          </div>
          <div className="price-numeric inline-flex items-center gap-2 self-start rounded-full border border-line bg-canvas px-3.5 py-1.5 text-xs font-bold text-ink-primary lg:self-end">
            <span>{catalogue.products.length}</span>
            <span className="font-medium text-ink-secondary">
              {catalogue.products.length === 1 ? "model shown" : "models shown"}
            </span>
          </div>
        </div>

        {/* Quick Department Pills — compact wrap on all viewports, zero horizontal page bleed */}
        <div className="mt-5 flex flex-wrap gap-1.5 border-t border-dashed border-line pt-4 sm:gap-2">
          <Link
            href="/products"
            className={cn(
              "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors sm:px-4",
              !activeFilters.category
                ? "bg-brand-primary text-brand-primary-fg"
                : "border border-line bg-canvas text-ink-primary hover:border-brand-primary hover:text-brand-primary"
            )}
          >
            All Categories
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/categories/${cat.slug}`}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors sm:px-4",
                activeFilters.category === cat.slug
                  ? "bg-brand-primary text-brand-primary-fg"
                  : "border border-line bg-canvas text-ink-primary hover:border-brand-primary hover:text-brand-primary"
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
