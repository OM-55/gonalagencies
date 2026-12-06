import { NextResponse, type NextRequest } from "next/server";
import { getPublishedProductsForCompare } from "@/lib/catalog/server";

export async function GET(request: NextRequest) {
  const rawIds = request.nextUrl.searchParams.get("ids") ?? "";
  const ids = rawIds
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);

  const products = await getPublishedProductsForCompare(ids);
  return NextResponse.json({ products });
}
