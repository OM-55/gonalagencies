import type { Metadata } from "next";
import {
  getPublicBrands,
  getPublicCategories,
  getPublishedProducts,
} from "@/lib/catalog/server";
import { getPublishedHomepageSections } from "@/lib/homepage/server";
import {
  buildHomepageJsonLd,
  serializeJsonLd,
} from "@/lib/seo/metadata";
import { getPublishedStoreBrandConfig } from "@/lib/theme/server";
import {
  getPreviewBestsellers,
  getPreviewBrandTiles,
} from "@/lib/dev/preview-fixtures";
import { HomepageSectionsRenderer } from "@/components/storefront/homepage/homepage-sections-renderer";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

export default async function StorefrontHomePage() {
  const [sections, brand, categories, dbBrands, dbProducts] = await Promise.all([
    getPublishedHomepageSections(),
    getPublishedStoreBrandConfig(),
    getPublicCategories(),
    getPublicBrands(),
    getPublishedProducts(),
  ]);

  const products =
    dbProducts.length > 0 ? dbProducts : getPreviewBestsellers();
  const brandTiles = dbBrands.length > 0 ? dbBrands : getPreviewBrandTiles();
  const homepageJsonLd = buildHomepageJsonLd(brand);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(homepageJsonLd) }}
      />
      <HomepageSectionsRenderer
        sections={sections}
        brand={brand}
        categories={categories}
        brands={brandTiles}
        products={products}
      />
    </>
  );
}
