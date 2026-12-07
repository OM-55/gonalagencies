import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import {
  getPublicBrands,
  getPublicCategories,
  queryPublishedCatalogue,
} from "@/lib/catalog/server";
import { parseCatalogueSearchParams } from "@/lib/catalog/params";
import { CatalogueBrowser } from "@/components/storefront/catalogue-browser";
import { cn } from "@/lib/utils";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const categories = await getPublicCategories();
  const category = categories.find((c) => c.slug === slug);
  return {
    title: category ? category.name : "Category",
    description: category?.tagline ?? undefined,
  };
}

export default async function CategoryDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, rawParams] = await Promise.all([params, searchParams]);
  const parsed = parseCatalogueSearchParams(rawParams);
  const activeFilters = { ...parsed, category: slug };

  const [categories, brands, catalogue] = await Promise.all([
    getPublicCategories(),
    getPublicBrands(),
    queryPublishedCatalogue(activeFilters),
  ]);

  const category = categories.find((c) => c.slug === slug);
  if (!category) {
    notFound();
  }

  const activeSubcategories = category.subcategories.filter((s) => s.isActive);

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 px-3.5 py-5 sm:space-y-8 sm:px-4 sm:py-10 lg:px-6">
      <div className="space-y-2.5 border-b border-line pb-4 sm:space-y-3 sm:pb-6">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs text-ink-secondary"
        >
          <Link href="/" className="hover:text-brand-primary">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <Link href="/products" className="hover:text-brand-primary">
            Appliances
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="font-semibold text-ink-primary">{category.name}</span>
        </nav>

        <h1 className="font-display text-3xl font-bold text-ink-primary sm:text-4xl">
          {category.name}
        </h1>
        {category.tagline && (
          <p className="max-w-2xl text-sm text-ink-secondary sm:text-base">
            {category.tagline}
          </p>
        )}

        {/* Clickable Subcategory Filter Pills */}
        {activeSubcategories.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-2">
            <Link
              href={`/categories/${category.slug}`}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                !activeFilters.sub
                  ? "bg-brand-primary text-brand-primary-fg"
                  : "border border-line bg-surface text-ink-primary hover:border-brand-primary hover:text-brand-primary"
              )}
            >
              All {category.name}
            </Link>
            {activeSubcategories.map((sub) => (
              <Link
                key={sub.id}
                href={`/categories/${category.slug}?sub=${encodeURIComponent(sub.slug)}`}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  activeFilters.sub === sub.slug
                    ? "bg-brand-primary text-brand-primary-fg"
                    : "border border-line bg-surface text-ink-primary hover:border-brand-primary hover:text-brand-primary"
                )}
              >
                {sub.name}
              </Link>
            ))}
          </div>
        )}
      </div>

      <CatalogueBrowser
        basePath={`/categories/${category.slug}`}
        lockedCategorySlug={category.slug}
        categories={categories}
        brands={brands}
        products={catalogue.products}
        activeFilters={activeFilters}
        priceBounds={catalogue.priceBounds}
        emptyTitle={`No ${category.name} published online yet`}
        emptyDescription={`Models in ${category.name} are being added from our showroom inventory. Contact Gonal showroom directly for current stock and in-store prices.`}
      />
    </div>
  );
}
