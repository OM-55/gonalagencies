"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { assertAdminActionRole, recordAuditLog } from "@/lib/auth/admin";
import { DELIVERY_CACHE_TAG } from "@/lib/delivery/server";
import {
  deliverySettingsSchema,
  deliveryZoneSchema,
} from "@/lib/delivery/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface DeliveryActionResult {
  ok: boolean;
  message: string;
}

function revalidateDeliveryViews() {
  revalidateTag(DELIVERY_CACHE_TAG);
  revalidatePath("/admin/delivery");
  revalidatePath("/checkout");
  revalidatePath("/products");
}

export async function saveDeliverySettingsAction(
  formData: FormData
): Promise<DeliveryActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);

    const parsed = deliverySettingsSchema.safeParse({
      storePickupEnabled: formData.get("storePickupEnabled") === "true",
      storePickupLabel: formData.get("storePickupLabel") ?? "",
      storePickupAddress: formData.get("storePickupAddress") ?? "",
      storePickupInstructions: formData.get("storePickupInstructions") ?? "",
      unlistedPincodePolicy: formData.get("unlistedPincodePolicy") ?? "block",
      unlistedPincodeMessage: formData.get("unlistedPincodeMessage") ?? "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        message:
          parsed.error.issues[0]?.message ?? "Check your delivery settings.",
      };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("delivery_settings")
      .update({
        store_pickup_enabled: parsed.data.storePickupEnabled,
        store_pickup_label: parsed.data.storePickupLabel,
        store_pickup_address: parsed.data.storePickupAddress,
        store_pickup_instructions: parsed.data.storePickupInstructions,
        unlisted_pincode_policy: parsed.data.unlistedPincodePolicy,
        unlisted_pincode_message: parsed.data.unlistedPincodeMessage,
      })
      .eq("id", 1);

    if (error) {
      return {
        ok: false,
        message: `Could not save delivery settings: ${error.message}`,
      };
    }

    await recordAuditLog(
      {
        actorId: admin.userId,
        actorEmail: admin.email,
        action: "delivery_settings.updated",
        entityType: "delivery_settings",
        entityId: "1",
        afterData: parsed.data,
      },
      supabase
    );

    revalidateDeliveryViews();
    return { ok: true, message: "Showroom pickup & delivery settings saved." };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : "Could not save delivery settings.",
    };
  }
}

export async function upsertDeliveryZoneAction(
  formData: FormData
): Promise<DeliveryActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);

    const idRaw = formData.get("id")?.toString().trim() || undefined;
    const freeThresholdRaw =
      formData.get("freeDeliveryThreshold")?.toString().trim() ?? "";

    const parsed = deliveryZoneSchema.safeParse({
      id: idRaw,
      name: formData.get("name") ?? "",
      zoneType: formData.get("zoneType") ?? "local",
      deliveryFee: formData.get("deliveryFee") ?? 0,
      freeDeliveryThreshold: freeThresholdRaw === "" ? null : freeThresholdRaw,
      etaLabel: formData.get("etaLabel") ?? "1–3 days",
      codAllowed: formData.get("codAllowed") === "true",
      isActive: formData.get("isActive") === "true",
      sortOrder: formData.get("sortOrder") ?? 0,
      notes: formData.get("notes") ?? null,
    });

    if (!parsed.success) {
      return {
        ok: false,
        message:
          parsed.error.issues[0]?.message ?? "Check delivery area fields.",
      };
    }

    const supabase = await createSupabaseServerClient();
    const payload = {
      name: parsed.data.name,
      zone_type: parsed.data.zoneType,
      delivery_fee: parsed.data.deliveryFee,
      free_delivery_threshold: parsed.data.freeDeliveryThreshold,
      eta_label: parsed.data.etaLabel,
      cod_allowed: parsed.data.codAllowed,
      is_active: parsed.data.isActive,
      sort_order: parsed.data.sortOrder,
      notes: parsed.data.notes,
    };

    let entityId = parsed.data.id ?? "";
    if (parsed.data.id) {
      const { error } = await supabase
        .from("delivery_zones")
        .update(payload)
        .eq("id", parsed.data.id);

      if (error) {
        return {
          ok: false,
          message:
            error.code === "23505"
              ? "A delivery area with this name already exists."
              : `Could not update delivery area: ${error.message}`,
        };
      }
    } else {
      const { data, error } = await supabase
        .from("delivery_zones")
        .insert(payload)
        .select("id")
        .single();

      if (error || !data) {
        return {
          ok: false,
          message:
            error?.code === "23505"
              ? "A delivery area with this name already exists."
              : error?.message ?? "Could not create delivery area.",
        };
      }
      entityId = data.id;
    }

    await recordAuditLog(
      {
        actorId: admin.userId,
        actorEmail: admin.email,
        action: parsed.data.id
          ? "delivery_zone.updated"
          : "delivery_zone.created",
        entityType: "delivery_zone",
        entityId,
        afterData: payload,
      },
      supabase
    );

    revalidateDeliveryViews();
    return {
      ok: true,
      message: parsed.data.id
        ? `Updated delivery area "${parsed.data.name}".`
        : `Created delivery area "${parsed.data.name}". Add PIN codes below.`,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "Could not save delivery area.",
    };
  }
}

export async function toggleDeliveryZoneAction(
  zoneId: string,
  nextActive: boolean
): Promise<DeliveryActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    const validId = z.string().uuid().safeParse(zoneId);
    if (!validId.success) {
      return { ok: false, message: "Invalid delivery area ID." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("delivery_zones")
      .update({ is_active: nextActive })
      .eq("id", validId.data);

    if (error) {
      return {
        ok: false,
        message: `Could not update status: ${error.message}`,
      };
    }

    await recordAuditLog(
      {
        actorId: admin.userId,
        actorEmail: admin.email,
        action: "delivery_zone.toggled",
        entityType: "delivery_zone",
        entityId: validId.data,
        afterData: { is_active: nextActive },
      },
      supabase
    );

    revalidateDeliveryViews();
    return {
      ok: true,
      message: nextActive
        ? "Delivery area enabled."
        : "Delivery area disabled.",
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Could not toggle area.",
    };
  }
}

export async function deleteDeliveryZoneAction(
  zoneId: string
): Promise<DeliveryActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    const validId = z.string().uuid().safeParse(zoneId);
    if (!validId.success) {
      return { ok: false, message: "Invalid delivery area ID." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("delivery_zones")
      .delete()
      .eq("id", validId.data);

    if (error) {
      return {
        ok: false,
        message: `Could not delete delivery area: ${error.message}`,
      };
    }

    await recordAuditLog(
      {
        actorId: admin.userId,
        actorEmail: admin.email,
        action: "delivery_zone.deleted",
        entityType: "delivery_zone",
        entityId: validId.data,
      },
      supabase
    );

    revalidateDeliveryViews();
    return { ok: true, message: "Delivery area and its PIN codes removed." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Could not delete area.",
    };
  }
}

export async function bulkAddPincodesAction(
  formData: FormData
): Promise<DeliveryActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);

    const zoneIdRaw = formData.get("zoneId")?.toString().trim() ?? "";
    const rawPins = formData.get("pincodes")?.toString() ?? "";
    const areaLabel = formData.get("areaLabel")?.toString().trim() || null;

    if (!z.string().uuid().safeParse(zoneIdRaw).success) {
      return { ok: false, message: "Select a valid delivery area." };
    }

    // Parse comma, space, semicolon, or newline separated 6-digit PINs
    const tokens = rawPins
      .split(/[\s,;]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    if (tokens.length === 0) {
      return {
        ok: false,
        message: "Enter at least one 6-digit PIN code.",
      };
    }

    const invalid = tokens.filter((t) => !/^[0-9]{6}$/.test(t));
    if (invalid.length > 0) {
      return {
        ok: false,
        message: `Invalid PIN code(s): ${invalid.slice(0, 5).join(", ")}. Each PIN must be 6 digits.`,
      };
    }

    const uniquePins = Array.from(new Set(tokens)).slice(0, 100);
    const supabase = await createSupabaseServerClient();

    const { error } = await supabase.from("delivery_pincodes").upsert(
      uniquePins.map((pincode) => ({
        zone_id: zoneIdRaw,
        pincode,
        area_label: areaLabel,
        is_active: true,
      })),
      { onConflict: "pincode" }
    );

    if (error) {
      return {
        ok: false,
        message: `Could not save PIN codes: ${error.message}`,
      };
    }

    await recordAuditLog(
      {
        actorId: admin.userId,
        actorEmail: admin.email,
        action: "delivery_pincodes.added",
        entityType: "delivery_zone",
        entityId: zoneIdRaw,
        afterData: { count: uniquePins.length, pincodes: uniquePins },
      },
      supabase
    );

    revalidateDeliveryViews();
    return {
      ok: true,
      message: `Saved ${uniquePins.length} PIN code${uniquePins.length === 1 ? "" : "s"} to this delivery area.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Could not add PIN codes.",
    };
  }
}

export async function deletePincodeAction(
  pincodeId: string
): Promise<DeliveryActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    const validId = z.string().uuid().safeParse(pincodeId);
    if (!validId.success) {
      return { ok: false, message: "Invalid PIN record ID." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("delivery_pincodes")
      .delete()
      .eq("id", validId.data);

    if (error) {
      return {
        ok: false,
        message: `Could not remove PIN code: ${error.message}`,
      };
    }

    await recordAuditLog(
      {
        actorId: admin.userId,
        actorEmail: admin.email,
        action: "delivery_pincodes.deleted",
        entityType: "delivery_pincode",
        entityId: validId.data,
      },
      supabase
    );

    revalidateDeliveryViews();
    return { ok: true, message: "PIN code removed." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Could not remove PIN.",
    };
  }
}
