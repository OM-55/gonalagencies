import "server-only";

import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getStockStatus } from "@/lib/catalog/stock";
import { evaluateDeliveryForCheckout } from "@/lib/delivery/server";
import type {
  DeliveryCheckItemInput,
  DeliveryEvaluationResult,
  DeliveryScope,
  FulfillmentType,
} from "@/lib/delivery/types";

export interface CartItemInput {
  productId: string;
  quantity: number;
}

export interface CheckoutValidationOptions {
  fulfillmentType?: FulfillmentType;
  pincode?: string | null;
}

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
  deliveryScope: DeliveryScope;
  customDeliveryFee: number | null;
  pickupEligible: boolean;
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
  delivery: DeliveryEvaluationResult;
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
  delivery_scope?: string | null;
  custom_delivery_fee?: number | string | null;
  pickup_eligible?: boolean | null;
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

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function createPublicCatalogReadClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function normalizeScope(raw: string | null | undefined): DeliveryScope {
  if (raw === "local_only" || raw === "pickup_only") return raw;
  return "all_serviceable";
}

/**
 * Shared live-DB cart + delivery validation used by BOTH guest and authenticated checkout.
 * Never trusts client-submitted prices, discounts, stock flags, or delivery charges.
 */
export async function validateCartItemsForCheckout(
  rawItems: readonly CartItemInput[],
  options: CheckoutValidationOptions = {}
): Promise<CheckoutValidationSummary> {
  const fulfillmentType: FulfillmentType =
    options.fulfillmentType === "store_pickup" ? "store_pickup" : "delivery";

  const fallbackDelivery = await evaluateDeliveryForCheckout({
    fulfillmentType,
    pincode: options.pincode ?? null,
    subtotal: 0,
    items: [],
  });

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
    delivery: fallbackDelivery,
  };

  if (!isSupabaseConfigured() || rawItems.length === 0) return empty;

  const qtyByProduct = new Map<string, number>();
  const orderedIds: string[] = [];
  for (const row of rawItems) {
    const cleanId = row.productId.trim();
    if (!cleanId) continue;
    if (!qtyByProduct.has(cleanId)) orderedIds.push(cleanId);
    qtyByProduct.set(cleanId, (qtyByProduct.get(cleanId) ?? 0) + row.quantity);
  }

  if (orderedIds.length === 0) return empty;

  const validUuids = orderedIds.filter((id) => UUID_REGEX.test(id));
  const client = createPublicCatalogReadClient();
  if (!client) return empty;

  const { data: productRows } =
    validUuids.length > 0
      ? await client
          .from("products")
          .select(
            `
            id, slug, name, sku, brand_name_snapshot, selling_price, mrp, status,
            delivery_info, installation_info,
            delivery_scope, custom_delivery_fee, pickup_eligible,
            brands(name),
            product_images(url, is_primary, sort_order),
            inventory(stock_qty, low_stock_threshold, allow_backorder)
          `
          )
          .eq("status", "published")
          .in("id", validUuids)
      : { data: [] };

  const byId = new Map<string, RawCartProduct>(
    ((productRows ?? []) as RawCartProduct[]).map((p) => [p.id, p])
  );

  const items: ValidatedCheckoutItem[] = [];
  const issues: string[] = [];

  for (const productId of orderedIds) {
    const quantity = qtyByProduct.get(productId) ?? 0;
    const prod = byId.get(productId);
    if (!prod) {
      const msg =
        "One item in your cart is no longer available. Please remove it from your cart before placing an order.";
      issues.push(msg);
      items.push({
        productId,
        slug: null,
        title: "Unavailable Appliance",
        brandName: "Gonal",
        sku: "N/A",
        imageUrl: null,
        quantity,
        unitPrice: 0,
        unitMrp: 0,
        lineTotal: 0,
        stockQty: 0,
        lowStockThreshold: 3,
        allowBackorder: false,
        stockLabel: "Unavailable",
        deliveryInfo: null,
        installationInfo: null,
        deliveryScope: "all_serviceable",
        customDeliveryFee: null,
        pickupEligible: true,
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
    if (quantity <= 0 || quantity > 20) {
      itemIssue = `Invalid quantity (${quantity}) for "${prod.name}".`;
    } else if (!allowBackorder && stockQty <= 0) {
      itemIssue = `"${prod.name}" is currently Out of Stock. Remove it from your cart to continue.`;
    } else if (!allowBackorder && stockQty < quantity) {
      itemIssue = `Only ${stockQty} unit(s) left for "${prod.name}" (you have ${quantity} in cart). Please reduce quantity.`;
    }

    if (itemIssue) {
      issues.push(itemIssue);
    }

    const deliveryScope = normalizeScope(prod.delivery_scope);
    const customDeliveryFee =
      prod.custom_delivery_fee !== null && prod.custom_delivery_fee !== undefined
        ? Number(prod.custom_delivery_fee)
        : null;
    const pickupEligible = Boolean(prod.pickup_eligible ?? true);

    items.push({
      productId: prod.id,
      slug: prod.slug,
      title: prod.name,
      brandName: brandRel?.name || prod.brand_name_snapshot || "Appliance",
      sku: prod.sku,
      imageUrl: sortedImages[0]?.url ?? null,
      quantity,
      unitPrice,
      unitMrp,
      lineTotal: Math.round(unitPrice * quantity * 100) / 100,
      stockQty,
      lowStockThreshold,
      allowBackorder,
      stockLabel: stockStatus.label,
      deliveryInfo: prod.delivery_info,
      installationInfo: prod.installation_info,
      deliveryScope,
      customDeliveryFee,
      pickupEligible,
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

  const deliveryItems: DeliveryCheckItemInput[] = validItems.map((i) => ({
    productId: i.productId,
    title: i.title,
    deliveryScope: i.deliveryScope,
    customDeliveryFee: i.customDeliveryFee,
    pickupEligible: i.pickupEligible,
  }));

  const delivery = await evaluateDeliveryForCheckout({
    fulfillmentType,
    pincode: options.pincode ?? null,
    subtotal,
    items: deliveryItems,
  });

  const deliveryFee = delivery.serviceable ? delivery.deliveryFee : 0;
  const payableTotal = Math.round((subtotal + deliveryFee) * 100) / 100;
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  return {
    items,
    issues,
    canCheckout: items.length > 0 && issues.length === 0 && delivery.serviceable,
    itemCount,
    subtotal,
    mrpTotal,
    totalSavings,
    deliveryFee,
    payableTotal,
    delivery,
  };
}

/**
 * Revalidates the authenticated customer's DB cart against live `products`,
 * `inventory`, and Admin-configured delivery/pickup rules.
 */
export async function validateCustomerCartForCheckout(
  userId: string,
  options: CheckoutValidationOptions = {}
): Promise<CheckoutValidationSummary> {
  if (!isSupabaseConfigured()) {
    return validateCartItemsForCheckout([], options);
  }

  const supabase = await createSupabaseServerClient();

  const { data: cartRow } = await supabase
    .from("carts")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();

  if (!cartRow?.id) {
    return validateCartItemsForCheckout([], options);
  }

  const { data: rawCartItems } = await supabase
    .from("cart_items")
    .select("product_id, quantity")
    .eq("cart_id", cartRow.id)
    .order("created_at", { ascending: true });

  if (!rawCartItems || rawCartItems.length === 0) {
    return validateCartItemsForCheckout([], options);
  }

  return validateCartItemsForCheckout(
    rawCartItems.map((row) => ({
      productId: row.product_id,
      quantity: row.quantity,
    })),
    options
  );
}
