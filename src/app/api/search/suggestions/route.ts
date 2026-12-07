import { NextResponse, type NextRequest } from "next/server";
import {
  getPublicCategories,
  queryPublishedCatalogue,
} from "@/lib/catalog/server";

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";

  if (q.length < 1 || q.length > 100) {
    return NextResponse.json({ products: [], categories: [] });
  }

  const [{ products }, allCategories] = await Promise.all([
    queryPublishedCatalogue({ q, sort: "newest" }),
    getPublicCategories(),
  ]);

  const needle = q.toLowerCase();
  const matchedCategories = allCategories
    .filter(
      (c) =>
        c.name.toLowerCase().includes(needle) ||
        (c.tagline?.toLowerCase().includes(needle) ?? false) ||
        c.subcategories.some((s) => s.name.toLowerCase().includes(needle))
    )
    .slice(0, 4)
    .map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      tagline: c.tagline,
      imageUrl: c.imageUrl,
    }));

  const matchedProducts = products.slice(0, 6).map((p) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    brandName: p.brandName,
    categoryName: p.categoryName,
    offerPrice: p.offerPrice,
    mrp: p.mrp,
    imageUrl: p.imageUrl,
    inStock: p.inStock,
  }));

  return NextResponse.json(
    {
      products: matchedProducts,
      categories: matchedCategories,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    }
  );
}
