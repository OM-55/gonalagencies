import { requireAdminSession } from "@/lib/auth/admin";
import { getAdminUnreadAlertCount } from "@/lib/notifications/admin-server";
import { AdminShell } from "@/components/admin/admin-shell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, unreadAlertCount] = await Promise.all([
    requireAdminSession(),
    getAdminUnreadAlertCount(),
  ]);

  return (
    <AdminShell
      adminEmail={session.email}
      adminName={session.fullName}
      primaryRole={session.primaryRole}
      unreadAlertCount={unreadAlertCount}
    >
      {children}
    </AdminShell>
  );
}
