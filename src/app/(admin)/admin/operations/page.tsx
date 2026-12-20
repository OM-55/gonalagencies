import type { Metadata } from "next";
import { requireAdminSession } from "@/lib/auth/admin";
import { getAdminOperationsDashboardData } from "@/lib/after-sales/server";
import { getAdminSupportQueue } from "@/lib/support/server";
import { OperationsManagerClient } from "@/components/admin/operations/operations-manager-client";

export const metadata: Metadata = {
  title: "Operations & Support | Admin",
  robots: { index: false, follow: false },
};

export default async function AdminOperationsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [session, params, data, support] = await Promise.all([
    requireAdminSession(["owner", "manager", "staff"]),
    searchParams,
    getAdminOperationsDashboardData(),
    getAdminSupportQueue(),
  ]);

  const isOwnerOrManager = session.roles.some(
    (r) => r === "owner" || r === "manager"
  );

  const initialTab =
    params.tab === "returns" ||
    params.tab === "warranties" ||
    params.tab === "installations" ||
    params.tab === "tickets"
      ? params.tab
      : "tickets";

  return (
    <OperationsManagerClient
      initialTab={initialTab}
      tickets={support.tickets}
      staffOptions={support.staffOptions}
      returns={data.returns}
      warranties={data.warranties}
      warrantyClaims={data.warrantyClaims}
      serviceRequests={data.serviceRequests}
      kpis={{
        openTickets: support.openTicketsCount,
        pendingReturns: data.kpis.pendingReturns,
        openWarrantyClaims: data.kpis.openWarrantyClaims,
        openInstallations: data.kpis.openInstallations,
        failedInvoices: data.kpis.failedInvoices,
        resolvedRecent: data.kpis.resolvedRecent + support.resolvedTicketsCount,
      }}
      isOwnerOrManager={isOwnerOrManager}
    />
  );
}
