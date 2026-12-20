import type { Metadata } from "next";
import { requireAdminSession } from "@/lib/auth/admin";
import {
  getBillingSettings,
  getCurrentFySequences,
  listAdminInvoices,
} from "@/lib/billing/server";
import { getIndianFinancialYearIST } from "@/lib/billing/types";
import { BillingManagerClient } from "@/components/admin/billing/billing-manager-client";

export const metadata: Metadata = {
  title: "Billing & GST Invoices | Admin",
  robots: { index: false, follow: false },
};

export default async function AdminBillingPage() {
  const session = await requireAdminSession(["owner", "manager", "staff"]);
  const canEditSettings = session.roles.some(
    (r) => r === "owner" || r === "manager"
  );

  const [settings, sequences, ledger] = await Promise.all([
    getBillingSettings(),
    getCurrentFySequences(),
    listAdminInvoices({ limit: 150 }),
  ]);

  return (
    <BillingManagerClient
      settings={settings}
      sequences={sequences}
      currentFy={getIndianFinancialYearIST()}
      invoices={ledger.invoices}
      counts={ledger.counts}
      canEditSettings={canEditSettings}
    />
  );
}
