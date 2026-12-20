import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { DEFAULT_STORE_BRAND_CONFIG } from "@/lib/config/store";
import { getCanonicalSiteUrl } from "@/lib/seo/metadata";
import { serializeStorefrontThemeCss } from "@/lib/theme/css-vars";
import { getPublishedThemeTokens } from "@/lib/theme/server";
import { COLOR_MODE_COOKIE } from "@/lib/theme/store";
import type { ColorMode } from "@/lib/theme/types";
import { ColorModeProvider } from "@/components/theme/color-mode-provider";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const siteUrl = getCanonicalSiteUrl();
const googleSiteVerification =
  process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim() || undefined;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${DEFAULT_STORE_BRAND_CONFIG.storeName} — Home Appliances & Electronics Store in Sakoli`,
    template: `%s | ${DEFAULT_STORE_BRAND_CONFIG.storeName}`,
  },
  description:
    "Shop refrigerators, washing machines, air conditioners, televisions, fans, and coolers at Gonal Showroom, Sakoli (near Bhandara, Maharashtra). Genuine warranty, transparent INR pricing, free showroom pickup, and delivery across Sakoli, Bhandara & Nagpur.",
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: DEFAULT_STORE_BRAND_CONFIG.storeName,
    url: siteUrl,
    title: `${DEFAULT_STORE_BRAND_CONFIG.storeName} — Home Appliances & Electronics Store in Sakoli`,
    description:
      "Refrigerators, washing machines, air conditioners, Smart TVs, fans, and coolers from Gonal Showroom, Sakoli. Serving Sakoli, Bhandara, Nagpur and nearby areas.",
  },
  twitter: {
    card: "summary_large_image",
    title: `${DEFAULT_STORE_BRAND_CONFIG.storeName} — Home Appliances & Electronics Store`,
    description:
      "Shop refrigerators, washing machines, air conditioners, TVs, fans & coolers at Gonal Showroom, Sakoli (near Bhandara, Maharashtra).",
  },
  verification: googleSiteVerification
    ? { google: googleSiteVerification }
    : undefined,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F8F9FB" },
    { media: "(prefers-color-scheme: dark)", color: "#0E131A" },
  ],
};

function parseColorMode(value: string | undefined): ColorMode {
  if (value === "light" || value === "dark" || value === "system") {
    return value;
  }
  return "light";
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [cookieStore, publishedTokens] = await Promise.all([
    cookies(),
    getPublishedThemeTokens(),
  ]);
  const initialMode = parseColorMode(cookieStore.get(COLOR_MODE_COOKIE)?.value);
  const storefrontCss = serializeStorefrontThemeCss(publishedTokens);

  const htmlClass = initialMode === "dark" ? "dark" : undefined;

  return (
    <html
      lang="en"
      className={`${inter.variable} ${plusJakartaSans.variable} ${htmlClass ?? ""}`}
      suppressHydrationWarning
    >
      <head>
        {/* Zero-FOUC SSR Theme Tokens */}
        <style
          id="gonal-storefront-theme"
          dangerouslySetInnerHTML={{ __html: storefrontCss }}
        />
        {/* Sync system preference immediately before first paint if mode=system */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=document.cookie.match(/(?:^|; )${COLOR_MODE_COOKIE}=([^;]+)/);var mode=m?decodeURIComponent(m[1]):"${initialMode}";if(mode==="dark"||(mode==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches)){document.documentElement.classList.add("dark");}else{document.documentElement.classList.remove("dark");}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-dvh antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-token-md focus:bg-brand-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-brand-primary-fg"
        >
          Skip to main content
        </a>
        <ColorModeProvider initialMode={initialMode}>
          {children}
        </ColorModeProvider>
      </body>
    </html>
  );
}
