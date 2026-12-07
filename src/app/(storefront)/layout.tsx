import { getCustomerSession } from "@/lib/auth/customer";
import { getPublicCategories } from "@/lib/catalog/server";
import { getPublishedStoreBrandConfig } from "@/lib/theme/server";
import { StorefrontHeader } from "@/components/storefront/header";
import { StorefrontFooter } from "@/components/storefront/footer";
import { MobileBottomNav } from "@/components/storefront/mobile-bottom-nav";
import { StorefrontStateProvider } from "@/components/storefront/storefront-state-provider";

export default async function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [brand, categories, customerSession] = await Promise.all([
    getPublishedStoreBrandConfig(),
    getPublicCategories(),
    getCustomerSession(),
  ]);

  const initialCustomer = customerSession
    ? {
        userId: customerSession.userId,
        email: customerSession.email,
        fullName: customerSession.fullName,
        isAdmin: customerSession.isAdmin,
        adminRole: customerSession.adminRole,
      }
    : null;

  return (
    <StorefrontStateProvider initialCustomer={initialCustomer}>
      <div
        id="top"
        className="storefront-theme flex min-h-dvh w-full max-w-full flex-col overflow-x-clip bg-canvas text-ink-primary"
      >
        <StorefrontHeader brand={brand} categories={categories} />
        <main id="main-content" className="min-w-0 flex-1">
          {children}
        </main>
        <StorefrontFooter brand={brand} categories={categories} />
        <MobileBottomNav />
      </div>
    </StorefrontStateProvider>
  );
}
