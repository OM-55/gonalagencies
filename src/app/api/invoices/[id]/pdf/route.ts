import { NextResponse, type NextRequest } from "next/server";
import { getAuthorizedInvoiceForCurrentRequest } from "@/lib/billing/server";
import { generateInvoicePdfBuffer } from "@/lib/billing/pdf-generator";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  }

  const invoice = await getAuthorizedInvoiceForCurrentRequest(id);
  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  }

  const pdfBuffer = generateInvoicePdfBuffer(invoice);
  const safeNum = (invoice.invoiceNumber ?? invoice.id.slice(0, 8)).replace(
    /[^A-Za-z0-9_-]/g,
    "-"
  );
  const disposition =
    request.nextUrl.searchParams.get("download") === "1"
      ? "attachment"
      : "inline";

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="Gonal-${safeNum}.pdf"`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
