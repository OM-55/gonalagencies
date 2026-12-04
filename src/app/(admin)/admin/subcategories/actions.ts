"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { assertAdminActionRole, recordAuditLog } from "@/lib/auth/admin";
import { CATALOG_CACHE_TAGS } from "@/lib/catalog/server";
import { slugify } from "@/lib/storage/upload";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AdminMutationResult } from "@/app/(admin)/admin/categories/actions";

const subcategorySchema = z.object({
  id: z.string().uuid().optional(),
  categoryId: z.string().uuid("Select a parent category."),
  name: z.string().trim().min(2, "Subcategory name is required.").max(80),
  description: z.string().trim().max(500).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
});

function revalidateSubcategoryViews() {
  revalidateTag(CATALOG_CACHE_TAGS.categories);
  revalidatePath("/", "layout");
  revalidatePath("/admin");
  revalidatePath("/admin/categories");
  revalidatePath("/admin/subcategories");
  revalidatePath("/admin/products");
}

export async function upsertSubcategoryAction(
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

    const parsed = subcategorySchema.safeParse({
      id: idRaw,
      categoryId: formData.get("categoryId")?.toString() ?? "",
      name: rawName,
      description: formData.get("description")?.toString() || null,
      sortOrder: formData.get("sortOrder") ?? 0,
      isActive: formData.get("isActive") === "true",
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid subcategory data.",
      };
    }

    const payload = {
      category_id: parsed.data.categoryId,
      name: parsed.data.name,
      slug: resolvedSlug,
      description: parsed.data.description || null,
      sort_order: parsed.data.sortOrder,
      is_active: parsed.data.isActive,
    };

    const supabase = await createSupabaseServerClient();

    if (parsed.data.id) {
      const { error } = await supabase
        .from("subcategories")
        .update(payload)
        .eq("id", parsed.data.id);

      if (error) {
        return {
          ok: false,
          error:
            error.code === "23505"
              ? "Another subcategory already uses this slug."
              : error.message,
        };
      }

      await recordAuditLog({
        actorId: admin.userId,
        actorEmail: admin.email,
        action: "subcategory.update",
        entityType: "subcategory",
        entityId: parsed.data.id,
        afterData: payload,
      });

      revalidateSubcategoryViews();
      return { ok: true, message: `Updated subcategory "${payload.name}".` };
    }

    const { data, error } = await supabase
      .from("subcategories")
      .insert(payload)
      .select("id")
      .single();

    if (error) {
      return {
        ok: false,
        error:
          error.code === "23505"
            ? "A subcategory with this slug already exists."
            : error.message,
      };
    }

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "subcategory.create",
      entityType: "subcategory",
      entityId: data.id,
      afterData: payload,
    });

    revalidateSubcategoryViews();
    return { ok: true, message: `Created subcategory "${payload.name}".` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to save subcategory.",
    };
  }
}

export async function deleteSubcategoryAction(
  id: string
): Promise<AdminMutationResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    const supabase = await createSupabaseServerClient();

    const { count } = await supabase
      .from("products")
      .select("*", { count: "exact", head: true })
      .eq("subcategory_id", id);

    if ((count ?? 0) > 0) {
      return {
        ok: false,
        error: `Cannot delete: ${count} product(s) still reference this subcategory. Reassign them first.`,
      };
    }

    const { error } = await supabase
      .from("subcategories")
      .delete()
      .eq("id", id);
    if (error) return { ok: false, error: error.message };

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "subcategory.delete",
      entityType: "subcategory",
      entityId: id,
    });

    revalidateSubcategoryViews();
    return { ok: true, message: "Subcategory deleted." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to delete subcategory.",
    };
  }
}
