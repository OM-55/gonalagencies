"use server";

import { after } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { assertAdminActionRole, recordAuditLog } from "@/lib/auth/admin";
import { CATALOG_CACHE_TAGS } from "@/lib/catalog/server";
import { checkAndEmitInventoryAlerts } from "@/lib/notifications/service";
import { upsertSeoRedirect } from "@/lib/seo/redirects";
import { slugify, uploadValidatedImage } from "@/lib/storage/upload";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AdminMutationResult } from "@/app/(admin)/admin/categories/actions";

const specItemSchema = z.object({
  specGroup: z.string().trim().min(1).max(60).default("General"),
  specKey: z.string().trim().min(1).max(80),
  specValue: z.string().trim().min(1).max(160),
  isHighlight: z.boolean().default(false),
});

const imageItemSchema = z.object({
  url: z.string().trim().min(1),
  altText: z.string().trim().max(160).optional().default(""),
  isPrimary: z.boolean().default(false),
});

const productSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(2, "Product name is required.").max(180),
    slug: z.string().trim().min(2).max(120),
    brandId: z.string().uuid().optional().nullable(),
    brandNameSnapshot: z.string().trim().max(80).default(""),
    modelNumber: z.string().trim().max(80).optional().nullable(),
    sku: z.string().trim().min(2, "SKU is required.").max(80),
    categoryId: z.string().uuid("Select a category."),
    subcategoryId: z.string().uuid().optional().nullable(),
    sellingPrice: z.coerce.number().min(0, "Selling price cannot be negative."),
    mrp: z.coerce.number().min(0, "MRP cannot be negative."),
    costPrice: z
      .union([z.literal(""), z.null(), z.coerce.number().min(0, "Cost price cannot be negative.")])
      .optional()
      .transform((v) =>
        v === "" || v === null || v === undefined ? null : Number(v)
      ),
    stockQty: z.coerce.number().int().min(0, "Stock cannot be negative.").default(0),
    lowStockThreshold: z.coerce
      .number()
      .int()
      .min(0, "Low stock threshold cannot be negative.")
      .max(999)
      .default(3),
    shortDescription: z.string().trim().max(300).optional().nullable(),
    description: z.string().trim().max(4000).optional().nullable(),
    warrantySummary: z.string().trim().max(300).optional().nullable(),
    deliveryInfo: z.string().trim().max(300).optional().nullable(),
    installationInfo: z.string().trim().max(300).optional().nullable(),
    deliveryScope: z
      .enum(["all_serviceable", "local_only", "pickup_only"])
      .default("all_serviceable"),
    customDeliveryFee: z
      .union([z.literal(""), z.null(), z.coerce.number().min(0).max(100000)])
      .transform((v) => (v === "" || v === null ? null : Number(v))),
    pickupEligible: z.boolean().default(true),
    hsnCode: z.string().trim().max(20).optional().nullable(),
    gstRate: z
      .union([z.literal(""), z.null(), z.coerce.number().min(0).max(100)])
      .optional()
      .transform((v) =>
        v === "" || v === null || v === undefined ? null : Number(v)
      ),
    isReturnable: z.boolean().default(true),
    returnWindowDays: z
      .union([z.literal(""), z.null(), z.coerce.number().int().min(0).max(365)])
      .optional()
      .transform((v) =>
        v === "" || v === null || v === undefined ? null : Number(v)
      ),
    warrantyDurationMonths: z
      .union([z.literal(""), z.null(), z.coerce.number().int().min(0).max(240)])
      .optional()
      .transform((v) =>
        v === "" || v === null || v === undefined ? null : Number(v)
      ),
    warrantyType: z
      .enum(["none", "manufacturer", "seller", "manufacturer_and_seller"])
      .default("manufacturer"),
    warrantyProvider: z.string().trim().max(120).optional().nullable(),
    installationMode: z
      .enum(["not_required", "brand_authorized", "showroom_technician", "optional"])
      .default("not_required"),
    installationFee: z
      .union([z.literal(""), z.null(), z.coerce.number().min(0).max(50000)])
      .optional()
      .transform((v) =>
        v === "" || v === null || v === undefined ? null : Number(v)
      ),
    seoTitle: z.string().trim().max(120).optional().nullable(),
    seoDescription: z.string().trim().max(240).optional().nullable(),
    ogImageUrl: z.string().trim().max(500).optional().nullable(),
    status: z.enum(["draft", "published", "archived"]).default("draft"),
    isFeatured: z.boolean().default(false),
    isBestseller: z.boolean().default(false),
    isNewArrival: z.boolean().default(false),
    isClearance: z.boolean().default(false),
    images: z.array(imageItemSchema).default([]),
    specs: z.array(specItemSchema).default([]),
  })
  .refine((data) => data.mrp >= data.sellingPrice, {
    message: "MRP must be greater than or equal to Selling Price.",
    path: ["mrp"],
  });

function revalidateProductViews() {
  revalidateTag(CATALOG_CACHE_TAGS.products);
  revalidatePath("/", "layout");
  revalidatePath("/products");
  revalidatePath("/search");
  revalidatePath("/sitemap.xml");
  revalidatePath("/admin");
  revalidatePath("/admin/products");
}

export async function uploadProductImageAction(
  formData: FormData
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  try {
    await assertAdminActionRole(["owner", "manager"]);
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return { ok: false, error: "No image file provided." };
    }
    const result = await uploadValidatedImage({
      file,
      bucket: "product-images",
      folder: "catalog",
    });
    if (!result.ok) return result;
    return { ok: true, url: result.publicUrl };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Image upload failed.",
    };
  }
}

export async function upsertProductAction(
  formData: FormData
): Promise<AdminMutationResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);

    const idRaw = formData.get("id")?.toString().trim() || undefined;
    const rawName = formData.get("name")?.toString() ?? "";
    const rawSlug = formData.get("slug")?.toString() ?? "";
    const resolvedSlug = slugify(rawSlug || rawName);

    let parsedImages: unknown = [];
    let parsedSpecs: unknown = [];
    try {
      parsedImages = JSON.parse(formData.get("imagesJson")?.toString() || "[]");
      parsedSpecs = JSON.parse(formData.get("specsJson")?.toString() || "[]");
    } catch {
      return { ok: false, error: "Invalid image or specification payload." };
    }

    const brandIdRaw = formData.get("brandId")?.toString().trim() || null;
    const subcategoryIdRaw =
      formData.get("subcategoryId")?.toString().trim() || null;

    const parsed = productSchema.safeParse({
      id: idRaw,
      name: rawName,
      slug: resolvedSlug,
      brandId: brandIdRaw,
      brandNameSnapshot: formData.get("brandNameSnapshot")?.toString() ?? "",
      modelNumber: formData.get("modelNumber")?.toString() || null,
      sku: formData.get("sku")?.toString() ?? "",
      categoryId: formData.get("categoryId")?.toString() ?? "",
      subcategoryId: subcategoryIdRaw,
      sellingPrice: formData.get("sellingPrice"),
      mrp: formData.get("mrp"),
      costPrice: formData.get("costPrice")?.toString().trim() ?? "",
      stockQty: formData.get("stockQty") ?? 0,
      lowStockThreshold: formData.get("lowStockThreshold") ?? 3,
      shortDescription: formData.get("shortDescription")?.toString() || null,
      description: formData.get("description")?.toString() || null,
      warrantySummary: formData.get("warrantySummary")?.toString() || null,
      deliveryInfo: formData.get("deliveryInfo")?.toString() || null,
      installationInfo: formData.get("installationInfo")?.toString() || null,
      deliveryScope: formData.get("deliveryScope")?.toString() || "all_serviceable",
      customDeliveryFee:
        formData.get("customDeliveryFee")?.toString().trim() ?? "",
      pickupEligible: formData.get("pickupEligible") !== "false",
      hsnCode: formData.get("hsnCode")?.toString().trim() || null,
      gstRate: formData.get("gstRate")?.toString().trim() ?? "",
      isReturnable: formData.get("isReturnable") !== "false",
      returnWindowDays: formData.get("returnWindowDays")?.toString().trim() ?? "",
      warrantyDurationMonths:
        formData.get("warrantyDurationMonths")?.toString().trim() ?? "",
      warrantyType: formData.get("warrantyType")?.toString() || "manufacturer",
      warrantyProvider:
        formData.get("warrantyProvider")?.toString().trim() || null,
      installationMode:
        formData.get("installationMode")?.toString() || "not_required",
      installationFee: formData.get("installationFee")?.toString().trim() ?? "",
      seoTitle: formData.get("seoTitle")?.toString() || null,
      seoDescription: formData.get("seoDescription")?.toString() || null,
      ogImageUrl: formData.get("ogImageUrl")?.toString() || null,
      status: formData.get("status")?.toString() || "draft",
      isFeatured: formData.get("isFeatured") === "true",
      isBestseller: formData.get("isBestseller") === "true",
      isNewArrival: formData.get("isNewArrival") === "true",
      isClearance: formData.get("isClearance") === "true",
      images: parsedImages,
      specs: parsedSpecs,
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid product details.",
      };
    }

    const supabase = await createSupabaseServerClient();

    // Resolve brand snapshot from brands table if brandId is set
    let brandNameSnapshot = parsed.data.brandNameSnapshot;
    if (parsed.data.brandId) {
      const { data: brandRow } = await supabase
        .from("brands")
        .select("name")
        .eq("id", parsed.data.brandId)
        .maybeSingle();
      if (brandRow?.name) {
        brandNameSnapshot = brandRow.name;
      }
    }

    const productPayload = {
      name: parsed.data.name,
      slug: parsed.data.slug,
      brand_id: parsed.data.brandId,
      brand_name_snapshot: brandNameSnapshot,
      model_number: parsed.data.modelNumber || null,
      sku: parsed.data.sku.toUpperCase(),
      category_id: parsed.data.categoryId,
      subcategory_id: parsed.data.subcategoryId,
      selling_price: parsed.data.sellingPrice,
      mrp: parsed.data.mrp,
      cost_price: parsed.data.costPrice,
      short_description: parsed.data.shortDescription || null,
      description: parsed.data.description || null,
      warranty_summary: parsed.data.warrantySummary || null,
      delivery_info: parsed.data.deliveryInfo || null,
      installation_info: parsed.data.installationInfo || null,
      delivery_scope: parsed.data.deliveryScope,
      custom_delivery_fee: parsed.data.customDeliveryFee,
      pickup_eligible: parsed.data.pickupEligible,
      hsn_code: parsed.data.hsnCode || null,
      gst_rate: parsed.data.gstRate,
      is_returnable: parsed.data.isReturnable,
      return_window_days: parsed.data.returnWindowDays,
      warranty_duration_months: parsed.data.warrantyDurationMonths,
      warranty_type: parsed.data.warrantyType,
      warranty_provider: parsed.data.warrantyProvider || null,
      installation_mode: parsed.data.installationMode,
      installation_fee: parsed.data.installationFee,
      seo_title: parsed.data.seoTitle || null,
      seo_description: parsed.data.seoDescription || null,
      og_image_url: parsed.data.ogImageUrl || null,
      status: parsed.data.status,
      is_featured: parsed.data.isFeatured,
      is_bestseller: parsed.data.isBestseller,
      is_new_arrival: parsed.data.isNewArrival,
      is_clearance: parsed.data.isClearance,
    };

    let productId = parsed.data.id;

    if (productId) {
      const { data: prevRow } = await supabase
        .from("products")
        .select("slug")
        .eq("id", productId)
        .maybeSingle();

      const { error } = await supabase
        .from("products")
        .update(productPayload)
        .eq("id", productId);

      if (error) {
        return {
          ok: false,
          error:
            error.code === "23505"
              ? "Another product already uses this SKU or URL slug."
              : error.message,
        };
      }

      if (prevRow?.slug && prevRow.slug !== productPayload.slug) {
        await upsertSeoRedirect({
          oldPath: `/products/${prevRow.slug}`,
          newPath: `/products/${productPayload.slug}`,
          entityType: "product",
        });
      }
    } else {
      const { data, error } = await supabase
        .from("products")
        .insert(productPayload)
        .select("id")
        .single();

      if (error || !data) {
        return {
          ok: false,
          error:
            error?.code === "23505"
              ? "A product with this SKU or URL slug already exists."
              : error?.message ?? "Could not create product.",
        };
      }
      productId = data.id;
    }

    // Sync images
    const { error: delImgErr } = await supabase
      .from("product_images")
      .delete()
      .eq("product_id", productId);
    if (delImgErr) {
      return { ok: false, error: `Image sync failed: ${delImgErr.message}` };
    }
    if (parsed.data.images.length > 0) {
      const hasExplicitPrimary = parsed.data.images.some((i) => i.isPrimary);
      const { error: insImgErr } = await supabase.from("product_images").insert(
        parsed.data.images.map((img, idx) => ({
          product_id: productId,
          url: img.url,
          alt_text: img.altText || parsed.data.name,
          sort_order: idx,
          is_primary: hasExplicitPrimary ? img.isPrimary : idx === 0,
        }))
      );
      if (insImgErr) {
        return { ok: false, error: `Image save failed: ${insImgErr.message}` };
      }
    }

    // Sync specifications
    const { error: delSpecErr } = await supabase
      .from("product_specifications")
      .delete()
      .eq("product_id", productId);
    if (delSpecErr) {
      return { ok: false, error: `Spec sync failed: ${delSpecErr.message}` };
    }
    if (parsed.data.specs.length > 0) {
      const { error: insSpecErr } = await supabase
        .from("product_specifications")
        .insert(
          parsed.data.specs.map((spec, idx) => ({
            product_id: productId,
            spec_group: spec.specGroup,
            spec_key: spec.specKey,
            spec_value: spec.specValue,
            is_highlight: spec.isHighlight,
            sort_order: idx,
          }))
        );
      if (insSpecErr) {
        return { ok: false, error: `Spec save failed: ${insSpecErr.message}` };
      }
    }

    // Atomic inventory sync + movement audit (replaces non-atomic direct overwrite)
    const serviceClient = createSupabaseServiceClient();
    const { error: invRpcErr } = await serviceClient.rpc(
      "adjust_inventory_atomic",
      {
        p_product_id: productId,
        p_mode: "set",
        p_value: parsed.data.stockQty,
        p_reason: parsed.data.id ? "admin_stock_update" : "initial_stock",
        p_actor_id: admin.userId,
        p_note: parsed.data.id
          ? "Updated from Product Editor"
          : "Initial product stock",
        p_low_stock_threshold: parsed.data.lowStockThreshold,
      }
    );

    if (invRpcErr) {
      return {
        ok: false,
        error: `Inventory update failed: ${invRpcErr.message}`,
      };
    }

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: parsed.data.id ? "product.update" : "product.create",
      entityType: "product",
      entityId: productId,
      afterData: {
        name: productPayload.name,
        sku: productPayload.sku,
        status: productPayload.status,
        selling_price: productPayload.selling_price,
        stock_qty: parsed.data.stockQty,
      },
    });

    revalidateProductViews();
    revalidatePath("/admin/notifications");

    const savedProductId = productId;
    if (savedProductId) {
      after(async () => {
        await checkAndEmitInventoryAlerts([savedProductId]);
      });
    }

    return {
      ok: true,
      message: parsed.data.id
        ? `Updated "${productPayload.name}".`
        : `Created "${productPayload.name}".`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to save product.",
    };
  }
}

export async function duplicateProductAction(
  id: string
): Promise<AdminMutationResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    const supabase = await createSupabaseServerClient();

    const [{ data: source }, { data: imgs }, { data: specs }] =
      await Promise.all([
        supabase.from("products").select("*").eq("id", id).single(),
        supabase.from("product_images").select("*").eq("product_id", id),
        supabase
          .from("product_specifications")
          .select("*")
          .eq("product_id", id),
      ]);

    if (!source) {
      return { ok: false, error: "Source product not found." };
    }

    const suffix = Date.now().toString().slice(-5);
    const { data: created, error } = await supabase
      .from("products")
      .insert({
        name: `${source.name} (Copy)`,
        slug: `${source.slug}-copy-${suffix}`,
        brand_id: source.brand_id,
        brand_name_snapshot: source.brand_name_snapshot,
        model_number: source.model_number,
        sku: `${source.sku}-COPY-${suffix}`,
        category_id: source.category_id,
        subcategory_id: source.subcategory_id,
        selling_price: source.selling_price,
        mrp: source.mrp,
        short_description: source.short_description,
        description: source.description,
        warranty_summary: source.warranty_summary,
        delivery_info: source.delivery_info,
        installation_info: source.installation_info,
        status: "draft",
        is_featured: false,
        is_bestseller: false,
        is_new_arrival: false,
        is_clearance: false,
      })
      .select("id")
      .single();

    if (error || !created) {
      return { ok: false, error: error?.message ?? "Duplicate failed." };
    }

    if (imgs && imgs.length > 0) {
      await supabase.from("product_images").insert(
        imgs.map((img) => ({
          product_id: created.id,
          url: img.url,
          alt_text: img.alt_text,
          sort_order: img.sort_order,
          is_primary: img.is_primary,
        }))
      );
    }

    if (specs && specs.length > 0) {
      await supabase.from("product_specifications").insert(
        specs.map((spec) => ({
          product_id: created.id,
          spec_group: spec.spec_group,
          spec_key: spec.spec_key,
          spec_value: spec.spec_value,
          is_highlight: spec.is_highlight,
          sort_order: spec.sort_order,
        }))
      );
    }

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "product.duplicate",
      entityType: "product",
      entityId: created.id,
      afterData: { duplicatedFrom: id },
    });

    revalidateProductViews();
    return {
      ok: true,
      message: `Duplicated "${source.name}" as a Draft.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to duplicate product.",
    };
  }
}

export async function updateProductStatusAction(
  id: string,
  status: "draft" | "published" | "archived"
): Promise<AdminMutationResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    const supabase = await createSupabaseServerClient();

    const { error } = await supabase
      .from("products")
      .update({ status })
      .eq("id", id);

    if (error) return { ok: false, error: error.message };

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: `product.status_${status}`,
      entityType: "product",
      entityId: id,
    });

    revalidateProductViews();
    return { ok: true, message: `Product marked as ${status}.` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Status update failed.",
    };
  }
}

export async function deleteProductAction(
  id: string
): Promise<AdminMutationResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    const supabase = await createSupabaseServerClient();

    // Protect historical orders, stock ledger, returns, and warranties from cascade loss.
    const [orderItemCheck, movementCheck, warrantyCheck, returnCheck] =
      await Promise.all([
        supabase
          .from("order_items")
          .select("id", { count: "exact", head: true })
          .eq("product_id", id),
        supabase
          .from("inventory_movements")
          .select("id", { count: "exact", head: true })
          .eq("product_id", id),
        supabase
          .from("warranty_records")
          .select("id", { count: "exact", head: true })
          .eq("product_id", id),
        supabase
          .from("return_requests")
          .select("id", { count: "exact", head: true })
          .eq("product_id", id),
      ]);

    if (
      orderItemCheck.error ||
      movementCheck.error ||
      warrantyCheck.error ||
      returnCheck.error
    ) {
      return {
        ok: false,
        error:
          "Could not verify product history before deletion. Please archive the product instead or try again.",
      };
    }

    const linkedReasons: string[] = [];
    if ((orderItemCheck.count ?? 0) > 0) linkedReasons.push("orders");
    if ((movementCheck.count ?? 0) > 0) linkedReasons.push("inventory movements");
    if ((warrantyCheck.count ?? 0) > 0) linkedReasons.push("warranty records");
    if ((returnCheck.count ?? 0) > 0) linkedReasons.push("return requests");

    if (linkedReasons.length > 0) {
      return {
        ok: false,
        error: `Cannot permanently delete this product because it has linked ${linkedReasons.join(", ")}. Archive the product instead so it is hidden from the storefront while preserving audit history.`,
      };
    }

    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) return { ok: false, error: error.message };

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "product.delete",
      entityType: "product",
      entityId: id,
    });

    revalidateProductViews();
    return { ok: true, message: "Product deleted." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Delete failed.",
    };
  }
}
