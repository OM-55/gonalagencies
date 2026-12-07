import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { CategoryNavItem } from "@/lib/config/store";
import { CategoryIcon } from "@/components/storefront/category-icon";
import { cn } from "@/lib/utils";

/**
 * Visual-first Shop by Category section.
 * Uses real studio appliance photography inside consistent neutral photo stages,
 * falling back gracefully to clean icons for newly added admin categories.
 */
export function CategoryShowcaseSection({
  categories,
}: {
  categories: readonly CategoryNavItem[];
}) {
  const activeCategories = categories.filter((c) => c.isActive);
  if (activeCategories.length === 0) return null;

  // When 7 core categories are active, display 4 primary large appliances on row 1
  // and 3 cooling/airflow essentials balanced across row 2 for editorial rhythm.
  const useEditorialSplit = activeCategories.length === 7;
  const primaryRow = useEditorialSplit
    ? activeCategories.slice(0, 4)
    : activeCategories;
  const secondaryRow = useEditorialSplit ? activeCategories.slice(4) : [];

  return (
    <section
      id="categories"
      aria-labelledby="categories-heading"
      className="mx-auto max-w-[1360px] space-y-6 px-4 lg:px-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
            Explore Departments
          </p>
          <h2
            id="categories-heading"
            className="font-display text-2xl font-bold text-ink-primary sm:text-3xl"
          >
            Shop by Category
          </h2>
        </div>
        <p className="max-w-md text-sm text-ink-secondary">
          Select an appliance category to explore features, room sizing, and models stocked at Gonal.
        </p>
      </div>

      {/* Primary Row (4-up on desktop, 2-up on mobile) */}
      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {primaryRow.map((category) => (
          <CategoryTile key={category.id} category={category} size="large" />
        ))}
      </div>

      {/* Secondary Row (3-up editorial horizontal cards on desktop, 2-up/stacked on mobile) */}
      {secondaryRow.length > 0 && (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3 sm:gap-5">
          {secondaryRow.map((category) => (
            <CategoryTile key={category.id} category={category} size="compact" />
          ))}
        </div>
      )}
    </section>
  );
}

function CategoryTile({
  category,
  size,
}: {
  category: CategoryNavItem;
  size: "large" | "compact";
}) {
  if (size === "compact") {
    return (
      <Link
        id={`category-${category.slug}`}
        href={`/categories/${category.slug}`}
        className="group flex items-center gap-4 overflow-hidden rounded-token-lg border border-line bg-surface p-3.5 transition-all duration-200 hover:border-brand-primary/50 hover:shadow-md sm:p-4"
      >
        <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-token-md bg-product-stage sm:h-28 sm:w-28">
          {category.imageUrl ? (
            <Image
              src={category.imageUrl}
              alt={category.name}
              fill
              sizes="(max-width: 640px) 112px, 128px"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-brand-primary">
              <CategoryIcon iconKey={category.iconKey} className="h-8 w-8" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-ink-primary transition-colors group-hover:text-brand-primary">
              {category.name}
            </h3>
            <ArrowUpRight
              className="h-4 w-4 shrink-0 text-ink-secondary transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand-primary"
              aria-hidden="true"
            />
          </div>
          {category.tagline && (
            <p className="line-clamp-2 text-xs leading-relaxed text-ink-secondary sm:text-sm">
              {category.tagline}
            </p>
          )}
        </div>
      </Link>
    );
  }

  return (
    <Link
      id={`category-${category.slug}`}
      href={`/categories/${category.slug}`}
      className={cn(
        "group flex flex-col overflow-hidden rounded-token-lg border border-line bg-surface transition-all duration-200 hover:border-brand-primary/50 hover:shadow-md"
      )}
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-subtle via-product-stage to-brand-primary/[0.06] sm:aspect-[4/3]">
        {category.imageUrl ? (
          <Image
            src={category.imageUrl}
            alt={category.name}
            fill
            sizes="(max-width: 640px) 48vw, (max-width: 1024px) 48vw, 24vw"
            className="object-cover transition-transform duration-300 ease-out group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-primary/15 bg-surface/90 text-brand-primary shadow-xs sm:h-14 sm:w-14">
              <CategoryIcon iconKey={category.iconKey} className="h-6 w-6 sm:h-7 sm:w-7" />
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-1 p-3 sm:gap-1.5 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-ink-primary transition-colors group-hover:text-brand-primary sm:text-base">
            {category.name}
          </h3>
          <ArrowUpRight
            className="h-4 w-4 shrink-0 text-ink-secondary transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand-primary"
            aria-hidden="true"
          />
        </div>
        {category.tagline && (
          <p className="line-clamp-2 text-xs leading-relaxed text-ink-secondary">
            {category.tagline}
          </p>
        )}
      </div>
    </Link>
  );
}
