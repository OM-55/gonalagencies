import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getPublishedProductBySlug,
  getSimilarPublishedProducts,
} from "@/lib/catalog/server";
import { ProductDetailClient } from "@/components/storefront/product-detail-client";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getPublishedProductBySlug(slug);
  if (!product) {
    return { title: "Product Not Found" };
  }

  return {
    title: product.name,
    description:
      product.shortDescription ??
      `${product.name} by ${product.brandName} in ${product.categoryName}.`,
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getPublishedProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const similarProducts = await getSimilarPublishedProducts(
    product.id,
    product.categorySlug,
    4
  );

  return (
    <ProductDetailClient
      product={product}
      similarProducts={similarProducts}
    />
  );
}
