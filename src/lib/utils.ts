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
 */
export function calculateDiscountPercent(
  mrp: number,
  offerPrice: number
): number {
  if (mrp <= 0 || offerPrice >= mrp) return 0;
  return Math.round(((mrp - offerPrice) / mrp) * 100);
}
