import type { Metadata } from "next";
import { requireAdminSession } from "@/lib/auth/admin";
import { getAdminDeliveryConfig } from "@/lib/delivery/server";
import { DeliveryManagerClient } from "@/components/admin/delivery/delivery-manager-client";

export const metadata: Metadata = {
  title: "Delivery Areas & Pickup | Admin",
  robots: { index: false, follow: false },
};

export default async function AdminDeliveryPage() {
  const [session, config] = await Promise.all([
    requireAdminSession(["owner", "manager", "staff"]),
    getAdminDeliveryConfig(),
  ]);

  const canEdit = session.roles.some(
    (role) => role === "owner" || role === "manager"
  );

  return <DeliveryManagerClient initialConfig={config} canEdit={canEdit} />;
}
