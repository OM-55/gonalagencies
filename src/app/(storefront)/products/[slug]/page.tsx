import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import {
  getPublishedProductBySlug,
  getPublishedProducts,
} from "@/lib/catalog/server";
import {
  buildProductPageJsonLd,
  getProductMetaDescription,
  serializeJsonLd,
  toAbsoluteUrl,
} from "@/lib/seo/metadata";
import { resolveSeoRedirect } from "@/lib/seo/redirects";
import { getPublishedStoreBrandConfig } from "@/lib/theme/server";
import { ProductDetailClient } from "@/components/storefront/product-detail-client";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getPublishedProductBySlug(slug);
  if (!product) {
    return {
      title: "Product Not Found",
      robots: { index: false, follow: false },
    };
  }

  const canonicalPath = `/products/${encodeURIComponent(product.slug)}`;
  const description = getProductMetaDescription(product);
  const titleParts = [product.name];
  if (
    product.modelNumber &&
    !product.name.toLowerCase().includes(product.modelNumber.toLowerCase())
  ) {
    titleParts.push(product.modelNumber);
  }
  const pageTitle = product.seoTitle?.trim() || titleParts.join(" — ");
  const ogSource = product.ogImageUrl?.trim() || product.images[0]?.url || null;
  const primaryImage = ogSource ? toAbsoluteUrl(ogSource) : undefined;

  return {
    title: pageTitle,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: "website",
      url: toAbsoluteUrl(canonicalPath),
      title: `${pageTitle} | Gonal`,
      description,
      images: primaryImage
        ? [
            {
              url: primaryImage,
              alt: product.images[0]?.altText || product.name,
            },
          ]
        : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: `${pageTitle} | Gonal`,
      description,
      images: primaryImage ? [primaryImage] : undefined,
    },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  // Run cached PDP lookup, catalogue list, and store brand in parallel
  const [product, allProducts, brand] = await Promise.all([
    getPublishedProductBySlug(slug),
    getPublishedProducts(),
    getPublishedStoreBrandConfig(),
  ]);

  if (!product) {
    const redirectTarget = await resolveSeoRedirect(`/products/${slug}`);
    if (redirectTarget && redirectTarget !== `/products/${slug}`) {
      permanentRedirect(redirectTarget);
    }
    notFound();
  }

  const similarProducts = allProducts
    .filter(
      (p) => p.id !== product.id && p.categorySlug === product.categorySlug
    )
    .slice(0, 4);

  const productJsonLd = buildProductPageJsonLd(product, brand);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(productJsonLd) }}
      />
      <ProductDetailClient
        product={product}
        similarProducts={similarProducts}
      />
    </>
  );
}
