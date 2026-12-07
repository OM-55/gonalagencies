import { z } from "zod";

export type FulfillmentType = "delivery" | "store_pickup";

export type DeliveryScope = "all_serviceable" | "local_only" | "pickup_only";

export type DeliveryZoneType = "local" | "regional";

export type DeliveryPricingSource =
  | "pickup"
  | "area_rate"
  | "area_free_threshold"
  | "product_override"
  | "custom_order_override";

export type OrderDeliveryStatus =
  | "pending_dispatch"
  | "assigned"
  | "dispatched"
  | "out_for_delivery"
  | "delivered"
  | "failed_attempt"
  | "returned_to_store"
  | "awaiting_pickup_prep"
  | "ready_for_pickup"
  | "picked_up"
  | "cancelled";

export type DispatchMode =
  | "porter"
  | "showroom_vehicle"
  | "local_courier"
  | "customer_pickup";

export interface DeliverySettingsRecord {
  storePickupEnabled: boolean;
  storePickupLabel: string;
  storePickupAddress: string;
  storePickupInstructions: string;
  unlistedPincodePolicy: "block" | "contact_required";
  unlistedPincodeMessage: string;
  updatedAt?: string;
}

export interface DeliveryPincodeRecord {
  id: string;
  zoneId: string;
  pincode: string;
  areaLabel: string | null;
  isActive: boolean;
  createdAt?: string;
}

export interface DeliveryZoneRecord {
  id: string;
  name: string;
  zoneType: DeliveryZoneType;
  deliveryFee: number;
  freeDeliveryThreshold: number | null;
  etaLabel: string;
  codAllowed: boolean;
  isActive: boolean;
  sortOrder: number;
  notes: string | null;
  pincodes: DeliveryPincodeRecord[];
}

export interface DeliveryCheckItemInput {
  productId: string;
  title: string;
  deliveryScope: DeliveryScope;
  customDeliveryFee: number | null;
  pickupEligible: boolean;
}

export interface DeliveryEvaluationResult {
  fulfillmentType: FulfillmentType;
  pincode: string | null;
  pincodeEntered: boolean;
  serviceable: boolean;
  zoneId: string | null;
  zoneName: string | null;
  zoneType: DeliveryZoneType | null;
  areaLabel: string | null;
  deliveryFee: number;
  pricingSource: DeliveryPricingSource;
  pricingLabel: string;
  freeDeliveryThreshold: number | null;
  etaLabel: string | null;
  codAllowed: boolean;
  blockingReason: string | null;
  statusMessage: string;
  storePickupEnabled: boolean;
  storePickupLabel: string;
  storePickupAddress: string;
  storePickupInstructions: string;
}

export const DEFAULT_DELIVERY_SETTINGS: DeliverySettingsRecord = {
  storePickupEnabled: true,
  storePickupLabel: "Free Showroom Pickup — Gonal, Sakoli",
  storePickupAddress: "Gonal Showroom, Sakoli (near Bhandara), Maharashtra",
  storePickupInstructions:
    "Bring your order reference number and registered mobile number when collecting from our Sakoli showroom.",
  unlistedPincodePolicy: "block",
  unlistedPincodeMessage:
    "Delivery to this PIN code is not configured yet. Please contact our Sakoli showroom for a Porter delivery quote or choose Free Showroom Pickup.",
};

export const deliverySettingsSchema = z.object({
  storePickupEnabled: z.boolean(),
  storePickupLabel: z
    .string()
    .trim()
    .min(3, "Pickup label must be at least 3 characters.")
    .max(120),
  storePickupAddress: z
    .string()
    .trim()
    .min(5, "Showroom pickup address is required.")
    .max(240),
  storePickupInstructions: z.string().trim().max(400).default(""),
  unlistedPincodePolicy: z.enum(["block", "contact_required"]).default("block"),
  unlistedPincodeMessage: z
    .string()
    .trim()
    .min(10, "Provide a helpful message for unconfigured PIN codes.")
    .max(400),
});

export const deliveryZoneSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, "Area name is required.").max(80),
  zoneType: z.enum(["local", "regional"]).default("local"),
  deliveryFee: z.coerce
    .number()
    .min(0, "Delivery charge cannot be negative.")
    .max(100000),
  freeDeliveryThreshold: z
    .union([z.literal(""), z.null(), z.coerce.number().min(0).max(10000000)])
    .transform((v) => (v === "" || v === null ? null : Number(v))),
  etaLabel: z.string().trim().min(2, "ETA label is required.").max(80),
  codAllowed: z.boolean().default(true),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  notes: z
    .string()
    .trim()
    .max(300)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const DELIVERY_STATUS_META: Record<
  OrderDeliveryStatus,
  {
    label: string;
    variant: "primary" | "info" | "warning" | "success" | "danger" | "subtle";
  }
> = {
  pending_dispatch: { label: "Awaiting Dispatch", variant: "info" },
  assigned: { label: "Assigned for Dispatch", variant: "primary" },
  dispatched: { label: "Dispatched", variant: "info" },
  out_for_delivery: { label: "Out for Delivery", variant: "warning" },
  delivered: { label: "Delivered", variant: "success" },
  failed_attempt: { label: "Delivery Failed", variant: "danger" },
  returned_to_store: { label: "Returned to Showroom", variant: "subtle" },
  awaiting_pickup_prep: { label: "Preparing for Pickup", variant: "info" },
  ready_for_pickup: { label: "Ready for Collection", variant: "warning" },
  picked_up: { label: "Collected at Showroom", variant: "success" },
  cancelled: { label: "Cancelled", variant: "danger" },
};

export const DELIVERY_FULFILLMENT_STATUSES: readonly OrderDeliveryStatus[] = [
  "pending_dispatch",
  "assigned",
  "dispatched",
  "out_for_delivery",
  "delivered",
  "failed_attempt",
  "returned_to_store",
];

export const PICKUP_FULFILLMENT_STATUSES: readonly OrderDeliveryStatus[] = [
  "awaiting_pickup_prep",
  "ready_for_pickup",
  "picked_up",
];

export const DISPATCH_MODE_LABELS: Record<DispatchMode, string> = {
  porter: "Porter Transport",
  showroom_vehicle: "Showroom Vehicle",
  local_courier: "Local Courier",
  customer_pickup: "Customer Showroom Pickup",
};

export const DELIVERY_PRICING_SOURCE_LABELS: Record<
  DeliveryPricingSource,
  string
> = {
  pickup: "Free Showroom Pickup",
  area_rate: "Area Porter Rate",
  area_free_threshold: "Free Delivery Threshold Met",
  product_override: "Product-Specific Rate",
  custom_order_override: "Custom Porter Quote Override",
};
