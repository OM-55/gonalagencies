import type { Metadata } from "next";
import { requireCustomerSession } from "@/lib/auth/customer";
import { getCustomerAccountData } from "@/lib/account/server";
import { AccountDashboardClient } from "@/components/storefront/account/account-dashboard-client";

export const metadata: Metadata = {
  title: "My Account",
  description:
    "Manage your Gonal customer profile, saved delivery addresses, cart, and wishlist.",
  robots: { index: false, follow: false },
};

export default async function CustomerAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; verified?: string }>;
}) {
  const [session, params] = await Promise.all([
    requireCustomerSession("/account"),
    searchParams,
  ]);
  const account = await getCustomerAccountData(session);

  return (
    <AccountDashboardClient
      account={account}
      adminRole={session.adminRole}
      notice={params.notice}
      verified={params.verified === "1"}
    />
  );
}
