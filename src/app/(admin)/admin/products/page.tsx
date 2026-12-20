import type { Metadata } from "next";
import { requireAdminSession } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  ProductsManager,
  type AdminInventoryMovementRow,
  type AdminProductRow,
} from "@/components/admin/products-manager";

export const metadata: Metadata = {
  title: "Products | Admin",
  robots: { index: false, follow: false },
};

export default async function AdminProductsPage() {
  const supabase = await createSupabaseServerClient();

  const [
    ,
    { data: products },
    { data: categories },
    { data: subcategories },
    { data: brands },
    { data: movements },
  ] = await Promise.all([
    requireAdminSession(["owner", "manager"]),
    supabase
      .from("products")
      .select(
        `id, name, slug, brand_id, brand_name_snapshot, model_number, sku,
         category_id, subcategory_id, selling_price, mrp, cost_price, short_description,
         description, warranty_summary, delivery_info, installation_info,
         delivery_scope, custom_delivery_fee, pickup_eligible,
         hsn_code, gst_rate,
         is_returnable, return_window_days, warranty_duration_months,
         warranty_type, warranty_provider, installation_mode, installation_fee,
         seo_title, seo_description, og_image_url,
         status, is_featured, is_bestseller, is_new_arrival, is_clearance,
         product_images(url, alt_text, is_primary, sort_order),
         product_specifications(spec_group, spec_key, spec_value, is_highlight, sort_order),
         inventory(stock_qty, low_stock_threshold)`
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("categories")
      .select("id, name")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("subcategories")
      .select("id, category_id, name")
      .order("sort_order", { ascending: true }),
    supabase
      .from("brands")
      .select("id, name")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("inventory_movements")
      .select("id, product_id, delta, reason, created_at")
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  const catNameById = new Map<string, string>(
    (categories ?? []).map((c) => [c.id, c.name])
  );
  const productNameById = new Map<string, string>(
    (products ?? []).map((p) => [p.id, p.name])
  );

  const movementRows: AdminInventoryMovementRow[] = (movements ?? []).map(
    (m) => ({
      id: m.id,
      productName: productNameById.get(m.product_id) ?? "Product",
      delta: m.delta,
      reason: m.reason,
      createdAt: m.created_at,
    })
  );

  const rows: AdminProductRow[] = (products ?? []).map((p) => {
    const invRel = Array.isArray(p.inventory) ? p.inventory[0] : p.inventory;
    const sortedImgs = [...(p.product_images ?? [])].sort(
      (a, b) => a.sort_order - b.sort_order
    );
    const sortedSpecs = [...(p.product_specifications ?? [])].sort(
      (a, b) => a.sort_order - b.sort_order
    );

    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      brand_id: p.brand_id,
      brand_name_snapshot: p.brand_name_snapshot,
      model_number: p.model_number,
      sku: p.sku,
      category_id: p.category_id,
      categoryName: catNameById.get(p.category_id) ?? "Category",
      subcategory_id: p.subcategory_id,
      selling_price: Number(p.selling_price),
      mrp: Number(p.mrp),
      cost_price:
        p.cost_price !== null && p.cost_price !== undefined
          ? Number(p.cost_price)
          : null,
      stock_qty: invRel?.stock_qty ?? 0,
      low_stock_threshold: invRel?.low_stock_threshold ?? 3,
      short_description: p.short_description,
      description: p.description,
      warranty_summary: p.warranty_summary,
      delivery_info: p.delivery_info,
      installation_info: p.installation_info,
      delivery_scope:
        p.delivery_scope === "local_only" || p.delivery_scope === "pickup_only"
          ? p.delivery_scope
          : "all_serviceable",
      custom_delivery_fee:
        p.custom_delivery_fee !== null && p.custom_delivery_fee !== undefined
          ? Number(p.custom_delivery_fee)
          : null,
      pickup_eligible: Boolean(p.pickup_eligible ?? true),
      hsn_code: p.hsn_code ?? null,
      gst_rate:
        p.gst_rate !== null && p.gst_rate !== undefined
          ? Number(p.gst_rate)
          : null,
      is_returnable: Boolean(p.is_returnable ?? true),
      return_window_days:
        p.return_window_days !== null && p.return_window_days !== undefined
          ? Number(p.return_window_days)
          : null,
      warranty_duration_months:
        p.warranty_duration_months !== null &&
        p.warranty_duration_months !== undefined
          ? Number(p.warranty_duration_months)
          : null,
      warranty_type:
        p.warranty_type === "none" ||
        p.warranty_type === "seller" ||
        p.warranty_type === "manufacturer_and_seller"
          ? p.warranty_type
          : "manufacturer",
      warranty_provider: p.warranty_provider ?? null,
      installation_mode:
        p.installation_mode === "brand_authorized" ||
        p.installation_mode === "showroom_technician" ||
        p.installation_mode === "optional"
          ? p.installation_mode
          : "not_required",
      installation_fee:
        p.installation_fee !== null && p.installation_fee !== undefined
          ? Number(p.installation_fee)
          : null,
      seo_title: p.seo_title ?? null,
      seo_description: p.seo_description ?? null,
      og_image_url: p.og_image_url ?? null,
      status: p.status as AdminProductRow["status"],
      is_featured: p.is_featured,
      is_bestseller: p.is_bestseller,
      is_new_arrival: p.is_new_arrival,
      is_clearance: p.is_clearance,
      images: sortedImgs.map((i) => ({
        url: i.url,
        altText: i.alt_text ?? "",
        isPrimary: i.is_primary,
      })),
      specs: sortedSpecs.map((s) => ({
        specGroup: s.spec_group,
        specKey: s.spec_key,
        specValue: s.spec_value,
        isHighlight: s.is_highlight,
      })),
    };
  });

  return (
    <ProductsManager
      products={rows}
      categories={categories ?? []}
      subcategories={subcategories ?? []}
      brands={brands ?? []}
      movements={movementRows}
    />
  );
}
