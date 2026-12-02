import type { Metadata } from "next";
import { ThemeStudioClient } from "@/components/admin/theme-studio-client";

export const metadata: Metadata = {
  title: "Theme Studio",
};

export default function ThemeStudioPage() {
  return <ThemeStudioClient />;
}
