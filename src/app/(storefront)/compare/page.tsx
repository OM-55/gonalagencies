import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import {
  getPublishedProducts,
  getPublishedProductsForCompare,
} from "@/lib/catalog/server";
import { CompareClient } from "@/components/storefront/compare-client";

export const metadata: Metadata = {
  title: "Compare Appliances",
  description:
    "Compare 2 to 3 home appliances side by side on price, savings, warranty, delivery, installation, and technical specifications.",
  robots: { index: false, follow: true },
};

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string | string[] }>;
}) {
  const raw = await searchParams;
  const idsParam = Array.isArray(raw.ids) ? raw.ids[0] : raw.ids;
  const parsedIds = (idsParam ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);

  const [initialProducts, availableProducts] = await Promise.all([
    parsedIds.length > 0
      ? getPublishedProductsForCompare(parsedIds)
      : Promise.resolve([]),
    getPublishedProducts(),
  ]);

  return (
    <div className="mx-auto max-w-[1360px] space-y-6 px-4 py-8 sm:py-10 lg:px-6">
      <div className="space-y-3 border-b border-line pb-5">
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
          <span className="font-semibold text-ink-primary">Compare</span>
        </nav>

        <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
          Side-by-Side Decision Helper
        </p>
        <h1 className="font-display text-3xl font-bold text-ink-primary sm:text-4xl">
          Compare Appliances
        </h1>
        <p className="max-w-2xl text-sm text-ink-secondary">
          Compare up to 3 real showroom models on price, savings, warranty,
          delivery, installation, and full technical specifications.
        </p>
      </div>

      <CompareClient
        initialProducts={initialProducts}
        availableProducts={availableProducts}
        hasUrlIds={parsedIds.length > 0}
      />
    </div>
  );
}
