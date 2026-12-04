"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { assertAdminActionRole, recordAuditLog } from "@/lib/auth/admin";
import { CATALOG_CACHE_TAGS } from "@/lib/catalog/server";
import { slugify, uploadValidatedImage } from "@/lib/storage/upload";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AdminMutationResult } from "@/app/(admin)/admin/categories/actions";

const brandSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, "Brand name is required.").max(80),
  monogram: z.string().trim().min(1).max(4),
  categoryFocus: z.string().trim().max(120).optional().nullable(),
  logoUrl: z.string().trim().optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
});

function revalidateBrandViews() {
  revalidateTag(CATALOG_CACHE_TAGS.brands);
  revalidatePath("/", "layout");
  revalidatePath("/products");
  revalidatePath("/admin");
  revalidatePath("/admin/brands");
  revalidatePath("/admin/products");
}

export async function upsertBrandAction(
  formData: FormData
): Promise<AdminMutationResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);

    const idRaw = formData.get("id")?.toString().trim() || undefined;
    const rawName = formData.get("name")?.toString() ?? "";
    const rawSlug = formData.get("slug")?.toString() ?? "";
    const resolvedSlug = slugify(rawSlug || rawName);

    if (!resolvedSlug) {
      return { ok: false, error: "Could not derive a valid brand slug." };
    }

    let logoUrl = formData.get("logoUrl")?.toString().trim() || null;
    const file = formData.get("logoFile");
    if (file instanceof File && file.size > 0) {
      const uploaded = await uploadValidatedImage({
        file,
        bucket: "store-branding",
        folder: "brands",
      });
      if (!uploaded.ok) {
        return { ok: false, error: uploaded.error };
      }
      logoUrl = uploaded.publicUrl;
    }

    const monogramRaw =
      formData.get("monogram")?.toString().trim() ||
      rawName.replace(/[^a-zA-Z0-9]/g, "").slice(0, 2).toUpperCase() ||
      "BR";

    const parsed = brandSchema.safeParse({
      id: idRaw,
      name: rawName,
      monogram: monogramRaw.toUpperCase(),
      categoryFocus: formData.get("categoryFocus")?.toString() || null,
      logoUrl,
      sortOrder: formData.get("sortOrder") ?? 0,
      isActive: formData.get("isActive") === "true",
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid brand details.",
      };
    }

    const payload = {
      name: parsed.data.name,
      slug: resolvedSlug,
      monogram: parsed.data.monogram,
      category_focus: parsed.data.categoryFocus || null,
      logo_url: parsed.data.logoUrl || null,
      sort_order: parsed.data.sortOrder,
      is_active: parsed.data.isActive,
    };

    const supabase = await createSupabaseServerClient();

    if (parsed.data.id) {
      const { error } = await supabase
        .from("brands")
        .update(payload)
        .eq("id", parsed.data.id);

      if (error) {
        return {
          ok: false,
          error:
            error.code === "23505"
              ? "Another brand already uses this slug."
              : error.message,
        };
      }

      await recordAuditLog({
        actorId: admin.userId,
        actorEmail: admin.email,
        action: "brand.update",
        entityType: "brand",
        entityId: parsed.data.id,
        afterData: payload,
      });

      revalidateBrandViews();
      return { ok: true, message: `Updated brand "${payload.name}".` };
    }

    const { data, error } = await supabase
      .from("brands")
      .insert(payload)
      .select("id")
      .single();

    if (error) {
      return {
        ok: false,
        error:
          error.code === "23505"
            ? "A brand with this slug already exists."
            : error.message,
      };
    }

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "brand.create",
      entityType: "brand",
      entityId: data.id,
      afterData: payload,
    });

    revalidateBrandViews();
    return { ok: true, message: `Created brand "${payload.name}".` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to save brand.",
    };
  }
}

export async function deleteBrandAction(
  id: string
): Promise<AdminMutationResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    const supabase = await createSupabaseServerClient();

    const { count } = await supabase
      .from("products")
      .select("*", { count: "exact", head: true })
      .eq("brand_id", id);

    if ((count ?? 0) > 0) {
      return {
        ok: false,
        error: `Cannot delete: ${count} product(s) still reference this brand. Reassign them first.`,
      };
    }

    const { error } = await supabase.from("brands").delete().eq("id", id);
    if (error) return { ok: false, error: error.message };

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "brand.delete",
      entityType: "brand",
      entityId: id,
    });

    revalidateBrandViews();
    return { ok: true, message: "Brand deleted." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to delete brand.",
    };
  }
}
