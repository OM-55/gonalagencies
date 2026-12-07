import type { Metadata } from "next";
import { requireAdminSession } from "@/lib/auth/admin";
import {
  checkOrdersAwaitingActionAlert,
  getAdminNotificationsData,
} from "@/lib/notifications/admin-server";
import { NotificationsManagerClient } from "@/components/admin/notifications/notifications-manager-client";

export const metadata: Metadata = {
  title: "Notifications & Alerts · Admin",
};

export const dynamic = "force-dynamic";

export default async function AdminNotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; status?: string }>;
}) {
  const session = await requireAdminSession(["owner", "manager", "staff"]);
  const sp = await searchParams;

  await checkOrdersAwaitingActionAlert();
  const data = await getAdminNotificationsData();

  const canManage = session.roles.some(
    (r) => r === "owner" || r === "manager"
  );

  const initialTab =
    sp.tab === "logs" || sp.tab === "rules" || sp.tab === "templates"
      ? sp.tab
      : "alerts";

  return (
    <NotificationsManagerClient
      data={data}
      canManage={canManage}
      initialTab={initialTab}
      initialStatusFilter={sp.status ?? "all"}
    />
  );
}
