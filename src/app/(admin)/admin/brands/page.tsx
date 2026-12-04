import type { Metadata } from "next";
import { requireAdminSession } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  BrandsManager,
  type AdminBrandRow,
} from "@/components/admin/brands-manager";

export const metadata: Metadata = {
  title: "Brands | Admin",
  robots: { index: false, follow: false },
};

export default async function AdminBrandsPage() {
  await requireAdminSession(["owner", "manager"]);
  const supabase = await createSupabaseServerClient();

  const [{ data: brands }, { data: products }] = await Promise.all([
    supabase
      .from("brands")
      .select("id, name, slug, logo_url, monogram, category_focus, sort_order, is_active")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase.from("products").select("brand_id"),
  ]);

  const counts = new Map<string, number>();
  for (const p of products ?? []) {
    if (p.brand_id) counts.set(p.brand_id, (counts.get(p.brand_id) ?? 0) + 1);
  }

  const rows: AdminBrandRow[] = (brands ?? []).map((b) => ({
    ...b,
    productCount: counts.get(b.id) ?? 0,
  }));

  return <BrandsManager brands={rows} />;
}
