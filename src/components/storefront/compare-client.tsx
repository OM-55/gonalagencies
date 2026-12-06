"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ImageIcon,
  Loader2,
  Plus,
  Scale,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import type {
  ProductDetailData,
  PublishedProductListItem,
} from "@/lib/catalog/server";
import type { ProductCardData } from "@/lib/config/store";
import { useStorefrontState } from "./storefront-state-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getStockStatus } from "@/lib/catalog/stock";
import { calculateDiscountPercent, cn, formatINR } from "@/lib/utils";

const MAX_COMPARE = 3;

function detailToCard(product: ProductDetailData): ProductCardData {
  const primaryImg =
    product.images.find((i) => i.isPrimary) ?? product.images[0] ?? null;
  const highlights = product.specifications
    .filter((s) => s.isHighlight)
    .slice(0, 3)
    .map((s) => `${s.specKey}: ${s.specValue}`);
  const stockStatus = getStockStatus({
    inStock: product.inStock,
    stockQty: product.stockQty,
    lowStockThreshold: product.lowStockThreshold,
    allowBackorder: product.allowBackorder,
  });

  return {
    id: product.id,
    slug: product.slug,
    title: product.name,
    brandName: product.brandName,
    categorySlug: product.categorySlug,
    categoryName: product.categoryName,
    imageUrl: primaryImg?.url ?? null,
    keySpecs: highlights,
    mrp: product.mrp,
    offerPrice: product.sellingPrice,
    inStock: product.inStock,
    stockQty: product.stockQty,
    lowStockThreshold: product.lowStockThreshold,
    allowBackorder: product.allowBackorder,
    availabilityLabel: stockStatus.label,
    deliverySummary: product.deliveryInfo,
  };
}

export function CompareClient({
  initialProducts,
  availableProducts,
  hasUrlIds,
}: {
  initialProducts: ProductDetailData[];
  availableProducts: PublishedProductListItem[];
  hasUrlIds: boolean;
}) {
  const router = useRouter();
  const {
    compareIds,
    addToCart,
    toggleCompare,
    removeFromCompare,
    clearCompare,
  } = useStorefrontState();

  const [products, setProducts] =
    React.useState<ProductDetailData[]>(initialProducts);
  const [loading, setLoading] = React.useState(false);
  const [differencesOnly, setDifferencesOnly] = React.useState(false);
  const [selectedToAdd, setSelectedToAdd] = React.useState("");

  React.useEffect(() => {
    setProducts(initialProducts);
  }, [initialProducts]);

  // If user landed on /compare without ?ids= but has saved compareIds in localStorage, hydrate them
  const hydratedFromStorage = React.useRef(false);
  React.useEffect(() => {
    if (hydratedFromStorage.current) return;
    if (hasUrlIds || initialProducts.length > 0 || compareIds.length === 0) {
      return;
    }

    hydratedFromStorage.current = true;
    const idsParam = compareIds.slice(0, MAX_COMPARE).join(",");
    setLoading(true);
    fetch(`/api/products/compare?ids=${encodeURIComponent(idsParam)}`)
      .then((res) => (res.ok ? res.json() : { products: [] }))
      .then((data: { products?: ProductDetailData[] }) => {
        const fetched = data.products ?? [];
        setProducts(fetched);
        if (fetched.length > 0) {
          router.replace(
            `/compare?ids=${encodeURIComponent(fetched.map((p) => p.id).join(","))}`,
            { scroll: false }
          );
        }
      })
      .catch(() => {
        // Ignore transient fetch errors
      })
      .finally(() => setLoading(false));
  }, [compareIds, hasUrlIds, initialProducts.length, router]);

  const currentIds = React.useMemo(
    () => products.map((p) => p.id),
    [products]
  );

  const selectableProducts = React.useMemo(
    () => availableProducts.filter((p) => !currentIds.includes(p.id)),
    [availableProducts, currentIds]
  );

  const syncUrlIds = (nextIds: string[]) => {
    if (nextIds.length === 0) {
      router.replace("/compare", { scroll: false });
    } else {
      router.replace(`/compare?ids=${encodeURIComponent(nextIds.join(","))}`, {
        scroll: false,
      });
    }
  };

  const handleAddProduct = async (productId: string) => {
    if (!productId || currentIds.includes(productId)) return;
    if (products.length >= MAX_COMPARE) return;

    const nextIds = [...currentIds, productId].slice(0, MAX_COMPARE);
    const catalogMatch = availableProducts.find((p) => p.id === productId);
    if (catalogMatch && !compareIds.includes(productId)) {
      toggleCompare(catalogMatch);
    }

    setSelectedToAdd("");
    setLoading(true);
    try {
      const res = await fetch(
        `/api/products/compare?ids=${encodeURIComponent(nextIds.join(","))}`
      );
      if (res.ok) {
        const data = (await res.json()) as { products?: ProductDetailData[] };
        setProducts(data.products ?? []);
      }
      syncUrlIds(nextIds);
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveProduct = (productId: string) => {
    const nextProducts = products.filter((p) => p.id !== productId);
    setProducts(nextProducts);
    removeFromCompare(productId);
    syncUrlIds(nextProducts.map((p) => p.id));
  };

  const handleClearAll = () => {
    setProducts([]);
    clearCompare();
    syncUrlIds([]);
  };

  // Build grouped technical specification rows across all compared appliances
  const groupedSpecs = React.useMemo(() => {
    const groups = new Map<
      string,
      Map<string, Map<string, string>> // specKey -> (productId -> value)
    >();

    for (const product of products) {
      for (const spec of product.specifications) {
        const groupName = spec.specGroup.trim() || "General Specifications";
        if (!groups.has(groupName)) {
          groups.set(groupName, new Map());
        }
        const keyMap = groups.get(groupName)!;
        const keyName = spec.specKey.trim();
        if (!keyMap.has(keyName)) {
          keyMap.set(keyName, new Map());
        }
        keyMap.get(keyName)!.set(product.id, spec.specValue.trim());
      }
    }

    return Array.from(groups.entries()).map(([groupName, keyMap]) => {
      const rows = Array.from(keyMap.entries()).map(([specKey, valueMap]) => {
        const values = products.map((p) => valueMap.get(p.id) ?? "—");
        const distinct = new Set(values.map((v) => v.toLowerCase()));
        const isDifferent = products.length > 1 && distinct.size > 1;
        return { specKey, values, isDifferent };
      });
      return {
        groupName,
        rows: differencesOnly ? rows.filter((r) => r.isDifferent) : rows,
      };
    });
  }, [products, differencesOnly]);

  const overviewRows = React.useMemo(() => {
    const raw = [
      {
        label: "Brand",
        values: products.map((p) => p.brandName),
      },
      {
        label: "Category",
        values: products.map((p) =>
          p.subcategoryName
            ? `${p.categoryName} · ${p.subcategoryName}`
            : p.categoryName
        ),
      },
      {
        label: "Model / SKU",
        values: products.map((p) => p.modelNumber || p.sku),
      },
      {
        label: "Availability",
        values: products.map(
          (p) =>
            getStockStatus({
              inStock: p.inStock,
              stockQty: p.stockQty,
              lowStockThreshold: p.lowStockThreshold,
              allowBackorder: p.allowBackorder,
            }).label
        ),
      },
      {
        label: "Warranty",
        values: products.map(
          (p) => p.warrantySummary?.trim() || "Contact showroom for warranty"
        ),
      },
      {
        label: "Delivery",
        values: products.map(
          (p) => p.deliveryInfo?.trim() || "Local showroom delivery"
        ),
      },
      {
        label: "Installation",
        values: products.map(
          (p) => p.installationInfo?.trim() || "Brand / showroom support"
        ),
      },
    ];

    return raw
      .map((row) => {
        const distinct = new Set(row.values.map((v) => v.toLowerCase()));
        return {
          ...row,
          isDifferent: products.length > 1 && distinct.size > 1,
        };
      })
      .filter((row) => !differencesOnly || row.isDifferent);
  }, [products, differencesOnly]);

  if (loading && products.length === 0) {
    return (
      <Card className="flex flex-col items-center justify-center gap-3 py-16 text-center">
        <Loader2
          className="h-7 w-7 animate-spin text-brand-primary"
          aria-hidden="true"
        />
        <p className="text-sm font-medium text-ink-secondary">
          Loading selected appliances for comparison…
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-token-md border border-line bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <Scale className="h-4 w-4 text-brand-primary" aria-hidden="true" />
            <span>
              Comparing{" "}
              <strong className="price-numeric">{products.length}</strong> of{" "}
              {MAX_COMPARE} appliances
            </span>
          </span>

          {products.length >= 2 && (
            <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-full border border-line bg-canvas px-3 py-1 text-xs font-semibold text-ink-primary">
              <input
                type="checkbox"
                checked={differencesOnly}
                onChange={(e) => setDifferencesOnly(e.target.checked)}
                className="h-4 w-4 rounded border-line accent-brand-primary"
              />
              <span>Show differences only</span>
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {products.length < MAX_COMPARE && selectableProducts.length > 0 && (
            <div className="flex items-center gap-2">
              <select
                aria-label="Select an appliance to compare"
                value={selectedToAdd}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedToAdd(val);
                  if (val) void handleAddProduct(val);
                }}
                disabled={loading}
                className="min-h-[40px] max-w-[240px] rounded-token-sm border border-line bg-canvas px-3 py-1.5 text-xs font-semibold text-ink-primary focus:border-brand-primary focus:outline-none sm:max-w-[300px]"
              >
                <option value="">+ Add appliance to compare…</option>
                {selectableProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.brandName} — {p.title}
                    {p.offerPrice !== null ? ` (${formatINR(p.offerPrice)})` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          {products.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClearAll}
              className="text-ink-secondary hover:text-ink-primary"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Clear All</span>
            </Button>
          )}
        </div>
      </div>

      {/* Empty State */}
      {products.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-4 px-6 py-16 text-center">
          <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-subtle text-brand-primary">
            <Scale className="h-7 w-7" aria-hidden="true" />
          </span>
          <div className="max-w-lg space-y-1.5">
            <h2 className="font-display text-xl font-bold text-ink-primary">
              Compare 2 to 3 Appliances Side by Side
            </h2>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Select the Compare button on any refrigerator, washing machine,
              AC, TV, fan, or cooler card to evaluate prices, energy specs,
              warranty, and delivery terms together.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Button asChild size="lg" variant="accent">
              <Link href="/products">
                <span>Browse Appliances</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </Card>
      ) : (
        <>
          {products.length === 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-token-md border border-brand-primary/30 bg-brand-primary/5 px-4 py-3 text-sm">
              <p className="text-ink-primary">
                <strong>1 appliance selected.</strong> Add 1 or 2 more models
                from the dropdown above or from the catalogue to compare specs
                side by side.
              </p>
              <Button asChild size="sm" variant="outline">
                <Link href="/products">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Pick Another Model</span>
                </Link>
              </Button>
            </div>
          )}

          {/* Responsive Comparison Table */}
          <div className="overflow-x-auto rounded-token-lg border border-line bg-surface shadow-xs">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line align-top">
                  <th
                    scope="col"
                    className="sticky left-0 z-10 w-[160px] min-w-[150px] border-r border-line bg-subtle/90 p-4 align-bottom text-xs font-bold uppercase tracking-wider text-ink-secondary sm:w-[210px]"
                  >
                    Appliance Overview
                  </th>

                  {products.map((product) => {
                    const primaryImg =
                      product.images.find((i) => i.isPrimary) ??
                      product.images[0] ??
                      null;
                    const discount = calculateDiscountPercent(
                      product.mrp,
                      product.sellingPrice
                    );
                    const savings = Math.max(
                      0,
                      product.mrp - product.sellingPrice
                    );
                    const stockStatus = getStockStatus({
                      inStock: product.inStock,
                      stockQty: product.stockQty,
                      lowStockThreshold: product.lowStockThreshold,
                      allowBackorder: product.allowBackorder,
                    });

                    return (
                      <th
                        key={product.id}
                        scope="col"
                        className="min-w-[220px] border-r border-line bg-surface p-4 font-normal last:border-r-0"
                      >
                        <div className="flex h-full flex-col justify-between gap-3">
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-primary">
                                {product.brandName}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveProduct(product.id)}
                                aria-label={`Remove ${product.name} from comparison`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-ink-secondary hover:bg-subtle hover:text-ink-primary"
                              >
                                <X className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>

                            <Link
                              href={`/products/${product.slug}`}
                              className="relative block aspect-[4/3] w-full overflow-hidden rounded-token-md border border-line bg-product-stage"
                            >
                              {primaryImg ? (
                                <Image
                                  src={primaryImg.url}
                                  alt={primaryImg.altText || product.name}
                                  fill
                                  sizes="(max-width: 768px) 220px, 320px"
                                  className="object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-ink-secondary">
                                  <ImageIcon
                                    className="h-8 w-8"
                                    aria-hidden="true"
                                  />
                                </div>
                              )}
                            </Link>

                            <Link
                              href={`/products/${product.slug}`}
                              className="line-clamp-2 block font-display text-base font-bold text-ink-primary hover:text-brand-primary"
                            >
                              {product.name}
                            </Link>
                          </div>

                          <div className="space-y-3 border-t border-line pt-3">
                            <div>
                              <div className="flex flex-wrap items-baseline gap-2">
                                <span className="price-numeric text-xl font-bold text-ink-primary">
                                  {formatINR(product.sellingPrice)}
                                </span>
                                {discount > 0 && (
                                  <Badge variant="success" className="text-[11px]">
                                    {discount}% OFF
                                  </Badge>
                                )}
                              </div>
                              {product.mrp > product.sellingPrice && (
                                <p className="price-numeric text-xs text-ink-secondary">
                                  MRP{" "}
                                  <span className="line-through">
                                    {formatINR(product.mrp)}
                                  </span>{" "}
                                  · Save {formatINR(savings)}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-col gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="accent"
                                disabled={!stockStatus.canAddToCart}
                                onClick={() => addToCart(detailToCard(product))}
                                className="w-full"
                              >
                                <ShoppingCart
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                                <span>{stockStatus.ctaLabel}</span>
                              </Button>
                              <Button
                                asChild
                                size="sm"
                                variant="outline"
                                className="w-full"
                              >
                                <Link href={`/products/${product.slug}`}>
                                  View Details
                                </Link>
                              </Button>
                            </div>
                          </div>
                        </div>
                      </th>
                    );
                  })}

                  {/* Empty Add Slot if < 3 products */}
                  {products.length < MAX_COMPARE && (
                    <th
                      scope="col"
                      className="min-w-[200px] bg-subtle/30 p-4 align-middle font-normal"
                    >
                      <div className="flex flex-col items-center justify-center gap-3 rounded-token-md border border-dashed border-line bg-canvas/60 px-4 py-8 text-center">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-surface text-brand-primary shadow-xs">
                          <Plus className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <p className="text-xs font-semibold text-ink-primary">
                          Add Model #{products.length + 1}
                        </p>
                        <Button asChild size="sm" variant="outline">
                          <Link href="/products">Browse Catalogue</Link>
                        </Button>
                      </div>
                    </th>
                  )}
                </tr>
              </thead>

              <tbody className="divide-y divide-line">
                {/* Key Overview Rows */}
                {overviewRows.map((row) => (
                  <tr
                    key={row.label}
                    className={cn(
                      row.isDifferent && "bg-brand-primary/[0.04]"
                    )}
                  >
                    <th
                      scope="row"
                      className="sticky left-0 z-10 border-r border-line bg-subtle/80 px-4 py-3 text-xs font-semibold text-ink-primary"
                    >
                      {row.label}
                    </th>
                    {row.values.map((val, idx) => {
                      const colProduct = products[idx];
                      const colStock =
                        row.label === "Availability" && colProduct
                          ? getStockStatus({
                              inStock: colProduct.inStock,
                              stockQty: colProduct.stockQty,
                              lowStockThreshold: colProduct.lowStockThreshold,
                              allowBackorder: colProduct.allowBackorder,
                            })
                          : null;

                      return (
                        <td
                          key={`${row.label}-${idx}`}
                          className="border-r border-line px-4 py-3 text-sm text-ink-primary last:border-r-0"
                        >
                          {colStock ? (
                            <span
                              className={cn(
                                "inline-flex items-center gap-2 font-semibold",
                                colStock.tone === "success"
                                  ? "text-status-success"
                                  : colStock.tone === "warning"
                                    ? "text-status-warning"
                                    : "text-status-danger"
                              )}
                            >
                              <span
                                className={cn(
                                  "h-2 w-2 shrink-0 rounded-full",
                                  colStock.tone === "success"
                                    ? "bg-status-success"
                                    : colStock.tone === "warning"
                                      ? "bg-status-warning"
                                      : "bg-status-danger"
                                )}
                                aria-hidden="true"
                              />
                              <span>{colStock.label}</span>
                            </span>
                          ) : (
                            val
                          )}
                        </td>
                      );
                    })}
                    {products.length < MAX_COMPARE && (
                      <td className="bg-subtle/20 px-4 py-3 text-ink-secondary">
                        —
                      </td>
                    )}
                  </tr>
                ))}

                {/* Grouped Technical Specifications */}
                {groupedSpecs.map((group) =>
                  group.rows.length === 0 ? null : (
                    <React.Fragment key={group.groupName}>
                      <tr className="bg-subtle">
                        <th
                          colSpan={
                            products.length +
                            1 +
                            (products.length < MAX_COMPARE ? 1 : 0)
                          }
                          scope="colgroup"
                          className="px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-brand-primary"
                        >
                          {group.groupName}
                        </th>
                      </tr>
                      {group.rows.map((row) => (
                        <tr
                          key={`${group.groupName}-${row.specKey}`}
                          className={cn(
                            row.isDifferent && "bg-brand-primary/[0.04]"
                          )}
                        >
                          <th
                            scope="row"
                            className="sticky left-0 z-10 border-r border-line bg-subtle/80 px-4 py-3 text-xs font-semibold text-ink-primary"
                          >
                            {row.specKey}
                          </th>
                          {row.values.map((val, idx) => (
                            <td
                              key={`${row.specKey}-${idx}`}
                              className="border-r border-line px-4 py-3 text-sm text-ink-primary last:border-r-0"
                            >
                              {val}
                            </td>
                          ))}
                          {products.length < MAX_COMPARE && (
                            <td className="bg-subtle/20 px-4 py-3 text-ink-secondary">
                              —
                            </td>
                          )}
                        </tr>
                      ))}
                    </React.Fragment>
                  )
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
