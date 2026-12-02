import { requireAdminSession } from "@/lib/auth/admin";
import { AdminShell } from "@/components/admin/admin-shell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireAdminSession();

  return (
    <AdminShell
      adminEmail={session.email}
      adminName={session.fullName}
      primaryRole={session.primaryRole}
    >
      {children}
    </AdminShell>
  );
}
