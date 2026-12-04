import type { Metadata } from "next";
import { requireAdminSession } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  SubcategoriesManager,
  type AdminSubcategoryRow,
} from "@/components/admin/subcategories-manager";

export const metadata: Metadata = {
  title: "Subcategories | Admin",
  robots: { index: false, follow: false },
};

export default async function AdminSubcategoriesPage() {
  await requireAdminSession(["owner", "manager"]);
  const supabase = await createSupabaseServerClient();

  const [{ data: categories }, { data: subcategories }, { data: products }] =
    await Promise.all([
      supabase
        .from("categories")
        .select("id, name")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true }),
      supabase
        .from("subcategories")
        .select("id, category_id, name, slug, description, sort_order, is_active")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true }),
      supabase.from("products").select("subcategory_id"),
    ]);

  const catNameById = new Map<string, string>(
    (categories ?? []).map((c) => [c.id, c.name])
  );
  const prodCount = new Map<string, number>();
  for (const p of products ?? []) {
    if (p.subcategory_id) {
      prodCount.set(p.subcategory_id, (prodCount.get(p.subcategory_id) ?? 0) + 1);
    }
  }

  const rows: AdminSubcategoryRow[] = (subcategories ?? []).map((s) => ({
    ...s,
    categoryName: catNameById.get(s.category_id) ?? "Category",
    productCount: prodCount.get(s.id) ?? 0,
  }));

  return (
    <SubcategoriesManager
      categories={categories ?? []}
      subcategories={rows}
    />
  );
}
