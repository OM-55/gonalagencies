import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth/admin";
import { OWNER_GUIDE_SECTIONS } from "@/lib/ops/owner-guide-content";
import { OwnerGuideClient } from "./guide-client";

export default async function AdminOwnerGuidePage() {
  const session = await getAdminSession();
  if (!session) {
    redirect("/admin/login?next=/admin/guide");
  }

  return <OwnerGuideClient sections={OWNER_GUIDE_SECTIONS} />;
}
