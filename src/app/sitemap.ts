import type { MetadataRoute } from "next";
import {
  getPublicCategories,
  getPublishedProducts,
} from "@/lib/catalog/server";
import { getCanonicalSiteUrl } from "@/lib/seo/metadata";

export const revalidate = 300;

/**
 * Dynamic XML Sitemap (`/sitemap.xml`).
 * Includes ONLY public, indexable storefront pages:
 * - Homepage, Catalogue, Sakoli Showroom Local Page, Support, Policies
 * - Active categories & active subcategories
 * - Published products (strictly excludes draft/archived/deleted SKUs & private routes)
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getCanonicalSiteUrl();
  const now = new Date();

  const [categories, products] = await Promise.all([
    getPublicCategories(),
    getPublishedProducts(),
  ]);

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/products`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/showroom-sakoli`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${siteUrl}/support`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${siteUrl}/policies/returns`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.4,
    },
    {
      url: `${siteUrl}/policies/privacy`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.4,
    },
    {
      url: `${siteUrl}/policies/terms`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.4,
    },
  ];

  const categoryRoutes: MetadataRoute.Sitemap = [];
  for (const cat of categories) {
    if (!cat.isActive) continue;
    categoryRoutes.push({
      url: `${siteUrl}/categories/${encodeURIComponent(cat.slug)}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.85,
    });
    for (const sub of cat.subcategories) {
      if (!sub.isActive) continue;
      categoryRoutes.push({
        url: `${siteUrl}/categories/${encodeURIComponent(cat.slug)}?sub=${encodeURIComponent(sub.slug)}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.75,
      });
    }
  }

  const productRoutes: MetadataRoute.Sitemap = products
    .filter((p) => !p.isDemoFixture && Boolean(p.slug))
    .map((p) => ({
      url: `${siteUrl}/products/${encodeURIComponent(p.slug)}`,
      lastModified: p.createdAt ? new Date(p.createdAt) : now,
      changeFrequency: "daily",
      priority: 0.9,
    }));

  return [...staticRoutes, ...categoryRoutes, ...productRoutes];
}
