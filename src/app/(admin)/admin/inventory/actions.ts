"use server";

import { after } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { assertAdminActionRole, recordAuditLog } from "@/lib/auth/admin";
import { CATALOG_CACHE_TAGS } from "@/lib/catalog/server";
import { checkAndEmitInventoryAlerts } from "@/lib/notifications/service";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

export interface InventoryActionResult {
  ok: boolean;
  message: string;
}

const inStoreSaleSchema = z.object({
  productId: z.string().uuid("Select a valid product."),
  quantity: z.coerce
    .number()
    .int()
    .min(1, "Quantity must be at least 1.")
    .max(100, "Maximum 100 units per sale entry."),
  saleAmount: z
    .union([z.literal(""), z.null(), z.coerce.number().min(0).max(50000000)])
    .transform((v) => (v === "" || v === null ? null : Number(v))),
  customerName: z.string().trim().max(100).optional(),
  invoiceRef: z.string().trim().max(80).optional(),
  note: z.string().trim().max(300).optional(),
});

const adjustStockSchema = z.object({
  productId: z.string().uuid("Select a valid product."),
  mode: z.enum(["delta", "set"]),
  value: z.coerce.number().int().min(-1000).max(10000),
  reason: z.enum([
    "supplier_restock",
    "audit_recount",
    "damaged",
    "return_restock",
    "manual_adjustment",
  ]),
  note: z.string().trim().max(300).optional(),
  lowStockThreshold: z
    .union([z.literal(""), z.null(), z.coerce.number().int().min(0).max(999)])
    .optional()
    .transform((v) =>
      v === "" || v === null || v === undefined ? null : Number(v)
    ),
});

function revalidateInventoryViews() {
  revalidateTag(CATALOG_CACHE_TAGS.products);
  revalidatePath("/", "layout");
  revalidatePath("/products");
  revalidatePath("/admin");
  revalidatePath("/admin/inventory");
  revalidatePath("/admin/products");
}

/**
 * Records a physical showroom (offline) sale atomically:
 * - Deducts online stock immediately via `FOR UPDATE` lock
 * - Logs `in_store_sales` (sale amount does NOT alter permanent catalogue price)
 * - Logs `inventory_movements` (`reason = 'in_store_sale'`)
 * Accessible to `owner`, `manager`, and showroom `staff`.
 */
export async function recordInStoreSaleAction(
  formData: FormData
): Promise<InventoryActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager", "staff"]);

    const parsed = inStoreSaleSchema.safeParse({
      productId: formData.get("productId") ?? "",
      quantity: formData.get("quantity") ?? 1,
      saleAmount: formData.get("saleAmount")?.toString().trim() ?? "",
      customerName: formData.get("customerName")?.toString() ?? "",
      invoiceRef: formData.get("invoiceRef")?.toString() ?? "",
      note: formData.get("note")?.toString() ?? "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        message:
          parsed.error.issues[0]?.message ?? "Check your in-store sale entry.",
      };
    }

    const serviceClient = createSupabaseServiceClient();
    const { data, error } = await serviceClient.rpc(
      "record_in_store_sale_atomic",
      {
        p_product_id: parsed.data.productId,
        p_quantity: parsed.data.quantity,
        p_sale_amount: parsed.data.saleAmount,
        p_actor_id: admin.userId,
        p_actor_email: admin.email,
        p_customer_name: parsed.data.customerName || null,
        p_invoice_ref: parsed.data.invoiceRef || null,
        p_note: parsed.data.note || null,
      }
    );

    if (error) {
      return {
        ok: false,
        message: error.message.replace(
          /^(INVALID_QUANTITY|PRODUCT_NOT_FOUND|INSUFFICIENT_STOCK):\s*/i,
          ""
        ),
      };
    }

    const res = data as {
      sale_id?: string;
      stock_before?: number;
      stock_after?: number;
      sale_amount?: number;
    } | null;

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "inventory.in_store_sale",
      entityType: "in_store_sale",
      entityId: res?.sale_id ?? parsed.data.productId,
      beforeData: { stock_qty: res?.stock_before ?? null },
      afterData: {
        product_id: parsed.data.productId,
        quantity: parsed.data.quantity,
        sale_amount: res?.sale_amount ?? parsed.data.saleAmount,
        stock_qty: res?.stock_after ?? null,
        invoice_ref: parsed.data.invoiceRef || null,
      },
    });

    revalidateInventoryViews();
    revalidatePath("/admin/notifications");

    const soldProductId = parsed.data.productId;
    after(async () => {
      await checkAndEmitInventoryAlerts([soldProductId]);
    });

    return {
      ok: true,
      message: `In-store sale recorded (−${parsed.data.quantity} unit${parsed.data.quantity === 1 ? "" : "s"}). Online stock is now ${res?.stock_after ?? "updated"}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "Could not record in-store sale.",
    };
  }
}

/**
 * Atomic manual stock adjustment (relative delta or physical recount).
 * Accessible to `owner`, `manager`, and `staff` (low-stock threshold edits restricted to owner/manager).
 */
export async function adjustInventoryAction(
  formData: FormData
): Promise<InventoryActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager", "staff"]);
    const isOwnerOrManager = admin.roles.some(
      (r) => r === "owner" || r === "manager"
    );

    const parsed = adjustStockSchema.safeParse({
      productId: formData.get("productId") ?? "",
      mode: formData.get("mode") ?? "delta",
      value: formData.get("value") ?? 0,
      reason: formData.get("reason") ?? "manual_adjustment",
      note: formData.get("note")?.toString() ?? "",
      lowStockThreshold: isOwnerOrManager
        ? formData.get("lowStockThreshold")?.toString().trim() ?? ""
        : null,
    });

    if (!parsed.success) {
      return {
        ok: false,
        message:
          parsed.error.issues[0]?.message ?? "Invalid stock adjustment values.",
      };
    }

    if (parsed.data.mode === "delta" && parsed.data.value === 0 && parsed.data.lowStockThreshold === null) {
      return { ok: false, message: "Enter a non-zero quantity change." };
    }

    const serviceClient = createSupabaseServiceClient();
    const { data, error } = await serviceClient.rpc("adjust_inventory_atomic", {
      p_product_id: parsed.data.productId,
      p_mode: parsed.data.mode,
      p_value: parsed.data.value,
      p_reason: parsed.data.reason,
      p_actor_id: admin.userId,
      p_note: parsed.data.note || null,
      p_low_stock_threshold: parsed.data.lowStockThreshold,
    });

    if (error) {
      return {
        ok: false,
        message: error.message.replace(
          /^(PRODUCT_NOT_FOUND|INVALID_MODE|INSUFFICIENT_STOCK):\s*/i,
          ""
        ),
      };
    }

    const res = data as {
      stock_before?: number;
      stock_after?: number;
      delta?: number;
    } | null;

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "inventory.adjusted",
      entityType: "inventory",
      entityId: parsed.data.productId,
      beforeData: { stock_qty: res?.stock_before ?? null },
      afterData: {
        stock_qty: res?.stock_after ?? null,
        delta: res?.delta ?? null,
        reason: parsed.data.reason,
        note: parsed.data.note || null,
      },
    });

    revalidateInventoryViews();
    revalidatePath("/admin/notifications");

    const adjustedProductId = parsed.data.productId;
    after(async () => {
      await checkAndEmitInventoryAlerts([adjustedProductId]);
    });

    return {
      ok: true,
      message: `Stock updated: ${res?.stock_before ?? "?"} → ${res?.stock_after ?? "?"} units.`,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "Could not adjust inventory.",
    };
  }
}
