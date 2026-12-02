import type { Metadata } from "next";
import { requireAdminSession } from "@/lib/auth/admin";
import { getAdminThemeConfig } from "@/lib/theme/server";
import { ThemeStudioClient } from "@/components/admin/theme-studio-client";

export const metadata: Metadata = {
  title: "Theme Studio",
  robots: { index: false, follow: false },
};

export default async function ThemeStudioPage() {
  await requireAdminSession(["owner", "manager"]);
  const initialConfig = await getAdminThemeConfig();

  return <ThemeStudioClient initialConfig={initialConfig} />;
}
