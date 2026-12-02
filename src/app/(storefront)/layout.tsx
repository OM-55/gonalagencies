import {
  DEFAULT_CATEGORY_TAXONOMY,
  DEFAULT_STORE_BRAND_CONFIG,
} from "@/lib/config/store";
import { StorefrontHeader } from "@/components/storefront/header";
import { StorefrontFooter } from "@/components/storefront/footer";
import { MobileBottomNav } from "@/components/storefront/mobile-bottom-nav";
import { StorefrontStateProvider } from "@/components/storefront/storefront-state-provider";

export default function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <StorefrontStateProvider>
      <div
        id="top"
        className="storefront-theme flex min-h-dvh flex-col bg-canvas text-ink-primary"
      >
        <StorefrontHeader
          brand={DEFAULT_STORE_BRAND_CONFIG}
          categories={DEFAULT_CATEGORY_TAXONOMY}
        />
        <main id="main-content" className="flex-1">
          {children}
        </main>
        <StorefrontFooter
          brand={DEFAULT_STORE_BRAND_CONFIG}
          categories={DEFAULT_CATEGORY_TAXONOMY}
        />
        <MobileBottomNav />
      </div>
    </StorefrontStateProvider>
  );
}
