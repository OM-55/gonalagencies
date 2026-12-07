import type { Metadata } from "next";
import { requireAdminSession } from "@/lib/auth/admin";
import { getAdminHomepageBuilderData } from "@/lib/homepage/server";
import { HomepageBuilderClient } from "@/components/admin/homepage/homepage-builder-client";

export const metadata: Metadata = {
  title: "Branding & Homepage | Admin",
  robots: { index: false, follow: false },
};

export default async function AdminHomepagePage() {
  const [, data] = await Promise.all([
    requireAdminSession(["owner", "manager"]),
    getAdminHomepageBuilderData(),
  ]);

  return <HomepageBuilderClient initialData={data} />;
}
