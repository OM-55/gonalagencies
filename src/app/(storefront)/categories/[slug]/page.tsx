import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ChevronRight } from "lucide-react";
import {
  getPublicBrands,
  getPublicCategories,
  queryPublishedCatalogue,
} from "@/lib/catalog/server";
import { parseCatalogueSearchParams } from "@/lib/catalog/params";
import { getCategoryFallbackImage } from "@/lib/homepage/types";
import {
  buildCategoryPageJsonLd,
  getCategorySeoMetadata,
  serializeJsonLd,
  toAbsoluteUrl,
} from "@/lib/seo/metadata";
import { resolveSeoRedirect } from "@/lib/seo/redirects";
import { CatalogueBrowser } from "@/components/storefront/catalogue-browser";
import { cn } from "@/lib/utils";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const [{ slug }, rawParams] = await Promise.all([params, searchParams]);
  const categories = await getPublicCategories();
  const category = categories.find((c) => c.slug === slug);
  if (!category) {
    return {
      title: "Category Not Found",
      robots: { index: false, follow: false },
    };
  }

  const parsed = parseCatalogueSearchParams(rawParams);
  const activeSub = parsed.sub
    ? category.subcategories.find(
        (s) => s.isActive && s.slug === parsed.sub
      ) ?? null
    : null;

  const hasDynamicFilters = Boolean(
    parsed.brand ||
      parsed.minPrice !== undefined ||
      parsed.maxPrice !== undefined ||
      parsed.inStockOnly ||
      (parsed.sort && parsed.sort !== "newest") ||
      parsed.q
  );

  const canonicalPath = activeSub
    ? `/categories/${encodeURIComponent(category.slug)}?sub=${encodeURIComponent(activeSub.slug)}`
    : `/categories/${encodeURIComponent(category.slug)}`;

  const seo = getCategorySeoMetadata(category, activeSub);
  const heroPhoto =
    category.ogImageUrl?.trim() ||
    category.imageUrl ||
    getCategoryFallbackImage(category.slug, category.name);
  const ogImg = heroPhoto ? toAbsoluteUrl(heroPhoto) : undefined;

  return {
    title: seo.title,
    description: seo.description,
    alternates: {
      canonical: canonicalPath,
    },
    robots: hasDynamicFilters ? { index: false, follow: true } : undefined,
    openGraph: {
      type: "website",
      url: toAbsoluteUrl(canonicalPath),
      title: `${seo.title} | Gonal`,
      description: seo.description,
      images: ogImg ? [{ url: ogImg, alt: category.name }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: `${seo.title} | Gonal`,
      description: seo.description,
      images: ogImg ? [ogImg] : undefined,
    },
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
    const redirectTarget = await resolveSeoRedirect(`/categories/${slug}`);
    if (redirectTarget && redirectTarget !== `/categories/${slug}`) {
      permanentRedirect(redirectTarget);
    }
    notFound();
  }

  const activeSubcategories = category.subcategories.filter((s) => s.isActive);
  const activeSub = activeFilters.sub
    ? activeSubcategories.find((s) => s.slug === activeFilters.sub) ?? null
    : null;
  const heroPhoto =
    category.imageUrl || getCategoryFallbackImage(category.slug, category.name);
  const categoryJsonLd = buildCategoryPageJsonLd(
    category,
    catalogue.products,
    activeSub
  );

  return (
    <div className="mx-auto max-w-[1360px] space-y-6 px-3.5 py-5 sm:space-y-8 sm:px-4 sm:py-9 lg:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(categoryJsonLd) }}
      />
      <div className="grid overflow-hidden rounded-2xl border border-line bg-surface lg:grid-cols-12">
        <div className="space-y-3 p-5 sm:p-7 lg:col-span-8">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs text-ink-secondary"
          >
            <Link href="/" className="hover:text-brand-primary">
              Home
            </Link>
            <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
            <Link href="/products" className="hover:text-brand-primary">
              Appliances
            </Link>
            <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
            <span className="font-semibold text-ink-primary">{category.name}</span>
          </nav>

          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-primary">
            <span className="inline-block h-[2px] w-5 rounded-full bg-brand-accent" />
            <span>Showroom Department</span>
          </p>

          <h1 className="font-display text-2xl font-extrabold tracking-[-0.025em] text-ink-primary sm:text-4xl">
            {category.name}
          </h1>
          {category.tagline && (
            <p className="max-w-2xl text-xs leading-relaxed text-ink-secondary sm:text-sm">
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
                    : "border border-line bg-canvas text-ink-primary hover:border-brand-primary hover:text-brand-primary"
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
                      : "border border-line bg-canvas text-ink-primary hover:border-brand-primary hover:text-brand-primary"
                  )}
                >
                  {sub.name}
                </Link>
              ))}
            </div>
          )}
        </div>

        {heroPhoto && (
          <div className="relative hidden min-h-[210px] border-l border-line bg-slate-900 lg:col-span-4 lg:block">
            <Image
              src={heroPhoto}
              alt={category.name}
              fill
              sizes="34vw"
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/35 via-transparent to-transparent"
            />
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
