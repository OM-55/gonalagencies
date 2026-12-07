import type { Metadata } from "next";
import { requireAdminSession } from "@/lib/auth/admin";
import { getAdminInventoryData } from "@/lib/inventory/server";
import { InventoryManagerClient } from "@/components/admin/inventory/inventory-manager-client";

export const metadata: Metadata = {
  title: "Inventory & Quick In-Store Sale | Admin",
  robots: { index: false, follow: false },
};

export default async function AdminInventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; filter?: string }>;
}) {
  const [session, data, params] = await Promise.all([
    requireAdminSession(["owner", "manager", "staff"]),
    getAdminInventoryData(),
    searchParams,
  ]);

  const isOwnerOrManager = session.roles.some(
    (r) => r === "owner" || r === "manager"
  );

  const initialTab =
    params.tab === "stock" || params.tab === "history"
      ? params.tab
      : params.filter === "low" || params.filter === "out"
        ? "stock"
        : "quick_sale";

  const initialStockFilter =
    params.filter === "low" || params.filter === "out" ? params.filter : "all";

  return (
    <InventoryManagerClient
      initialData={data}
      isOwnerOrManager={isOwnerOrManager}
      initialTab={initialTab}
      initialStockFilter={initialStockFilter}
    />
  );
}
