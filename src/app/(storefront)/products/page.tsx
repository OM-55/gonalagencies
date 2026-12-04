import type { Metadata } from "next";
import Link from "next/link";
import { getPublicCategories, getPublishedProducts } from "@/lib/catalog/server";
import { ProductGridClient } from "@/components/storefront/product-grid-client";

export const metadata: Metadata = {
  title: "All Appliances",
};

export default async function ProductsPage() {
  const [categories, products] = await Promise.all([
    getPublicCategories(),
    getPublishedProducts(),
  ]);

  return (
    <div className="mx-auto max-w-[1360px] space-y-8 px-4 py-8 sm:py-10 lg:px-6">
      <div className="space-y-3 border-b border-line pb-6">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
          Storefront Catalogue
        </p>
        <h1 className="font-display text-3xl font-bold text-ink-primary sm:text-4xl">
          All Home Appliances
        </h1>
        <div className="flex flex-wrap gap-2 pt-2">
          <Link
            href="/products"
            className="rounded-full bg-brand-primary px-4 py-1.5 text-xs font-semibold text-brand-primary-fg"
          >
            All Categories
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/categories/${cat.slug}`}
              className="rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-semibold text-ink-primary transition-colors hover:border-brand-primary hover:text-brand-primary"
            >
              {cat.name}
            </Link>
          ))}
        </div>
      </div>

      <ProductGridClient
        products={products}
        emptyTitle="Live Catalogue Is Being Stocked"
        emptyDescription="Real products published in the Gonal Admin panel appear here automatically with verified pricing, specifications, and stock status."
      />
    </div>
  );
}
