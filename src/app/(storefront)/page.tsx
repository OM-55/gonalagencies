import {
  DEFAULT_CATEGORY_TAXONOMY,
  DEFAULT_HERO_BANNER,
  DEFAULT_SEASONAL_PROMOS,
  DEFAULT_SECTION_VISIBILITY,
} from "@/lib/config/store";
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
  const brand = await getPublishedStoreBrandConfig();
  const visibility = DEFAULT_SECTION_VISIBILITY;
  const categories = DEFAULT_CATEGORY_TAXONOMY;

  // Strictly isolated development preview fixtures (returns empty in production
  // until real admin-managed catalog rows connect in Phase 3).
  const bestsellers = getPreviewBestsellers();
  const newArrivals = getPreviewNewArrivals();
  const featuredProduct = getPreviewFeaturedProduct();
  const brandTiles = getPreviewBrandTiles();

  return (
    <div className="flex flex-col gap-12 md:gap-16">
      {/* 1. Promotional Hero */}
      {visibility.hero && (
        <HeroSection
          banner={DEFAULT_HERO_BANNER}
          brand={brand}
          categories={categories}
        />
      )}

      {/* 2. Shop by Category */}
      {visibility.categories && (
        <CategoryShowcaseSection categories={categories} />
      )}

      {/* 3. Bestselling Appliances */}
      {visibility.bestsellers && <BestsellersSection products={bestsellers} />}

      {/* 4. Special Offers */}
      {visibility.specialOffers && (
        <SpecialOffersSection storeName={brand.storeName} />
      )}

      {/* 5. New Arrivals */}
      {visibility.newArrivals && <NewArrivalsSection products={newArrivals} />}

      {/* 6. Shop by Brand */}
      {visibility.brands && (
        <BrandShowcaseSection brands={brandTiles} storeName={brand.storeName} />
      )}

      {/* 7. Featured Product Showcase */}
      {visibility.featuredShowcase && (
        <FeaturedShowcaseSection product={featuredProduct} />
      )}

      {/* 8. Seasonal Promotions */}
      {visibility.seasonalPromotions && (
        <SeasonalPromotionsSection promos={DEFAULT_SEASONAL_PROMOS} />
      )}

      {/* 9. Why Shop at Gonal? (Section 10 is Store Information & Footer in layout) */}
      {visibility.whyGonal && <WhyGonalSection brand={brand} />}
    </div>
  );
}
