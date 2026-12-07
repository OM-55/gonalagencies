import "server-only";

import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  DEFAULT_DELIVERY_SETTINGS,
  type DeliveryCheckItemInput,
  type DeliveryEvaluationResult,
  type DeliveryPincodeRecord,
  type DeliveryPricingSource,
  type DeliverySettingsRecord,
  type DeliveryZoneRecord,
  type FulfillmentType,
} from "./types";

export const DELIVERY_CACHE_TAG = "delivery-config";

const PINCODE_REGEX = /^[0-9]{6}$/;

function createPublicReadClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface PublicDeliveryConfig {
  settings: DeliverySettingsRecord;
  zones: DeliveryZoneRecord[];
}

function mapSettingsRow(row: Record<string, unknown> | null): DeliverySettingsRecord {
  if (!row) return DEFAULT_DELIVERY_SETTINGS;
  return {
    storePickupEnabled: Boolean(row.store_pickup_enabled ?? true),
    storePickupLabel:
      typeof row.store_pickup_label === "string" && row.store_pickup_label.trim()
        ? row.store_pickup_label
        : DEFAULT_DELIVERY_SETTINGS.storePickupLabel,
    storePickupAddress:
      typeof row.store_pickup_address === "string" && row.store_pickup_address.trim()
        ? row.store_pickup_address
        : DEFAULT_DELIVERY_SETTINGS.storePickupAddress,
    storePickupInstructions:
      typeof row.store_pickup_instructions === "string"
        ? row.store_pickup_instructions
        : DEFAULT_DELIVERY_SETTINGS.storePickupInstructions,
    unlistedPincodePolicy:
      row.unlisted_pincode_policy === "contact_required"
        ? "contact_required"
        : "block",
    unlistedPincodeMessage:
      typeof row.unlisted_pincode_message === "string" &&
      row.unlisted_pincode_message.trim()
        ? row.unlisted_pincode_message
        : DEFAULT_DELIVERY_SETTINGS.unlistedPincodeMessage,
    updatedAt: typeof row.updated_at === "string" ? row.updated_at : undefined,
  };
}

function mapZoneRows(
  zoneRows: Record<string, unknown>[],
  pincodeRows: Record<string, unknown>[]
): DeliveryZoneRecord[] {
  const pinsByZone = new Map<string, DeliveryPincodeRecord[]>();
  for (const row of pincodeRows) {
    const zoneId = String(row.zone_id ?? "");
    const list = pinsByZone.get(zoneId) ?? [];
    list.push({
      id: String(row.id),
      zoneId,
      pincode: String(row.pincode),
      areaLabel: typeof row.area_label === "string" ? row.area_label : null,
      isActive: Boolean(row.is_active ?? true),
      createdAt: typeof row.created_at === "string" ? row.created_at : undefined,
    });
    pinsByZone.set(zoneId, list);
  }

  return zoneRows.map((z) => ({
    id: String(z.id),
    name: String(z.name),
    zoneType: z.zone_type === "regional" ? "regional" : "local",
    deliveryFee: Number(z.delivery_fee ?? 0),
    freeDeliveryThreshold:
      z.free_delivery_threshold !== null && z.free_delivery_threshold !== undefined
        ? Number(z.free_delivery_threshold)
        : null,
    etaLabel:
      typeof z.eta_label === "string" && z.eta_label.trim()
        ? z.eta_label
        : "1–3 days",
    codAllowed: Boolean(z.cod_allowed ?? true),
    isActive: Boolean(z.is_active ?? true),
    sortOrder: Number(z.sort_order ?? 0),
    notes: typeof z.notes === "string" ? z.notes : null,
    pincodes: (pinsByZone.get(String(z.id)) ?? []).sort((a, b) =>
      a.pincode.localeCompare(b.pincode)
    ),
  }));
}

async function fetchPublicDeliveryConfigUncached(): Promise<PublicDeliveryConfig> {
  if (!isSupabaseConfigured()) {
    return { settings: DEFAULT_DELIVERY_SETTINGS, zones: [] };
  }
  const client = createPublicReadClient();
  if (!client) {
    return { settings: DEFAULT_DELIVERY_SETTINGS, zones: [] };
  }

  const [settingsRes, zonesRes, pinsRes] = await Promise.all([
    client.from("delivery_settings").select("*").eq("id", 1).maybeSingle(),
    client
      .from("delivery_zones")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    client
      .from("delivery_pincodes")
      .select("id, zone_id, pincode, area_label, is_active, created_at")
      .eq("is_active", true)
      .order("pincode", { ascending: true }),
  ]);

  return {
    settings: mapSettingsRow(
      (settingsRes.data as Record<string, unknown> | null) ?? null
    ),
    zones: mapZoneRows(
      (zonesRes.data ?? []) as Record<string, unknown>[],
      (pinsRes.data ?? []) as Record<string, unknown>[]
    ),
  };
}

export const getPublicDeliveryConfig = unstable_cache(
  fetchPublicDeliveryConfigUncached,
  ["gonal-public-delivery-config-v1"],
  {
    revalidate: 300,
    tags: [DELIVERY_CACHE_TAG],
  }
);

export async function getAdminDeliveryConfig(): Promise<PublicDeliveryConfig> {
  if (!isSupabaseConfigured()) {
    return { settings: DEFAULT_DELIVERY_SETTINGS, zones: [] };
  }

  const supabase = await createSupabaseServerClient();
  const [settingsRes, zonesRes, pinsRes] = await Promise.all([
    supabase.from("delivery_settings").select("*").eq("id", 1).maybeSingle(),
    supabase
      .from("delivery_zones")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("delivery_pincodes")
      .select("id, zone_id, pincode, area_label, is_active, created_at")
      .order("pincode", { ascending: true }),
  ]);

  return {
    settings: mapSettingsRow(
      (settingsRes.data as Record<string, unknown> | null) ?? null
    ),
    zones: mapZoneRows(
      (zonesRes.data ?? []) as Record<string, unknown>[],
      (pinsRes.data ?? []) as Record<string, unknown>[]
    ),
  };
}

/**
 * Single authoritative server-side Porter Delivery & Pickup evaluator.
 *
 * Pricing Precedence (NEVER stacks or double-charges):
 *   1. Store Pickup (`store_pickup`) -> ₹0 always.
 *   2. Custom Order Override (post-order in Admin) -> replaces order delivery_fee.
 *   3. Product-Specific Delivery Charge (`product.customDeliveryFee !== null`) ->
 *      replaces the Area-Based Charge for that product.
 *   4. Area-Based Delivery Charge (`zone.deliveryFee`, or ₹0 if `freeDeliveryThreshold` is met).
 *
 * For multi-item orders, takes `max(effectiveItemFee)` so a single Porter trip
 * never accidentally adds two separate delivery charges.
 */
export function evaluateDeliveryFromConfig(params: {
  config: PublicDeliveryConfig;
  fulfillmentType: FulfillmentType;
  pincode?: string | null;
  subtotal: number;
  items: readonly DeliveryCheckItemInput[];
}): DeliveryEvaluationResult {
  const { config, fulfillmentType, subtotal, items } = params;
  const { settings, zones } = config;
  const cleanPin = (params.pincode ?? "").replace(/\D/g, "").slice(0, 6);
  const pincodeEntered = PINCODE_REGEX.test(cleanPin);

  // -------------------------------------------------------------------------
  // Priority 1: Free Showroom Pickup (Sakoli)
  // -------------------------------------------------------------------------
  if (fulfillmentType === "store_pickup") {
    if (!settings.storePickupEnabled) {
      return {
        fulfillmentType: "store_pickup",
        pincode: null,
        pincodeEntered: false,
        serviceable: false,
        zoneId: null,
        zoneName: "Showroom Pickup (Sakoli)",
        zoneType: null,
        areaLabel: null,
        deliveryFee: 0,
        pricingSource: "pickup",
        pricingLabel: "Showroom Pickup Unavailable",
        freeDeliveryThreshold: null,
        etaLabel: null,
        codAllowed: true,
        blockingReason:
          "Showroom pickup is currently disabled. Please select Home Delivery.",
        statusMessage: "Showroom pickup is currently unavailable.",
        storePickupEnabled: settings.storePickupEnabled,
        storePickupLabel: settings.storePickupLabel,
        storePickupAddress: settings.storePickupAddress,
        storePickupInstructions: settings.storePickupInstructions,
      };
    }

    const ineligible = items.find((i) => !i.pickupEligible);
    if (ineligible) {
      const reason = `"${ineligible.title}" is not eligible for showroom pickup. Please choose Home Delivery or remove this item.`;
      return {
        fulfillmentType: "store_pickup",
        pincode: null,
        pincodeEntered: false,
        serviceable: false,
        zoneId: null,
        zoneName: "Showroom Pickup (Sakoli)",
        zoneType: null,
        areaLabel: null,
        deliveryFee: 0,
        pricingSource: "pickup",
        pricingLabel: "Pickup Not Available for Cart",
        freeDeliveryThreshold: null,
        etaLabel: null,
        codAllowed: true,
        blockingReason: reason,
        statusMessage: reason,
        storePickupEnabled: settings.storePickupEnabled,
        storePickupLabel: settings.storePickupLabel,
        storePickupAddress: settings.storePickupAddress,
        storePickupInstructions: settings.storePickupInstructions,
      };
    }

    return {
      fulfillmentType: "store_pickup",
      pincode: null,
      pincodeEntered: false,
      serviceable: true,
      zoneId: null,
      zoneName: "Gonal Showroom, Sakoli",
      zoneType: "local",
      areaLabel: "Sakoli Showroom",
      deliveryFee: 0,
      pricingSource: "pickup",
      pricingLabel: "Free Showroom Pickup",
      freeDeliveryThreshold: null,
      etaLabel: "Ready after showroom confirmation",
      codAllowed: true,
      blockingReason: null,
      statusMessage: settings.storePickupInstructions,
      storePickupEnabled: settings.storePickupEnabled,
      storePickupLabel: settings.storePickupLabel,
      storePickupAddress: settings.storePickupAddress,
      storePickupInstructions: settings.storePickupInstructions,
    };
  }

  // -------------------------------------------------------------------------
  // Home Delivery: Check pickup-only product restrictions first
  // -------------------------------------------------------------------------
  const pickupOnlyItem = items.find((i) => i.deliveryScope === "pickup_only");
  if (pickupOnlyItem) {
    const reason = `"${pickupOnlyItem.title}" is available for Showroom Pickup (Sakoli) only. Switch to Free Showroom Pickup to complete your order.`;
    return {
      fulfillmentType: "delivery",
      pincode: pincodeEntered ? cleanPin : null,
      pincodeEntered,
      serviceable: false,
      zoneId: null,
      zoneName: null,
      zoneType: null,
      areaLabel: null,
      deliveryFee: 0,
      pricingSource: "area_rate",
      pricingLabel: "Showroom Pickup Only",
      freeDeliveryThreshold: null,
      etaLabel: null,
      codAllowed: false,
      blockingReason: reason,
      statusMessage: reason,
      storePickupEnabled: settings.storePickupEnabled,
      storePickupLabel: settings.storePickupLabel,
      storePickupAddress: settings.storePickupAddress,
      storePickupInstructions: settings.storePickupInstructions,
    };
  }

  // If no 6-digit PIN entered yet, prompt cleanly without assuming serviceability
  if (!pincodeEntered) {
    return {
      fulfillmentType: "delivery",
      pincode: null,
      pincodeEntered: false,
      serviceable: false,
      zoneId: null,
      zoneName: null,
      zoneType: null,
      areaLabel: null,
      deliveryFee: 0,
      pricingSource: "area_rate",
      pricingLabel: "Enter 6-digit PIN to check delivery",
      freeDeliveryThreshold: null,
      etaLabel: null,
      codAllowed: true,
      blockingReason:
        "Enter your 6-digit delivery PIN code to check serviceability and Porter delivery charges.",
      statusMessage:
        "Enter your 6-digit delivery PIN code to view delivery availability and exact delivery charges.",
      storePickupEnabled: settings.storePickupEnabled,
      storePickupLabel: settings.storePickupLabel,
      storePickupAddress: settings.storePickupAddress,
      storePickupInstructions: settings.storePickupInstructions,
    };
  }

  // Look up active PIN across active delivery areas
  let matchedZone: DeliveryZoneRecord | null = null;
  let matchedPin: DeliveryPincodeRecord | null = null;
  for (const zone of zones) {
    if (!zone.isActive) continue;
    const pin = zone.pincodes.find((p) => p.isActive && p.pincode === cleanPin);
    if (pin) {
      matchedZone = zone;
      matchedPin = pin;
      break;
    }
  }

  // NEVER silently assume delivery for unconfigured PIN codes
  if (!matchedZone || !matchedPin) {
    return {
      fulfillmentType: "delivery",
      pincode: cleanPin,
      pincodeEntered: true,
      serviceable: false,
      zoneId: null,
      zoneName: null,
      zoneType: null,
      areaLabel: null,
      deliveryFee: 0,
      pricingSource: "area_rate",
      pricingLabel: "PIN Code Confirmation Needed",
      freeDeliveryThreshold: null,
      etaLabel: null,
      codAllowed: false,
      blockingReason: settings.unlistedPincodeMessage,
      statusMessage: settings.unlistedPincodeMessage,
      storePickupEnabled: settings.storePickupEnabled,
      storePickupLabel: settings.storePickupLabel,
      storePickupAddress: settings.storePickupAddress,
      storePickupInstructions: settings.storePickupInstructions,
    };
  }

  // Check local-only product restrictions when destination is a regional zone
  if (matchedZone.zoneType === "regional") {
    const localOnlyItem = items.find((i) => i.deliveryScope === "local_only");
    if (localOnlyItem) {
      const reason = `"${localOnlyItem.title}" is restricted to local Sakoli delivery areas only and cannot be dispatched automatically to ${matchedZone.name} (${cleanPin}). Contact our showroom for a custom Porter arrangement or choose Free Showroom Pickup.`;
      return {
        fulfillmentType: "delivery",
        pincode: cleanPin,
        pincodeEntered: true,
        serviceable: false,
        zoneId: matchedZone.id,
        zoneName: matchedZone.name,
        zoneType: matchedZone.zoneType,
        areaLabel: matchedPin.areaLabel,
        deliveryFee: 0,
        pricingSource: "area_rate",
        pricingLabel: "Local Delivery Only",
        freeDeliveryThreshold: matchedZone.freeDeliveryThreshold,
        etaLabel: matchedZone.etaLabel,
        codAllowed: matchedZone.codAllowed,
        blockingReason: reason,
        statusMessage: reason,
        storePickupEnabled: settings.storePickupEnabled,
        storePickupLabel: settings.storePickupLabel,
        storePickupAddress: settings.storePickupAddress,
        storePickupInstructions: settings.storePickupInstructions,
      };
    }
  }

  // -------------------------------------------------------------------------
  // Priority 3 vs Priority 4: Product-Specific Rate vs Area-Based Rate
  // NEVER summed or stacked!
  // -------------------------------------------------------------------------
  const meetsFreeThreshold =
    matchedZone.freeDeliveryThreshold !== null &&
    subtotal >= matchedZone.freeDeliveryThreshold;

  const baseAreaFee = meetsFreeThreshold ? 0 : matchedZone.deliveryFee;

  let deliveryFee = baseAreaFee;
  let pricingSource: DeliveryPricingSource = meetsFreeThreshold
    ? "area_free_threshold"
    : "area_rate";

  if (items.length > 0) {
    let highestFee = -1;
    let highestSource: DeliveryPricingSource = pricingSource;

    for (const item of items) {
      const hasProductOverride =
        item.customDeliveryFee !== null &&
        Number.isFinite(item.customDeliveryFee) &&
        item.customDeliveryFee >= 0;

      const effectiveFee = hasProductOverride
        ? (item.customDeliveryFee as number)
        : baseAreaFee;
      const effectiveSource: DeliveryPricingSource = hasProductOverride
        ? "product_override"
        : meetsFreeThreshold
          ? "area_free_threshold"
          : "area_rate";

      if (effectiveFee > highestFee) {
        highestFee = effectiveFee;
        highestSource = effectiveSource;
      }
    }

    if (highestFee >= 0) {
      deliveryFee = Math.round(highestFee * 100) / 100;
      pricingSource = highestSource;
    }
  }

  const pricingLabel =
    pricingSource === "product_override"
      ? `Product-Specific Delivery (${matchedZone.name})`
      : pricingSource === "area_free_threshold"
        ? `Free Delivery (${matchedZone.name})`
        : deliveryFee === 0
          ? `Free Delivery (${matchedZone.name})`
          : `Delivery to ${matchedZone.name}`;

  const areaPrefix = matchedPin.areaLabel
    ? `${matchedPin.areaLabel}, ${matchedZone.name}`
    : matchedZone.name;

  return {
    fulfillmentType: "delivery",
    pincode: cleanPin,
    pincodeEntered: true,
    serviceable: true,
    zoneId: matchedZone.id,
    zoneName: matchedZone.name,
    zoneType: matchedZone.zoneType,
    areaLabel: matchedPin.areaLabel,
    deliveryFee,
    pricingSource,
    pricingLabel,
    freeDeliveryThreshold: matchedZone.freeDeliveryThreshold,
    etaLabel: matchedZone.etaLabel,
    codAllowed: matchedZone.codAllowed,
    blockingReason: null,
    statusMessage: `Delivery available to ${areaPrefix} (${cleanPin}) · Est. ${matchedZone.etaLabel}.`,
    storePickupEnabled: settings.storePickupEnabled,
    storePickupLabel: settings.storePickupLabel,
    storePickupAddress: settings.storePickupAddress,
    storePickupInstructions: settings.storePickupInstructions,
  };
}

export async function evaluateDeliveryForCheckout(params: {
  fulfillmentType: FulfillmentType;
  pincode?: string | null;
  subtotal: number;
  items: readonly DeliveryCheckItemInput[];
}): Promise<DeliveryEvaluationResult> {
  const config = await getPublicDeliveryConfig();
  return evaluateDeliveryFromConfig({ ...params, config });
}
