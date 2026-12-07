import {
  getPublicBrands,
  getPublicCategories,
  getPublishedProducts,
} from "@/lib/catalog/server";
import { getPublishedHomepageSections } from "@/lib/homepage/server";
import { getPublishedStoreBrandConfig } from "@/lib/theme/server";
import {
  getPreviewBestsellers,
  getPreviewBrandTiles,
} from "@/lib/dev/preview-fixtures";
import { HomepageSectionsRenderer } from "@/components/storefront/homepage/homepage-sections-renderer";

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

  return (
    <HomepageSectionsRenderer
      sections={sections}
      brand={brand}
      categories={categories}
      brands={brandTiles}
      products={products}
    />
  );
}
