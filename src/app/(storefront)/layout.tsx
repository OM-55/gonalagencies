import { DEFAULT_CATEGORY_TAXONOMY } from "@/lib/config/store";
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
  const brand = await getPublishedStoreBrandConfig();

  return (
    <StorefrontStateProvider>
      <div
        id="top"
        className="storefront-theme flex min-h-dvh flex-col bg-canvas text-ink-primary"
      >
        <StorefrontHeader
          brand={brand}
          categories={DEFAULT_CATEGORY_TAXONOMY}
        />
        <main id="main-content" className="flex-1">
          {children}
        </main>
        <StorefrontFooter
          brand={brand}
          categories={DEFAULT_CATEGORY_TAXONOMY}
        />
        <MobileBottomNav />
      </div>
    </StorefrontStateProvider>
  );
}
