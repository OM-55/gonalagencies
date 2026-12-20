import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth/admin";
import { getAdminSystemHealthReport } from "@/lib/ops/health";
import { SystemHealthClient } from "./system-health-client";

export const dynamic = "force-dynamic";

export default async function AdminSystemHealthPage() {
  const session = await getAdminSession();
  if (!session) {
    redirect("/admin/login?next=/admin/system-health");
  }

  const canView = session.roles.some(
    (role) => role === "owner" || role === "manager"
  );
  if (!canView) {
    redirect("/admin");
  }

  const report = await getAdminSystemHealthReport();
  const isOwner = session.roles.includes("owner");

  return <SystemHealthClient initialReport={report} isOwner={isOwner} />;
}
