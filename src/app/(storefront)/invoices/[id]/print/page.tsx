import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAuthorizedInvoiceForCurrentRequest } from "@/lib/billing/server";
import {
  amountToIndianWords,
  DOC_TYPE_TITLES,
  formatInvoiceDateIST,
} from "@/lib/billing/types";
import { InvoicePrintToolbar } from "@/components/billing/invoice-print-toolbar";
import { formatINR } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Printable Invoice | Gonal",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function PrintableInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    notFound();
  }

  const invoice = await getAuthorizedInvoiceForCurrentRequest(id);
  if (!invoice) {
    notFound();
  }

  const isGstTax = invoice.taxRegimeSnapshot === "gst_regular";
  const isComposition = invoice.taxRegimeSnapshot === "gst_composition";
  const isCreditNote = invoice.docType === "credit_note";
  const title = DOC_TYPE_TITLES[invoice.docType] ?? "INVOICE";

  const bAddr = invoice.buyerSnapshot.billingAddress;
  const sAddr = invoice.buyerSnapshot.shippingAddress;

  return (
    <div className="mx-auto max-w-[820px] px-4 py-6 print:max-w-none print:p-0">
      <InvoicePrintToolbar
        invoiceId={invoice.id}
        invoiceNumber={invoice.invoiceNumber ?? "INVOICE"}
      />

      {/* A4 Sheet */}
      <article className="rounded-token-lg border border-line bg-white p-6 text-[#111827] shadow-sm print:rounded-none print:border-0 print:p-2 print:shadow-none sm:p-8">
        {/* Header Band */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#1b2645] pb-5">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#1b2645]">
              {invoice.sellerSnapshot.tradeName || invoice.sellerSnapshot.name}
            </h1>
            {invoice.sellerSnapshot.name &&
              invoice.sellerSnapshot.name !== invoice.sellerSnapshot.tradeName && (
                <p className="text-xs font-medium text-[#4b5563]">
                  Legal Name: {invoice.sellerSnapshot.name}
                </p>
              )}
            <p className="max-w-sm text-xs text-[#374151]">
              {invoice.sellerSnapshot.address ||
                "Sakoli (near Bhandara), Maharashtra, India"}
            </p>
            <p className="text-xs text-[#374151]">
              State: {invoice.sellerSnapshot.state || "Maharashtra"} (Code{" "}
              {invoice.sellerSnapshot.stateCode || "27"})
            </p>
            {invoice.sellerSnapshot.gstin && (
              <p className="font-mono text-xs font-bold text-[#111827]">
                GSTIN: {invoice.sellerSnapshot.gstin}
              </p>
            )}
            <p className="text-xs text-[#4b5563]">
              {[invoice.sellerSnapshot.phone, invoice.sellerSnapshot.email]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>

          <div className="text-left sm:text-right">
            <p className="font-display text-lg font-bold tracking-wide text-[#1b2645]">
              {title}
            </p>
            <p className="text-[11px] font-medium text-[#6b7280]">
              Original for Recipient
            </p>
            <dl className="mt-3 space-y-1 text-xs">
              <div className="flex justify-between gap-4 sm:justify-end">
                <dt className="font-semibold text-[#4b5563]">
                  {isCreditNote ? "Credit Note No.:" : "Invoice No.:"}
                </dt>
                <dd className="font-mono font-bold text-[#111827]">
                  {invoice.invoiceNumber}
                </dd>
              </div>
              <div className="flex justify-between gap-4 sm:justify-end">
                <dt className="font-semibold text-[#4b5563]">Issue Date:</dt>
                <dd>{formatInvoiceDateIST(invoice.issuedAt ?? invoice.createdAt)}</dd>
              </div>
              <div className="flex justify-between gap-4 sm:justify-end">
                <dt className="font-semibold text-[#4b5563]">Order Ref:</dt>
                <dd className="font-mono">{invoice.orderNumberSnapshot ?? "—"}</dd>
              </div>
              {isCreditNote && invoice.parentInvoiceNumber && (
                <div className="flex justify-between gap-4 sm:justify-end">
                  <dt className="font-semibold text-[#4b5563]">Against Invoice:</dt>
                  <dd className="font-mono font-semibold">
                    {invoice.parentInvoiceNumber}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-4 sm:justify-end">
                <dt className="font-semibold text-[#4b5563]">Place of Supply:</dt>
                <dd>
                  {invoice.placeOfSupplyState ?? "Maharashtra"} (
                  {invoice.placeOfSupplyCode ?? "27"})
                </dd>
              </div>
            </dl>
          </div>
        </header>

        {isComposition && !isCreditNote && (
          <div className="mt-4 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
            Composition taxable person, not eligible to collect tax on supplies.
          </div>
        )}

        {isCreditNote && invoice.creditNoteReason && (
          <div className="mt-4 rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900">
            Credit Note Reason: {invoice.creditNoteReason}
          </div>
        )}

        {/* Buyer & Shipping Block */}
        <section className="mt-5 grid gap-5 border-b border-[#e5e7eb] pb-5 text-xs sm:grid-cols-2">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6b7280]">
              Bill To (Customer)
            </p>
            <p className="text-sm font-bold text-[#111827]">
              {invoice.buyerSnapshot.name}
            </p>
            {invoice.buyerSnapshot.gstin && (
              <p className="font-mono font-semibold">
                GSTIN: {invoice.buyerSnapshot.gstin}
              </p>
            )}
            <p className="text-[#374151]">
              {[bAddr?.line1, bAddr?.line2].filter(Boolean).join(", ")}
            </p>
            {bAddr?.landmark && (
              <p className="text-[#4b5563]">Landmark: {bAddr.landmark}</p>
            )}
            <p className="text-[#374151]">
              {[bAddr?.city, bAddr?.state, bAddr?.pincode ? `– ${bAddr.pincode}` : ""]
                .filter(Boolean)
                .join(", ")}
            </p>
            <p className="text-[#4b5563]">
              Mobile: {invoice.buyerSnapshot.phone}
              {invoice.buyerSnapshot.email
                ? ` · ${invoice.buyerSnapshot.email}`
                : ""}
            </p>
          </div>

          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6b7280]">
              {invoice.buyerSnapshot.fulfillmentType === "store_pickup"
                ? "Showroom Pickup"
                : "Ship To (Delivery Address)"}
            </p>
            {invoice.buyerSnapshot.fulfillmentType === "store_pickup" ? (
              <>
                <p className="text-sm font-bold text-[#111827]">
                  Gonal Showroom, Sakoli
                </p>
                <p className="text-[#374151]">
                  Self-collection at showroom (₹0 delivery charge)
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-bold text-[#111827]">
                  {sAddr?.recipientName || invoice.buyerSnapshot.name}
                </p>
                <p className="text-[#374151]">
                  {[sAddr?.line1, sAddr?.line2].filter(Boolean).join(", ")}
                </p>
                <p className="text-[#374151]">
                  {[sAddr?.city, sAddr?.state, sAddr?.pincode ? `– ${sAddr.pincode}` : ""]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </>
            )}
            <p className="pt-1 text-[#4b5563]">
              Payment: {(invoice.buyerSnapshot.paymentMethod || "COD").toUpperCase()} (
              {(invoice.buyerSnapshot.paymentStatus || "unpaid").replace(/_/g, " ")})
            </p>
          </div>
        </section>

        {/* Line Items Table */}
        <div className="mt-5 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-y border-[#cbd5e1] bg-[#f8fafc] text-[11px] uppercase text-[#475569]">
                <th className="py-2 pr-2">#</th>
                <th className="py-2 pr-2">Item &amp; SKU</th>
                {isGstTax && <th className="py-2 px-2">HSN</th>}
                <th className="py-2 px-2 text-right">Qty</th>
                <th className="py-2 px-2 text-right">
                  {isGstTax ? "Taxable" : "Rate"}
                </th>
                {isGstTax ? (
                  <>
                    <th className="py-2 px-2 text-right">GST %</th>
                    <th className="py-2 px-2 text-right">
                      {invoice.isInterstate ? "IGST" : "CGST + SGST"}
                    </th>
                  </>
                ) : (
                  <th className="py-2 px-2 text-right">Discount</th>
                )}
                <th className="py-2 pl-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7eb]">
              {invoice.lineItems.map((item, idx) => (
                <tr key={`${item.sku}-${idx}`}>
                  <td className="py-2.5 pr-2 align-top">{idx + 1}</td>
                  <td className="py-2.5 pr-2 align-top">
                    <p className="font-semibold text-[#111827]">{item.title}</p>
                    <p className="font-mono text-[11px] text-[#6b7280]">
                      SKU: {item.sku}
                    </p>
                  </td>
                  {isGstTax && (
                    <td className="py-2.5 px-2 align-top font-mono">
                      {item.hsnCode || "—"}
                    </td>
                  )}
                  <td className="py-2.5 px-2 text-right align-top">
                    {item.quantity}
                  </td>
                  <td className="price-numeric py-2.5 px-2 text-right align-top">
                    {formatINR(isGstTax ? item.taxableValue : item.unitPrice)}
                  </td>
                  {isGstTax ? (
                    <>
                      <td className="py-2.5 px-2 text-right align-top">
                        {item.gstRate}%
                      </td>
                      <td className="price-numeric py-2.5 px-2 text-right align-top">
                        {formatINR(
                          invoice.isInterstate
                            ? item.igstAmount
                            : item.cgstAmount + item.sgstAmount
                        )}
                      </td>
                    </>
                  ) : (
                    <td className="price-numeric py-2.5 px-2 text-right align-top">
                      {item.discountShare > 0
                        ? `−${formatINR(item.discountShare)}`
                        : "₹0"}
                    </td>
                  )}
                  <td className="price-numeric py-2.5 pl-2 text-right align-top font-semibold text-[#111827]">
                    {formatINR(item.lineTotal)}
                  </td>
                </tr>
              ))}

              {invoice.deliveryTotal > 0 && (
                <tr>
                  <td className="py-2.5 pr-2">—</td>
                  <td className="py-2.5 pr-2 font-medium text-[#111827]">
                    Delivery &amp; Handling Charges
                  </td>
                  {isGstTax && (
                    <td className="py-2.5 px-2 font-mono">
                      {invoice.deliverySacCode || "996812"}
                    </td>
                  )}
                  <td className="py-2.5 px-2 text-right">1</td>
                  <td className="price-numeric py-2.5 px-2 text-right">
                    {formatINR(invoice.deliveryTaxable)}
                  </td>
                  {isGstTax ? (
                    <>
                      <td className="py-2.5 px-2 text-right">
                        {invoice.deliveryGstRate}%
                      </td>
                      <td className="price-numeric py-2.5 px-2 text-right">
                        {formatINR(
                          invoice.isInterstate
                            ? invoice.deliveryIgst
                            : invoice.deliveryCgst + invoice.deliverySgst
                        )}
                      </td>
                    </>
                  ) : (
                    <td className="py-2.5 px-2 text-right">₹0</td>
                  )}
                  <td className="price-numeric py-2.5 pl-2 text-right font-semibold text-[#111827]">
                    {formatINR(invoice.deliveryTotal)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Totals & Amount in Words */}
        <section className="mt-6 grid gap-6 border-t border-[#e5e7eb] pt-5 sm:grid-cols-12">
          <div className="space-y-3 text-xs sm:col-span-7">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6b7280]">
                Amount in Words
              </p>
              <p className="mt-0.5 font-semibold text-[#111827]">
                {amountToIndianWords(invoice.grandTotal)}
              </p>
            </div>
            {invoice.notes && (
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6b7280]">
                  Notes &amp; Declaration
                </p>
                <p className="mt-0.5 text-[#4b5563]">{invoice.notes}</p>
              </div>
            )}
          </div>

          <div className="space-y-1.5 text-xs sm:col-span-5">
            <div className="flex justify-between">
              <span className="text-[#4b5563]">
                {isGstTax ? "Total Taxable Value" : "Net Subtotal"}
              </span>
              <span className="price-numeric font-medium">
                {formatINR(invoice.taxableSubtotal)}
              </span>
            </div>
            {invoice.discountTotal > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount Applied</span>
                <span className="price-numeric font-medium">
                  −{formatINR(invoice.discountTotal)}
                </span>
              </div>
            )}
            {isGstTax && invoice.isInterstate && (
              <div className="flex justify-between">
                <span className="text-[#4b5563]">IGST Total</span>
                <span className="price-numeric font-medium">
                  {formatINR(invoice.igstTotal)}
                </span>
              </div>
            )}
            {isGstTax && !invoice.isInterstate && (
              <>
                <div className="flex justify-between">
                  <span className="text-[#4b5563]">CGST Total</span>
                  <span className="price-numeric font-medium">
                    {formatINR(invoice.cgstTotal)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4b5563]">SGST Total</span>
                  <span className="price-numeric font-medium">
                    {formatINR(invoice.sgstTotal)}
                  </span>
                </div>
              </>
            )}
            {Math.abs(invoice.roundOff) >= 0.005 && (
              <div className="flex justify-between">
                <span className="text-[#4b5563]">Round Off</span>
                <span className="price-numeric font-medium">
                  {invoice.roundOff >= 0 ? "+" : "−"}
                  {formatINR(Math.abs(invoice.roundOff))}
                </span>
              </div>
            )}
            <div className="flex justify-between rounded bg-[#f1f5f9] px-2.5 py-2 text-sm font-bold text-[#111827]">
              <span>{isCreditNote ? "Total Credit Value" : "Grand Total"}</span>
              <span className="price-numeric">
                {formatINR(invoice.grandTotal)}
              </span>
            </div>
          </div>
        </section>

        {/* Signatory Footer */}
        <footer className="mt-8 flex flex-wrap items-end justify-between gap-4 border-t border-[#e5e7eb] pt-4 text-[11px] text-[#6b7280]">
          <p>
            This is a computer-generated document and does not require a
            physical signature.
          </p>
          <div className="text-right">
            <p className="font-semibold text-[#111827]">
              For {invoice.sellerSnapshot.name || "Gonal"}
            </p>
            <p className="mt-4">Authorized Signatory</p>
          </div>
        </footer>
      </article>
    </div>
  );
}
