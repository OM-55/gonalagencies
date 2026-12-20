"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { assertAdminActionRole, recordAuditLog } from "@/lib/auth/admin";
import { CATALOG_CACHE_TAGS } from "@/lib/catalog/server";
import { upsertSeoRedirect } from "@/lib/seo/redirects";
import { slugify, uploadValidatedImage } from "@/lib/storage/upload";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const categorySchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, "Category name is required.").max(80),
  slug: z.string().trim().optional(),
  tagline: z.string().trim().max(160).optional().nullable(),
  description: z.string().trim().max(1000).optional().nullable(),
  imageUrl: z.string().trim().optional().nullable(),
  seoTitle: z.string().trim().max(120).optional().nullable(),
  seoDescription: z.string().trim().max(240).optional().nullable(),
  ogImageUrl: z.string().trim().max(500).optional().nullable(),
  iconKey: z
    .enum([
      "refrigerator",
      "washing-machine",
      "air-conditioner",
      "television",
      "ceiling-fan",
      "table-fan",
      "air-cooler",
      "appliance",
    ])
    .default("appliance"),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
});

export interface AdminMutationResult {
  ok: boolean;
  error?: string;
  message?: string;
}

function revalidateCategoryViews() {
  revalidateTag(CATALOG_CACHE_TAGS.categories);
  revalidatePath("/", "layout");
  revalidatePath("/products");
  revalidatePath("/sitemap.xml");
  revalidatePath("/admin");
  revalidatePath("/admin/categories");
  revalidatePath("/admin/subcategories");
  revalidatePath("/admin/products");
}

export async function upsertCategoryAction(
  formData: FormData
): Promise<AdminMutationResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);

    const idRaw = formData.get("id")?.toString().trim() || undefined;
    const rawName = formData.get("name")?.toString() ?? "";
    const rawSlug = formData.get("slug")?.toString() ?? "";
    const resolvedSlug = slugify(rawSlug || rawName);

    if (!resolvedSlug) {
      return { ok: false, error: "Could not derive a valid URL slug." };
    }

    let imageUrl = formData.get("imageUrl")?.toString().trim() || null;
    const file = formData.get("imageFile");
    if (file instanceof File && file.size > 0) {
      const uploaded = await uploadValidatedImage({
        file,
        bucket: "banners",
        folder: "categories",
      });
      if (!uploaded.ok) {
        return { ok: false, error: uploaded.error };
      }
      imageUrl = uploaded.publicUrl;
    }

    const parsed = categorySchema.safeParse({
      id: idRaw,
      name: rawName,
      slug: resolvedSlug,
      tagline: formData.get("tagline")?.toString() || null,
      description: formData.get("description")?.toString() || null,
      imageUrl,
      seoTitle: formData.get("seoTitle")?.toString() || null,
      seoDescription: formData.get("seoDescription")?.toString() || null,
      ogImageUrl: formData.get("ogImageUrl")?.toString() || null,
      iconKey: formData.get("iconKey")?.toString() || "appliance",
      sortOrder: formData.get("sortOrder") ?? 0,
      isActive: formData.get("isActive") === "true",
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid category data.",
      };
    }

    const payload = {
      name: parsed.data.name,
      slug: resolvedSlug,
      tagline: parsed.data.tagline || null,
      description: parsed.data.description || null,
      image_url: parsed.data.imageUrl || null,
      seo_title: parsed.data.seoTitle || null,
      seo_description: parsed.data.seoDescription || null,
      og_image_url: parsed.data.ogImageUrl || null,
      icon_key: parsed.data.iconKey,
      sort_order: parsed.data.sortOrder,
      is_active: parsed.data.isActive,
    };

    const supabase = await createSupabaseServerClient();

    if (parsed.data.id) {
      const { data: prevCat } = await supabase
        .from("categories")
        .select("slug")
        .eq("id", parsed.data.id)
        .maybeSingle();

      const { error } = await supabase
        .from("categories")
        .update(payload)
        .eq("id", parsed.data.id);

      if (error) {
        return {
          ok: false,
          error:
            error.code === "23505"
              ? "Another category already uses this slug."
              : error.message,
        };
      }

      if (prevCat?.slug && prevCat.slug !== resolvedSlug) {
        await upsertSeoRedirect({
          oldPath: `/categories/${prevCat.slug}`,
          newPath: `/categories/${resolvedSlug}`,
          entityType: "category",
        });
      }

      await recordAuditLog({
        actorId: admin.userId,
        actorEmail: admin.email,
        action: "category.update",
        entityType: "category",
        entityId: parsed.data.id,
        afterData: payload,
      });

      revalidateCategoryViews();
      return { ok: true, message: `Updated category "${payload.name}".` };
    }

    const { data, error } = await supabase
      .from("categories")
      .insert(payload)
      .select("id")
      .single();

    if (error) {
      return {
        ok: false,
        error:
          error.code === "23505"
            ? "A category with this slug already exists."
            : error.message,
      };
    }

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "category.create",
      entityType: "category",
      entityId: data.id,
      afterData: payload,
    });

    revalidateCategoryViews();
    return { ok: true, message: `Created category "${payload.name}".` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to save category.",
    };
  }
}

export async function toggleCategoryActiveAction(
  id: string,
  nextActive: boolean
): Promise<AdminMutationResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    const supabase = await createSupabaseServerClient();

    const { error } = await supabase
      .from("categories")
      .update({ is_active: nextActive })
      .eq("id", id);

    if (error) return { ok: false, error: error.message };

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: nextActive ? "category.enable" : "category.disable",
      entityType: "category",
      entityId: id,
    });

    revalidateCategoryViews();
    return {
      ok: true,
      message: nextActive ? "Category enabled." : "Category disabled.",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not update category.",
    };
  }
}

export async function deleteCategoryAction(
  id: string
): Promise<AdminMutationResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    const supabase = await createSupabaseServerClient();

    // Explicit dependency check before delete (in addition to DB ON DELETE RESTRICT)
    const [{ count: productCount }, { count: subCount }] = await Promise.all([
      supabase
        .from("products")
        .select("*", { count: "exact", head: true })
        .eq("category_id", id),
      supabase
        .from("subcategories")
        .select("*", { count: "exact", head: true })
        .eq("category_id", id),
    ]);

    if ((productCount ?? 0) > 0) {
      return {
        ok: false,
        error: `Cannot delete: ${productCount} product(s) still belong to this category. Reassign or archive them first.`,
      };
    }

    if ((subCount ?? 0) > 0) {
      return {
        ok: false,
        error: `Cannot delete: ${subCount} subcategory(s) belong to this category. Remove or reassign them first.`,
      };
    }

    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) {
      return {
        ok: false,
        error:
          error.code === "23503"
            ? "Cannot delete category because products or subcategories depend on it."
            : error.message,
      };
    }

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "category.delete",
      entityType: "category",
      entityId: id,
    });

    revalidateCategoryViews();
    return { ok: true, message: "Category deleted." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to delete category.",
    };
  }
}
