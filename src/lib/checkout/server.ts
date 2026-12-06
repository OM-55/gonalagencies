import "server-only";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getStockStatus } from "@/lib/catalog/stock";

export interface ValidatedCheckoutItem {
  productId: string;
  slug: string | null;
  title: string;
  brandName: string;
  sku: string;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  unitMrp: number;
  lineTotal: number;
  stockQty: number;
  lowStockThreshold: number;
  allowBackorder: boolean;
  stockLabel: string;
  deliveryInfo: string | null;
  installationInfo: string | null;
  isValid: boolean;
  issue: string | null;
}

export interface CheckoutValidationSummary {
  items: ValidatedCheckoutItem[];
  issues: string[];
  canCheckout: boolean;
  itemCount: number;
  subtotal: number;
  mrpTotal: number;
  totalSavings: number;
  deliveryFee: number;
  payableTotal: number;
}

interface RawCartProduct {
  id: string;
  slug: string;
  name: string;
  sku: string;
  brand_name_snapshot: string;
  selling_price: number | string;
  mrp: number | string;
  status: string;
  delivery_info: string | null;
  installation_info: string | null;
  brands: { name: string } | { name: string }[] | null;
  product_images:
    | { url: string; is_primary: boolean; sort_order: number }[]
    | null;
  inventory:
    | {
        stock_qty: number;
        low_stock_threshold?: number | null;
        allow_backorder: boolean;
      }
    | {
        stock_qty: number;
        low_stock_threshold?: number | null;
        allow_backorder: boolean;
      }[]
    | null;
}

/**
 * Server-side delivery fee policy (never trusted from client).
 * Standard showroom local delivery is ₹0; adjustable server-side in one place.
 */
export function computeServerDeliveryFee(subtotal: number): number {
  if (subtotal <= 0) return 0;
  return 0;
}

/**
 * Revalidates the authenticated customer's DB cart against live `products` and `inventory`.
 * Never trusts client-submitted prices, discounts, or stock flags.
 */
export async function validateCustomerCartForCheckout(
  userId: string
): Promise<CheckoutValidationSummary> {
  const empty: CheckoutValidationSummary = {
    items: [],
    issues: [],
    canCheckout: false,
    itemCount: 0,
    subtotal: 0,
    mrpTotal: 0,
    totalSavings: 0,
    deliveryFee: 0,
    payableTotal: 0,
  };

  if (!isSupabaseConfigured()) return empty;

  const supabase = await createSupabaseServerClient();

  const { data: cartRow } = await supabase
    .from("carts")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();

  if (!cartRow?.id) return empty;

  const { data: rawCartItems } = await supabase
    .from("cart_items")
    .select("product_id, quantity")
    .eq("cart_id", cartRow.id)
    .order("created_at", { ascending: true });

  if (!rawCartItems || rawCartItems.length === 0) return empty;

  const productIds = rawCartItems.map((row) => row.product_id);

  // Under RLS, customers can only read `status = 'published'` products;
  // any archived/unpublished/deleted product will simply be absent from `productRows`.
  const { data: productRows } = await supabase
    .from("products")
    .select(
      `
      id, slug, name, sku, brand_name_snapshot, selling_price, mrp, status,
      delivery_info, installation_info,
      brands(name),
      product_images(url, is_primary, sort_order),
      inventory(stock_qty, low_stock_threshold, allow_backorder)
    `
    )
    .eq("status", "published")
    .in("id", productIds);

  const byId = new Map<string, RawCartProduct>(
    ((productRows ?? []) as RawCartProduct[]).map((p) => [p.id, p])
  );

  const items: ValidatedCheckoutItem[] = [];
  const issues: string[] = [];

  for (const row of rawCartItems) {
    const prod = byId.get(row.product_id);
    if (!prod) {
      const msg =
        "One item in your cart is no longer available. Please remove it from your cart before placing an order.";
      issues.push(msg);
      items.push({
        productId: row.product_id,
        slug: null,
        title: "Unavailable Appliance",
        brandName: "Gonal",
        sku: "N/A",
        imageUrl: null,
        quantity: row.quantity,
        unitPrice: 0,
        unitMrp: 0,
        lineTotal: 0,
        stockQty: 0,
        lowStockThreshold: 3,
        allowBackorder: false,
        stockLabel: "Unavailable",
        deliveryInfo: null,
        installationInfo: null,
        isValid: false,
        issue: msg,
      });
      continue;
    }

    const brandRel = Array.isArray(prod.brands) ? prod.brands[0] : prod.brands;
    const invRel = Array.isArray(prod.inventory)
      ? prod.inventory[0]
      : prod.inventory;
    const sortedImages = [...(prod.product_images ?? [])].sort((a, b) => {
      if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
      return a.sort_order - b.sort_order;
    });

    const unitPrice = Number(prod.selling_price);
    const unitMrp = Number(prod.mrp);
    const stockQty = invRel?.stock_qty ?? 0;
    const lowStockThreshold = invRel?.low_stock_threshold ?? 3;
    const allowBackorder = Boolean(invRel?.allow_backorder);
    const inStock = stockQty > 0 || allowBackorder;
    const stockStatus = getStockStatus({
      inStock,
      stockQty,
      lowStockThreshold,
      allowBackorder,
    });

    let itemIssue: string | null = null;
    if (row.quantity <= 0 || row.quantity > 20) {
      itemIssue = `Invalid quantity (${row.quantity}) for "${prod.name}".`;
    } else if (!allowBackorder && stockQty <= 0) {
      itemIssue = `"${prod.name}" is currently Out of Stock. Remove it from your cart to continue.`;
    } else if (!allowBackorder && stockQty < row.quantity) {
      itemIssue = `Only ${stockQty} unit(s) left for "${prod.name}" (you have ${row.quantity} in cart). Please reduce quantity.`;
    }

    if (itemIssue) {
      issues.push(itemIssue);
    }

    items.push({
      productId: prod.id,
      slug: prod.slug,
      title: prod.name,
      brandName: brandRel?.name || prod.brand_name_snapshot || "Appliance",
      sku: prod.sku,
      imageUrl: sortedImages[0]?.url ?? null,
      quantity: row.quantity,
      unitPrice,
      unitMrp,
      lineTotal: Math.round(unitPrice * row.quantity * 100) / 100,
      stockQty,
      lowStockThreshold,
      allowBackorder,
      stockLabel: stockStatus.label,
      deliveryInfo: prod.delivery_info,
      installationInfo: prod.installation_info,
      isValid: itemIssue === null,
      issue: itemIssue,
    });
  }

  const validItems = items.filter((i) => i.isValid);
  const subtotal =
    Math.round(validItems.reduce((sum, i) => sum + i.lineTotal, 0) * 100) / 100;
  const mrpTotal =
    Math.round(
      validItems.reduce((sum, i) => sum + i.unitMrp * i.quantity, 0) * 100
    ) / 100;
  const totalSavings = Math.max(0, Math.round((mrpTotal - subtotal) * 100) / 100);
  const deliveryFee = computeServerDeliveryFee(subtotal);
  const payableTotal = Math.round((subtotal + deliveryFee) * 100) / 100;
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  return {
    items,
    issues,
    canCheckout: items.length > 0 && issues.length === 0,
    itemCount,
    subtotal,
    mrpTotal,
    totalSavings,
    deliveryFee,
    payableTotal,
  };
}
