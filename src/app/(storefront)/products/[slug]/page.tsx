import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getPublishedProductBySlug,
  getPublishedProducts,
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

  // Run cached PDP lookup and cached catalogue list in parallel (eliminates serial waterfall)
  const [product, allProducts] = await Promise.all([
    getPublishedProductBySlug(slug),
    getPublishedProducts(),
  ]);

  if (!product) {
    notFound();
  }

  const similarProducts = allProducts
    .filter(
      (p) => p.id !== product.id && p.categorySlug === product.categorySlug
    )
    .slice(0, 4);

  return (
    <ProductDetailClient
      product={product}
      similarProducts={similarProducts}
    />
  );
}
