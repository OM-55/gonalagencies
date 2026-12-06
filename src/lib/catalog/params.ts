export type CatalogueSortOption =
  | "newest"
  | "price_asc"
  | "price_desc"
  | "discount_desc";

export interface ParsedCatalogueFilters {
  q?: string;
  category?: string;
  sub?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  sort: CatalogueSortOption;
}

const VALID_SORTS = new Set<CatalogueSortOption>([
  "newest",
  "price_asc",
  "price_desc",
  "discount_desc",
]);

function firstValue(val: string | string[] | undefined): string | undefined {
  if (Array.isArray(val)) return val[0];
  return val;
}

function parsePositiveNumber(raw: string | undefined): number | undefined {
  if (!raw || !raw.trim()) return undefined;
  const num = Number(raw.trim());
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.round(num);
}

export function parseCatalogueSearchParams(
  raw: Record<string, string | string[] | undefined>
): ParsedCatalogueFilters {
  const q = firstValue(raw.q)?.trim() || undefined;
  const category = firstValue(raw.category)?.trim() || undefined;
  const sub = firstValue(raw.sub)?.trim() || undefined;
  const brand = firstValue(raw.brand)?.trim() || undefined;
  const minPrice = parsePositiveNumber(firstValue(raw.minPrice));
  const maxPrice = parsePositiveNumber(firstValue(raw.maxPrice));
  const inStockRaw = firstValue(raw.inStock);
  const inStockOnly = inStockRaw === "1" || inStockRaw === "true";

  const sortRaw = firstValue(raw.sort) as CatalogueSortOption | undefined;
  const sort: CatalogueSortOption =
    sortRaw && VALID_SORTS.has(sortRaw) ? sortRaw : "newest";

  return {
    q,
    category,
    sub,
    brand,
    minPrice,
    maxPrice,
    inStockOnly: inStockOnly || undefined,
    sort,
  };
}
