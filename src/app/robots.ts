import type { MetadataRoute } from "next";
import { getCanonicalSiteUrl } from "@/lib/seo/metadata";

/**
 * Dynamic `robots.txt`.
 * Allows public storefront crawling and rendering assets (CSS/JS/images),
 * while blocking private admin, account, checkout, auth, and API endpoints.
 */
export default function robots(): MetadataRoute.Robots {
  const siteUrl = getCanonicalSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/admin/",
          "/api/",
          "/account",
          "/account/",
          "/cart",
          "/checkout",
          "/checkout/",
          "/wishlist",
          "/compare",
          "/login",
          "/register",
          "/forgot-password",
          "/reset-password",
          "/track-order",
          "/invoices/",
          "/auth/",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
