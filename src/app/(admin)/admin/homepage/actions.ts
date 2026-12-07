"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { assertAdminActionRole, recordAuditLog } from "@/lib/auth/admin";
import { uploadValidatedImage } from "@/lib/storage/upload";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { HOMEPAGE_CACHE_TAG } from "@/lib/homepage/server";
import { publishHomepagePayloadSchema } from "@/lib/homepage/types";
import { STORE_BRANDING_CACHE_TAG } from "@/lib/theme/server";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface HomepageActionResult {
  ok: boolean;
  message: string;
}

const brandingSchema = z.object({
  storeName: z
    .string()
    .trim()
    .min(2, "Store name must be at least 2 characters.")
    .max(80),
  storeDescription: z
    .string()
    .trim()
    .max(400)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  logoLightUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  logoDarkUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  contactPhone: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  contactWhatsApp: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  contactEmail: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  storeAddress: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  storeHours: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export async function uploadHomepageBannerAction(
  formData: FormData
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  try {
    await assertAdminActionRole(["owner", "manager"]);
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return { ok: false, error: "Please select an image file to upload." };
    }
    const result = await uploadValidatedImage({
      file,
      bucket: "banners",
      folder: "homepage",
    });
    if (!result.ok) return result;
    return { ok: true, url: result.publicUrl };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Banner upload failed.",
    };
  }
}

export async function uploadBrandingLogoAction(
  formData: FormData
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  try {
    await assertAdminActionRole(["owner", "manager"]);
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return { ok: false, error: "Please select a logo image to upload." };
    }
    const result = await uploadValidatedImage({
      file,
      bucket: "store-branding",
      folder: "logos",
    });
    if (!result.ok) return result;
    return { ok: true, url: result.publicUrl };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Logo upload failed.",
    };
  }
}

/**
 * Publishes the complete ordered list of Homepage CMS sections to `public.homepage_sections`
 * under the authenticated Owner/Manager's RLS JWT (`is_owner_or_manager()`).
 * Invalidates cache immediately so live `/` updates instantaneously.
 */
export async function publishHomepageSectionsAction(
  rawJson: string
): Promise<HomepageActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);

    let rawObj: unknown;
    try {
      rawObj = JSON.parse(rawJson);
    } catch {
      return { ok: false, message: "Invalid homepage payload." };
    }

    const parsed = publishHomepagePayloadSchema.safeParse(rawObj);
    if (!parsed.success) {
      return {
        ok: false,
        message:
          parsed.error.issues[0]?.message ?? "Check your homepage section configuration.",
      };
    }

    // Deduplicate section keys defensively
    const seenKeys = new Set<string>();
    const normalizedSections = parsed.data.sections.map((s, idx) => {
      let key = s.sectionKey.toLowerCase();
      while (seenKeys.has(key)) {
        key = `${key}-${idx + 1}`;
      }
      seenKeys.add(key);
      return {
        ...s,
        sectionKey: key,
        sortOrder: idx + 1,
      };
    });

    const supabase = await createSupabaseServerClient();

    const { data: existingRows, error: fetchError } = await supabase
      .from("homepage_sections")
      .select("id, section_key");

    if (fetchError) {
      return {
        ok: false,
        message: `Could not read existing sections: ${fetchError.message}`,
      };
    }

    const existingList = existingRows ?? [];
    const incomingIds = new Set(
      normalizedSections
        .map((s) => s.id)
        .filter((id) => UUID_REGEX.test(id))
    );
    const incomingKeys = new Set(normalizedSections.map((s) => s.sectionKey));

    // Delete sections removed by the admin
    const toDeleteIds = existingList
      .filter(
        (row) => !incomingIds.has(row.id) && !incomingKeys.has(row.section_key)
      )
      .map((row) => row.id);

    if (toDeleteIds.length > 0) {
      const { error: delError } = await supabase
        .from("homepage_sections")
        .delete()
        .in("id", toDeleteIds);

      if (delError) {
        return {
          ok: false,
          message: `Failed to remove deleted sections: ${delError.message}`,
        };
      }
    }

    // Upsert each section cleanly on `section_key` (preserves existing UUIDs where matched)
    const upsertRows = normalizedSections.map((s) => ({
      section_key: s.sectionKey,
      title: s.title,
      sort_order: s.sortOrder,
      is_visible: s.isVisible,
      config: s.config,
    }));

    const { error: upsertError } = await supabase
      .from("homepage_sections")
      .upsert(upsertRows, { onConflict: "section_key" });

    if (upsertError) {
      return {
        ok: false,
        message: `Failed to publish homepage sections: ${upsertError.message}`,
      };
    }

    await recordAuditLog(
      {
        actorId: admin.userId,
        actorEmail: admin.email,
        action: "homepage.publish",
        entityType: "homepage_sections",
        entityId: "storefront",
        afterData: {
          sectionCount: normalizedSections.length,
          visibleCount: normalizedSections.filter((s) => s.isVisible).length,
          keys: normalizedSections.map((s) => s.sectionKey),
        },
      },
      supabase
    );

    revalidateTag(HOMEPAGE_CACHE_TAG);
    revalidatePath("/");
    revalidatePath("/admin/homepage");

    return {
      ok: true,
      message: `Published ${normalizedSections.length} homepage sections to the live storefront.`,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : "Could not publish homepage changes.",
    };
  }
}

export async function saveStoreBrandingAction(
  formData: FormData
): Promise<HomepageActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);

    const parsed = brandingSchema.safeParse({
      storeName: formData.get("storeName") ?? "",
      storeDescription: formData.get("storeDescription") ?? "",
      logoLightUrl: formData.get("logoLightUrl") ?? "",
      logoDarkUrl: formData.get("logoDarkUrl") ?? "",
      contactPhone: formData.get("contactPhone") ?? "",
      contactWhatsApp: formData.get("contactWhatsApp") ?? "",
      contactEmail: formData.get("contactEmail") ?? "",
      storeAddress: formData.get("storeAddress") ?? "",
      storeHours: formData.get("storeHours") ?? "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        message:
          parsed.error.issues[0]?.message ?? "Check your store branding fields.",
      };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("store_settings")
      .update({
        store_name: parsed.data.storeName,
        store_description: parsed.data.storeDescription,
        logo_light_url: parsed.data.logoLightUrl,
        logo_dark_url: parsed.data.logoDarkUrl,
        contact_phone: parsed.data.contactPhone,
        whatsapp_number: parsed.data.contactWhatsApp,
        contact_email: parsed.data.contactEmail,
        showroom_address: parsed.data.storeAddress,
        opening_hours: parsed.data.storeHours,
      })
      .eq("id", 1);

    if (error) {
      return {
        ok: false,
        message: `Could not save store branding: ${error.message}`,
      };
    }

    await recordAuditLog(
      {
        actorId: admin.userId,
        actorEmail: admin.email,
        action: "store_settings.branding_update",
        entityType: "store_settings",
        entityId: "1",
        afterData: { storeName: parsed.data.storeName },
      },
      supabase
    );

    revalidateTag(STORE_BRANDING_CACHE_TAG);
    revalidatePath("/", "layout");
    revalidatePath("/admin/homepage");

    return {
      ok: true,
      message: "Store branding & showroom contact info saved live.",
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "Could not save store branding.",
    };
  }
}
