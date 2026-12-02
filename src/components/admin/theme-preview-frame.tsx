"use client";

import * as React from "react";
import { Search, ShoppingCart, Store } from "lucide-react";
import { CategoryIcon } from "@/components/storefront/category-icon";
import { ProductCardSpecimen } from "@/components/storefront/product-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_CATEGORY_TAXONOMY,
  DEFAULT_STORE_BRAND_CONFIG,
} from "@/lib/config/store";
import { buildPaletteCssVariables } from "@/lib/theme/css-vars";
import type { ResolvedColorMode, ThemeTokens } from "@/lib/theme/types";
import { cn } from "@/lib/utils";

export function ThemePreviewFrame({
  tokens,
  previewMode,
  viewport,
  cardLayout,
}: {
  tokens: ThemeTokens;
  previewMode: ResolvedColorMode;
  viewport: "desktop" | "mobile";
  cardLayout: "grid" | "list";
}) {
  const activePalette =
    previewMode === "dark" ? tokens.dark : tokens.light;
  const cssVars = React.useMemo(
    () => buildPaletteCssVariables(activePalette, tokens.radius),
    [activePalette, tokens.radius]
  );

  const previewCategories = DEFAULT_CATEGORY_TAXONOMY.slice(0, 4);

  return (
    <div className="flex justify-center overflow-x-auto rounded-token-lg border border-line bg-subtle p-3 sm:p-5">
      <div
        style={cssVars as React.CSSProperties}
        className={cn(
          "storefront-theme w-full overflow-hidden rounded-token-lg border border-line bg-canvas text-ink-primary shadow-md transition-all duration-200",
          previewMode === "dark" && "dark",
          viewport === "mobile" ? "max-w-[390px]" : "max-w-[920px]"
        )}
      >
        {/* Mini Storefront Header */}
        <div className="border-b border-line bg-surface px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-token-sm bg-brand-primary font-display text-sm font-bold text-brand-primary-fg">
                {DEFAULT_STORE_BRAND_CONFIG.storeName.charAt(0)}
              </span>
              <span className="font-display text-base font-bold text-ink-primary">
                {DEFAULT_STORE_BRAND_CONFIG.storeName}
              </span>
            </div>

            {viewport === "desktop" && (
              <div className="flex max-w-xs flex-1 items-center gap-2 rounded-token-md border border-line bg-canvas px-3 py-1.5 text-xs text-ink-secondary">
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Search appliances...</span>
              </div>
            )}

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-token-md border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink-primary">
                <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cart</span>
                <span className="rounded-full bg-brand-accent px-1.5 text-[10px] font-bold text-brand-accent-fg">
                  0
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Preview Body */}
        <div className="space-y-5 p-4 sm:p-5">
          {/* Mini Hero Banner */}
          <div className="rounded-token-lg border border-line bg-surface p-4 sm:p-5">
            <div className="space-y-3">
              <Badge variant="primary">Storefront Hero Preview</Badge>
              <h3 className="font-display text-xl font-bold leading-tight text-ink-primary sm:text-2xl">
                Clear prices and trusted appliances for every home.
              </h3>
              <p className="text-sm leading-relaxed text-ink-secondary">
                Check how your primary, secondary, and accent colours perform
                across headlines, category tiles, and product cards.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <Button size="sm" variant="accent">
                  Primary Accent CTA
                </Button>
                <Button size="sm" variant="primary">
                  Primary Brand Button
                </Button>
                <Button size="sm" variant="secondary">
                  Secondary Action
                </Button>
              </div>
            </div>
          </div>

          {/* Mini Category Row */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="font-display text-sm font-bold text-ink-primary">
                Dynamic Categories
              </p>
              <span className="text-xs font-semibold text-brand-primary">
                View All →
              </span>
            </div>
            <div
              className={cn(
                "grid gap-2.5",
                viewport === "mobile" ? "grid-cols-2" : "grid-cols-4"
              )}
            >
              {previewCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex flex-col items-center gap-2 rounded-token-md border border-line bg-surface p-3 text-center"
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-token-sm bg-subtle text-brand-primary">
                    <CategoryIcon iconKey={cat.iconKey} className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-semibold text-ink-primary">
                    {cat.name}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Product Card Specimens (Grid or List) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="font-display text-sm font-bold text-ink-primary">
                Product Card Specimen ({cardLayout === "grid" ? "Grid" : "List"})
              </p>
              <Badge variant="subtle">Neutral Photo Stage</Badge>
            </div>

            {cardLayout === "list" ? (
              <div className="space-y-3">
                <ProductCardSpecimen layout="list" />
                <ProductCardSpecimen layout="list" />
              </div>
            ) : (
              <div
                className={cn(
                  "grid gap-3",
                  viewport === "mobile" ? "grid-cols-1" : "grid-cols-2"
                )}
              >
                <ProductCardSpecimen layout="grid" />
                <ProductCardSpecimen layout="grid" />
              </div>
            )}
          </div>

          {/* Mini Showroom Footer Strip */}
          <div className="flex items-center justify-between rounded-token-md border border-line bg-surface px-4 py-3 text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-1.5 font-medium text-ink-primary">
              <Store className="h-4 w-4 text-brand-primary" aria-hidden="true" />
              <span>{DEFAULT_STORE_BRAND_CONFIG.storeName} Showroom</span>
            </span>
            <span>Mode: {previewMode === "dark" ? "Dark" : "Light"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
