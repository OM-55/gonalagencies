import type { Metadata } from "next";
import { requireAdminSession } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  CategoriesManager,
  type AdminCategoryRow,
} from "@/components/admin/categories-manager";

export const metadata: Metadata = {
  title: "Categories | Admin",
  robots: { index: false, follow: false },
};

export default async function AdminCategoriesPage() {
  const supabase = await createSupabaseServerClient();

  const [, { data: categories }, { data: products }, { data: subcategories }] =
    await Promise.all([
      requireAdminSession(["owner", "manager"]),
      supabase
        .from("categories")
        .select(
          "id, name, slug, tagline, description, image_url, seo_title, seo_description, og_image_url, icon_key, sort_order, is_active"
        )
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true }),
      supabase.from("products").select("category_id"),
      supabase.from("subcategories").select("category_id"),
    ]);

  const productCounts = new Map<string, number>();
  for (const p of products ?? []) {
    productCounts.set(p.category_id, (productCounts.get(p.category_id) ?? 0) + 1);
  }
  const subCounts = new Map<string, number>();
  for (const s of subcategories ?? []) {
    subCounts.set(s.category_id, (subCounts.get(s.category_id) ?? 0) + 1);
  }

  const rows: AdminCategoryRow[] = (categories ?? []).map((c) => ({
    ...c,
    productCount: productCounts.get(c.id) ?? 0,
    subcategoryCount: subCounts.get(c.id) ?? 0,
  }));

  return <CategoriesManager categories={rows} />;
}
