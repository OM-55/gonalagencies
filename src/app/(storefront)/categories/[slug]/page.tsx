import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { getPublicCategories, getPublishedProducts } from "@/lib/catalog/server";
import { ProductGridClient } from "@/components/storefront/product-grid-client";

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
  };
}

export default async function CategoryDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [categories, allProducts] = await Promise.all([
    getPublicCategories(),
    getPublishedProducts(),
  ]);

  const category = categories.find((c) => c.slug === slug);
  if (!category) {
    notFound();
  }

  const categoryProducts = allProducts.filter(
    (product) => product.categorySlug === category.slug
  );

  return (
    <div className="mx-auto max-w-[1360px] space-y-8 px-4 py-8 sm:py-10 lg:px-6">
      <div className="space-y-3 border-b border-line pb-6">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs text-ink-secondary"
        >
          <Link href="/" className="hover:text-brand-primary">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <Link href="/products" className="hover:text-brand-primary">
            Appliances
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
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

        {category.subcategories.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-2">
            {category.subcategories.map((sub) => (
              <span
                key={sub.id}
                className="rounded-full border border-line bg-surface px-3.5 py-1 text-xs font-semibold text-ink-primary"
              >
                {sub.name}
              </span>
            ))}
          </div>
        )}
      </div>

      <ProductGridClient
        products={categoryProducts}
        emptyTitle={`No ${category.name} published online yet`}
        emptyDescription={`Models in ${category.name} are being added from our showroom inventory. Contact Gonal showroom directly for current stock and in-store prices.`}
      />
    </div>
  );
}
