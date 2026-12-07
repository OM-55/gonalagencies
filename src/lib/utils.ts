import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formats an integer/decimal amount in Indian Rupee grouping (en-IN).
 * Example: 24990 -> "₹24,990"
 */
export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Computes discount percentage between MRP and offer price.
 * Guards against missing, zero, negative, or non-finite prices so invalid
 * discounts (e.g. -100% or NaN%) can never be displayed.
 */
export function calculateDiscountPercent(
  mrp: number,
  offerPrice: number
): number {
  if (
    !Number.isFinite(mrp) ||
    !Number.isFinite(offerPrice) ||
    mrp <= 0 ||
    offerPrice <= 0 ||
    offerPrice >= mrp
  ) {
    return 0;
  }
  const pct = Math.round(((mrp - offerPrice) / mrp) * 100);
  return pct > 0 && pct < 100 ? pct : 0;
}
