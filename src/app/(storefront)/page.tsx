import {
  DEFAULT_HERO_BANNER,
  DEFAULT_SEASONAL_PROMOS,
  DEFAULT_SECTION_VISIBILITY,
} from "@/lib/config/store";
import {
  getPublicBrands,
  getPublicCategories,
  getPublishedProducts,
} from "@/lib/catalog/server";
import { getPublishedStoreBrandConfig } from "@/lib/theme/server";
import {
  getPreviewBestsellers,
  getPreviewBrandTiles,
  getPreviewFeaturedProduct,
  getPreviewNewArrivals,
} from "@/lib/dev/preview-fixtures";
import { HeroSection } from "@/components/storefront/sections/hero-section";
import { CategoryShowcaseSection } from "@/components/storefront/sections/category-showcase-section";
import {
  BestsellersSection,
  FeaturedShowcaseSection,
  NewArrivalsSection,
} from "@/components/storefront/sections/product-showcase-sections";
import {
  BrandShowcaseSection,
  SeasonalPromotionsSection,
  SpecialOffersSection,
  WhyGonalSection,
} from "@/components/storefront/sections/editorial-sections";

export default async function StorefrontHomePage() {
  const [brand, categories, dbBrands, dbProducts] = await Promise.all([
    getPublishedStoreBrandConfig(),
    getPublicCategories(),
    getPublicBrands(),
    getPublishedProducts(),
  ]);

  const visibility = DEFAULT_SECTION_VISIBILITY;

  // Use live PostgreSQL published products when available;
  // in local dev only, fall back to isolated non-priced demonstration specimens.
  const dbBestsellers = dbProducts.filter((p) => p.isBestseller);
  const bestsellers =
    dbBestsellers.length > 0
      ? dbBestsellers.slice(0, 8)
      : dbProducts.length > 0
        ? dbProducts.slice(0, 4)
        : getPreviewBestsellers();

  const dbNewArrivals = dbProducts.filter((p) => p.isNewArrival);
  const newArrivals =
    dbNewArrivals.length > 0
      ? dbNewArrivals.slice(0, 4)
      : dbProducts.length > 0
        ? dbProducts.slice(0, 4)
        : getPreviewNewArrivals();

  const featuredProduct =
    dbProducts.find((p) => p.isFeatured) ??
    dbProducts[0] ??
    getPreviewFeaturedProduct();

  const brandTiles = dbBrands.length > 0 ? dbBrands : getPreviewBrandTiles();

  return (
    <div className="flex flex-col gap-12 md:gap-16">
      {visibility.hero && (
        <HeroSection
          banner={DEFAULT_HERO_BANNER}
          brand={brand}
          categories={categories}
        />
      )}

      {visibility.categories && (
        <CategoryShowcaseSection categories={categories} />
      )}

      {visibility.bestsellers && <BestsellersSection products={bestsellers} />}

      {visibility.specialOffers && (
        <SpecialOffersSection storeName={brand.storeName} />
      )}

      {visibility.newArrivals && <NewArrivalsSection products={newArrivals} />}

      {visibility.brands && (
        <BrandShowcaseSection brands={brandTiles} storeName={brand.storeName} />
      )}

      {visibility.featuredShowcase && (
        <FeaturedShowcaseSection product={featuredProduct} />
      )}

      {visibility.seasonalPromotions && (
        <SeasonalPromotionsSection promos={DEFAULT_SEASONAL_PROMOS} />
      )}

      {visibility.whyGonal && <WhyGonalSection brand={brand} />}
    </div>
  );
}
