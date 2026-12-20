import type { Metadata } from "next";
import { requireAdminSession } from "@/lib/auth/admin";
import { getAdminOperationsDashboardData } from "@/lib/after-sales/server";
import { OperationsManagerClient } from "@/components/admin/operations/operations-manager-client";

export const metadata: Metadata = {
  title: "Operations & After-Sales | Admin",
  robots: { index: false, follow: false },
};

export default async function AdminOperationsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [session, params, data] = await Promise.all([
    requireAdminSession(["owner", "manager", "staff"]),
    searchParams,
    getAdminOperationsDashboardData(),
  ]);

  const isOwnerOrManager = session.roles.some(
    (r) => r === "owner" || r === "manager"
  );

  const initialTab =
    params.tab === "warranties" || params.tab === "installations"
      ? params.tab
      : "returns";

  return (
    <OperationsManagerClient
      initialTab={initialTab}
      returns={data.returns}
      warranties={data.warranties}
      warrantyClaims={data.warrantyClaims}
      serviceRequests={data.serviceRequests}
      kpis={data.kpis}
      isOwnerOrManager={isOwnerOrManager}
    />
  );
}
