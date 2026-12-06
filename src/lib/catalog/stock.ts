export const DEFAULT_LOW_STOCK_THRESHOLD = 3;

export type StockState =
  | "in_stock"
  | "low_stock"
  | "backorder"
  | "out_of_stock";

export interface StockStatusInput {
  inStock: boolean;
  stockQty?: number | null;
  lowStockThreshold?: number | null;
  allowBackorder?: boolean;
}

export interface StockStatusInfo {
  state: StockState;
  label: string;
  ctaLabel: string;
  canAddToCart: boolean;
  isAvailable: boolean;
  tone: "success" | "warning" | "danger";
}

/**
 * Single source of truth for storefront stock badges and cart eligibility
 * across Product Cards, Quick View, Product Detail Pages, and Compare.
 */
export function getStockStatus(input: StockStatusInput): StockStatusInfo {
  const hasQty =
    typeof input.stockQty === "number" && Number.isFinite(input.stockQty);
  const qty = hasQty ? Math.max(0, Math.floor(input.stockQty as number)) : null;

  const threshold =
    typeof input.lowStockThreshold === "number" &&
    Number.isFinite(input.lowStockThreshold) &&
    input.lowStockThreshold > 0
      ? Math.floor(input.lowStockThreshold)
      : DEFAULT_LOW_STOCK_THRESHOLD;

  if (qty !== null) {
    if (qty > threshold) {
      return {
        state: "in_stock",
        label: "In Stock",
        ctaLabel: "Add to Cart",
        canAddToCart: true,
        isAvailable: true,
        tone: "success",
      };
    }

    if (qty > 0) {
      return {
        state: "low_stock",
        label: `Only ${qty} left`,
        ctaLabel: "Add to Cart",
        canAddToCart: true,
        isAvailable: true,
        tone: "warning",
      };
    }

    if (input.allowBackorder) {
      return {
        state: "backorder",
        label: "Available on Order",
        ctaLabel: "Order on Request",
        canAddToCart: true,
        isAvailable: true,
        tone: "warning",
      };
    }

    return {
      state: "out_of_stock",
      label: "Out of Stock",
      ctaLabel: "Out of Stock",
      canAddToCart: false,
      isAvailable: false,
      tone: "danger",
    };
  }

  if (input.inStock) {
    return {
      state: "in_stock",
      label: "In Stock",
      ctaLabel: "Add to Cart",
      canAddToCart: true,
      isAvailable: true,
      tone: "success",
    };
  }

  return {
    state: "out_of_stock",
    label: "Out of Stock",
    ctaLabel: "Out of Stock",
    canAddToCart: false,
    isAvailable: false,
    tone: "danger",
  };
}
