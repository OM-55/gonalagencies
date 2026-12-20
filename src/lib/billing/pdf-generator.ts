import "server-only";

import {
  amountToIndianWords,
  DOC_TYPE_TITLES,
  formatInvoiceDateIST,
  type InvoiceRecord,
} from "./types";

/**
 * Sanitizes text to WinAnsi / printable ASCII for built-in PDF Helvetica fonts,
 * converting ₹ to "Rs." and dashes to "-".
 */
function pdfSafeText(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .replace(/₹/g, "Rs. ")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapePdfString(text: string): string {
  return pdfSafeText(text)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function fmtRs(n: number): string {
  const safe = Number.isFinite(n) ? n : 0;
  return `Rs. ${safe.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = pdfSafeText(text);
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

class SimpleA4PdfBuilder {
  private readonly pageWidth = 595.28;
  private readonly pageHeight = 841.89;
  private readonly margin = 38;
  private pages: string[][] = [[]];
  public y = 804;

  private get ops(): string[] {
    return this.pages[this.pages.length - 1];
  }

  public ensureSpace(neededHeight: number): void {
    if (this.y - neededHeight < 52) {
      this.pages.push([]);
      this.y = 804;
    }
  }

  public drawText(
    text: string,
    x: number,
    y: number,
    options?: {
      font?: "F1" | "F2";
      size?: number;
      align?: "left" | "right" | "center";
      rgb?: [number, number, number];
    }
  ): void {
    const font = options?.font ?? "F1";
    const size = options?.size ?? 9;
    const rgb = options?.rgb ?? [0.1, 0.12, 0.16];
    const safe = escapePdfString(text);
    if (!safe) return;

    // Approximate width for Helvetica (avg glyph width ~0.52 * fontSize)
    const approxWidth = pdfSafeText(text).length * size * 0.51;
    let drawX = x;
    if (options?.align === "right") {
      drawX = x - approxWidth;
    } else if (options?.align === "center") {
      drawX = x - approxWidth / 2;
    }

    this.ops.push(
      `BT /${font} ${size.toFixed(1)} Tf ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg ${drawX.toFixed(2)} ${y.toFixed(2)} Td (${safe}) Tj ET`
    );
  }

  public drawLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    width = 0.6,
    rgb: [number, number, number] = [0.82, 0.84, 0.88]
  ): void {
    this.ops.push(
      `${width.toFixed(2)} w ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} RG ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`
    );
  }

  public drawFilledRect(
    x: number,
    y: number,
    w: number,
    h: number,
    rgb: [number, number, number]
  ): void {
    this.ops.push(
      `${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`
    );
  }

  public drawStrokedRect(
    x: number,
    y: number,
    w: number,
    h: number,
    rgb: [number, number, number] = [0.82, 0.84, 0.88]
  ): void {
    this.ops.push(
      `0.6 w ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} RG ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`
    );
  }

  public get contentWidth(): number {
    return this.pageWidth - this.margin * 2;
  }

  public get left(): number {
    return this.margin;
  }

  public get right(): number {
    return this.pageWidth - this.margin;
  }

  public toBuffer(): Buffer {
    // Object layout:
    // 1: Catalog
    // 2: Pages
    // 3: Font F1 (Helvetica)
    // 4: Font F2 (Helvetica-Bold)
    // Then for each page i: (5 + 2*i) = Page object, (6 + 2*i) = Content stream
    const objects: string[] = [];
    const pageObjIds: number[] = [];

    for (let i = 0; i < this.pages.length; i++) {
      pageObjIds.push(5 + i * 2);
    }

    objects.push("<< /Type /Catalog /Pages 2 0 R >>");
    objects.push(
      `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageObjIds.length} >>`
    );
    objects.push(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
    );
    objects.push(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"
    );

    for (let i = 0; i < this.pages.length; i++) {
      const streamObjId = 6 + i * 2;
      const streamBody = this.pages[i].join("\n");
      const byteLength = Buffer.byteLength(streamBody, "latin1");

      objects.push(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.pageWidth.toFixed(2)} ${this.pageHeight.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamObjId} 0 R >>`
      );
      objects.push(
        `<< /Length ${byteLength} >>\nstream\n${streamBody}\nendstream`
      );
    }

    const chunks: string[] = ["%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"];
    const offsets: number[] = [0];
    let cursor = Buffer.byteLength(chunks[0], "latin1");

    for (let i = 0; i < objects.length; i++) {
      offsets.push(cursor);
      const entry = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
      chunks.push(entry);
      cursor += Buffer.byteLength(entry, "latin1");
    }

    const xrefOffset = cursor;
    let xref = `xref\n0 ${objects.length + 1}\n`;
    xref += "0000000000 65535 f \n";
    for (let i = 1; i <= objects.length; i++) {
      xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    chunks.push(xref);

    return Buffer.from(chunks.join(""), "latin1");
  }
}

/**
 * Generates a crisp, zero-dependency, standards-compliant A4 PDF binary for
 * Gonal Retail Bills, GST Tax Invoices, Bills of Supply, and Credit Notes.
 */
export function generateInvoicePdfBuffer(invoice: InvoiceRecord): Buffer {
  const pdf = new SimpleA4PdfBuilder();
  const isGstTaxInvoice = invoice.taxRegimeSnapshot === "gst_regular";
  const isComposition = invoice.taxRegimeSnapshot === "gst_composition";
  const isCreditNote = invoice.docType === "credit_note";
  const docTitle = DOC_TYPE_TITLES[invoice.docType] ?? "INVOICE";

  // Top dark accent band
  pdf.drawFilledRect(pdf.left, pdf.y - 46, pdf.contentWidth, 46, [0.11, 0.15, 0.27]);
  pdf.drawText(
    invoice.sellerSnapshot.tradeName || invoice.sellerSnapshot.name || "Gonal",
    pdf.left + 14,
    pdf.y - 22,
    { font: "F2", size: 15, rgb: [1, 1, 1] }
  );
  pdf.drawText(
    invoice.sellerSnapshot.name &&
      invoice.sellerSnapshot.name !== invoice.sellerSnapshot.tradeName
      ? `Legal Name: ${invoice.sellerSnapshot.name}`
      : "Electronics & Home Appliances Showroom",
    pdf.left + 14,
    pdf.y - 36,
    { font: "F1", size: 8.5, rgb: [0.82, 0.86, 0.94] }
  );

  pdf.drawText(docTitle, pdf.right - 14, pdf.y - 20, {
    font: "F2",
    size: 12,
    align: "right",
    rgb: [1, 1, 1],
  });
  pdf.drawText(
    `Original for Recipient`,
    pdf.right - 14,
    pdf.y - 34,
    { font: "F1", size: 8, align: "right", rgb: [0.82, 0.86, 0.94] }
  );

  pdf.y -= 60;

  // Seller & Invoice Metadata two-column block
  const sellerLines: string[] = [];
  if (invoice.sellerSnapshot.address) {
    sellerLines.push(...wrapText(invoice.sellerSnapshot.address, 48));
  } else {
    sellerLines.push("Sakoli (near Bhandara), Maharashtra, India");
  }
  if (invoice.sellerSnapshot.state) {
    sellerLines.push(
      `State: ${invoice.sellerSnapshot.state}${invoice.sellerSnapshot.stateCode ? ` (Code ${invoice.sellerSnapshot.stateCode})` : ""}`
    );
  }
  if (invoice.sellerSnapshot.gstin) {
    sellerLines.push(`GSTIN: ${invoice.sellerSnapshot.gstin}`);
  }
  if (invoice.sellerSnapshot.phone) {
    sellerLines.push(`Phone: ${invoice.sellerSnapshot.phone}`);
  }
  if (invoice.sellerSnapshot.email) {
    sellerLines.push(`Email: ${invoice.sellerSnapshot.email}`);
  }

  const metaLines: [string, string][] = [
    [isCreditNote ? "Credit Note No." : "Invoice No.", invoice.invoiceNumber ?? "DRAFT"],
    ["Issue Date", formatInvoiceDateIST(invoice.issuedAt ?? invoice.createdAt)],
    ["Financial Year", invoice.financialYear],
    ["Order Reference", invoice.orderNumberSnapshot ?? "-"],
  ];
  if (isCreditNote && invoice.parentInvoiceNumber) {
    metaLines.push(["Against Invoice", invoice.parentInvoiceNumber]);
  }
  metaLines.push([
    "Place of Supply",
    `${invoice.placeOfSupplyState ?? "Maharashtra"} (${invoice.placeOfSupplyCode ?? "27"})`,
  ]);
  metaLines.push([
    "Fulfillment",
    invoice.buyerSnapshot.fulfillmentType === "store_pickup"
      ? "Showroom Pickup (Sakoli)"
      : "Home Delivery",
  ]);
  metaLines.push([
    "Payment",
    `${(invoice.buyerSnapshot.paymentMethod || "COD").toUpperCase()} (${(invoice.buyerSnapshot.paymentStatus || "unpaid").replace(/_/g, " ")})`,
  ]);

  const topBlockStartY = pdf.y;
  let sellerY = topBlockStartY;
  pdf.drawText("FROM (SELLER)", pdf.left, sellerY, {
    font: "F2",
    size: 8,
    rgb: [0.35, 0.4, 0.5],
  });
  sellerY -= 12;
  for (const line of sellerLines) {
    pdf.drawText(line, pdf.left, sellerY, { font: "F1", size: 8.5 });
    sellerY -= 11.5;
  }

  let metaY = topBlockStartY;
  const metaLabelX = pdf.left + 290;
  for (const [label, value] of metaLines) {
    pdf.drawText(`${label}:`, metaLabelX, metaY, {
      font: "F2",
      size: 8.5,
      rgb: [0.32, 0.36, 0.44],
    });
    pdf.drawText(value, pdf.right, metaY, {
      font: "F1",
      size: 8.5,
      align: "right",
    });
    metaY -= 12;
  }

  pdf.y = Math.min(sellerY, metaY) - 10;
  pdf.drawLine(pdf.left, pdf.y, pdf.right, pdf.y);
  pdf.y -= 14;

  // Composition legal banner if applicable
  if (isComposition && !isCreditNote) {
    pdf.drawFilledRect(pdf.left, pdf.y - 16, pdf.contentWidth, 18, [0.97, 0.95, 0.88]);
    pdf.drawText(
      "Composition taxable person, not eligible to collect tax on supplies.",
      pdf.left + 8,
      pdf.y - 11,
      { font: "F2", size: 8.5, rgb: [0.45, 0.3, 0.05] }
    );
    pdf.y -= 26;
  }

  if (isCreditNote && invoice.creditNoteReason) {
    pdf.drawFilledRect(pdf.left, pdf.y - 18, pdf.contentWidth, 20, [0.99, 0.93, 0.93]);
    pdf.drawText(
      `Credit Note Reason: ${invoice.creditNoteReason}`,
      pdf.left + 8,
      pdf.y - 12,
      { font: "F2", size: 8.5, rgb: [0.6, 0.12, 0.12] }
    );
    pdf.y -= 28;
  }

  // Buyer Billing & Shipping Address Block
  const buyerStartY = pdf.y;
  const bAddr = invoice.buyerSnapshot.billingAddress;
  const sAddr = invoice.buyerSnapshot.shippingAddress;

  const formatAddr = (a: typeof bAddr) => {
    const out: string[] = [];
    const line1 = [a?.line1, a?.line2].filter(Boolean).join(", ");
    if (line1) out.push(...wrapText(line1, 42));
    if (a?.landmark) out.push(...wrapText(`Landmark: ${a.landmark}`, 42));
    const cityLine = [a?.city, a?.state, a?.pincode ? `- ${a.pincode}` : ""]
      .filter(Boolean)
      .join(", ");
    if (cityLine) out.push(cityLine);
    return out;
  };

  let leftBuyerY = buyerStartY;
  pdf.drawText("BILL TO (CUSTOMER)", pdf.left, leftBuyerY, {
    font: "F2",
    size: 8,
    rgb: [0.35, 0.4, 0.5],
  });
  leftBuyerY -= 12;
  pdf.drawText(invoice.buyerSnapshot.name || "Customer", pdf.left, leftBuyerY, {
    font: "F2",
    size: 9.5,
  });
  leftBuyerY -= 12;
  if (invoice.buyerSnapshot.gstin) {
    pdf.drawText(`Customer GSTIN: ${invoice.buyerSnapshot.gstin}`, pdf.left, leftBuyerY, {
      font: "F2",
      size: 8.5,
    });
    leftBuyerY -= 11.5;
  }
  for (const line of formatAddr(bAddr)) {
    pdf.drawText(line, pdf.left, leftBuyerY, { font: "F1", size: 8.5 });
    leftBuyerY -= 11.5;
  }
  if (invoice.buyerSnapshot.phone) {
    pdf.drawText(`Mobile: ${invoice.buyerSnapshot.phone}`, pdf.left, leftBuyerY, {
      font: "F1",
      size: 8.5,
    });
    leftBuyerY -= 11.5;
  }
  if (invoice.buyerSnapshot.email) {
    pdf.drawText(`Email: ${invoice.buyerSnapshot.email}`, pdf.left, leftBuyerY, {
      font: "F1",
      size: 8.5,
    });
    leftBuyerY -= 11.5;
  }

  let rightBuyerY = buyerStartY;
  const shipX = pdf.left + 275;
  pdf.drawText(
    invoice.buyerSnapshot.fulfillmentType === "store_pickup"
      ? "PICKUP LOCATION"
      : "SHIP TO (DELIVERY ADDRESS)",
    shipX,
    rightBuyerY,
    { font: "F2", size: 8, rgb: [0.35, 0.4, 0.5] }
  );
  rightBuyerY -= 12;
  if (invoice.buyerSnapshot.fulfillmentType === "store_pickup") {
    pdf.drawText("Gonal Showroom, Sakoli", shipX, rightBuyerY, {
      font: "F2",
      size: 9,
    });
    rightBuyerY -= 12;
    pdf.drawText("Customer self-collection (Rs. 0.00 delivery)", shipX, rightBuyerY, {
      font: "F1",
      size: 8.5,
    });
    rightBuyerY -= 11.5;
  } else {
    pdf.drawText(
      sAddr?.recipientName || invoice.buyerSnapshot.name || "Customer",
      shipX,
      rightBuyerY,
      { font: "F2", size: 9 }
    );
    rightBuyerY -= 12;
    for (const line of formatAddr(sAddr)) {
      pdf.drawText(line, shipX, rightBuyerY, { font: "F1", size: 8.5 });
      rightBuyerY -= 11.5;
    }
  }

  pdf.y = Math.min(leftBuyerY, rightBuyerY) - 12;

  // Line items table header
  const drawTableHeader = () => {
    pdf.drawFilledRect(pdf.left, pdf.y - 18, pdf.contentWidth, 20, [0.94, 0.95, 0.97]);
    pdf.drawLine(pdf.left, pdf.y + 2, pdf.right, pdf.y + 2, 0.7, [0.7, 0.74, 0.8]);
    pdf.drawLine(pdf.left, pdf.y - 18, pdf.right, pdf.y - 18, 0.7, [0.7, 0.74, 0.8]);

    const hY = pdf.y - 11;
    if (isGstTaxInvoice) {
      pdf.drawText("#", pdf.left + 4, hY, { font: "F2", size: 8 });
      pdf.drawText("Item & SKU", pdf.left + 20, hY, { font: "F2", size: 8 });
      pdf.drawText("HSN", pdf.left + 205, hY, { font: "F2", size: 8 });
      pdf.drawText("Qty", pdf.left + 258, hY, { font: "F2", size: 8, align: "right" });
      pdf.drawText("Taxable", pdf.left + 328, hY, { font: "F2", size: 8, align: "right" });
      pdf.drawText("GST %", pdf.left + 372, hY, { font: "F2", size: 8, align: "right" });
      pdf.drawText(invoice.isInterstate ? "IGST" : "CGST+SGST", pdf.left + 444, hY, {
        font: "F2",
        size: 8,
        align: "right",
      });
      pdf.drawText("Total", pdf.right - 4, hY, { font: "F2", size: 8, align: "right" });
    } else {
      pdf.drawText("#", pdf.left + 4, hY, { font: "F2", size: 8 });
      pdf.drawText("Item Description & SKU", pdf.left + 24, hY, { font: "F2", size: 8 });
      pdf.drawText("Qty", pdf.left + 310, hY, { font: "F2", size: 8, align: "right" });
      pdf.drawText("Rate", pdf.left + 385, hY, { font: "F2", size: 8, align: "right" });
      pdf.drawText("Discount", pdf.left + 446, hY, { font: "F2", size: 8, align: "right" });
      pdf.drawText("Amount", pdf.right - 4, hY, { font: "F2", size: 8, align: "right" });
    }
    pdf.y -= 26;
  };

  drawTableHeader();

  invoice.lineItems.forEach((item, idx) => {
    const titleLines = wrapText(item.title, isGstTaxInvoice ? 32 : 46);
    const rowHeight = Math.max(22, titleLines.length * 10.5 + 12);
    pdf.ensureSpace(rowHeight + 10);

    const rowY = pdf.y;
    pdf.drawText(String(idx + 1), pdf.left + 4, rowY, { font: "F1", size: 8.5 });

    let tY = rowY;
    for (const tl of titleLines) {
      pdf.drawText(tl, pdf.left + (isGstTaxInvoice ? 20 : 24), tY, {
        font: "F2",
        size: 8.5,
      });
      tY -= 10.5;
    }
    pdf.drawText(`SKU: ${item.sku}`, pdf.left + (isGstTaxInvoice ? 20 : 24), tY, {
      font: "F1",
      size: 7.5,
      rgb: [0.42, 0.46, 0.54],
    });

    if (isGstTaxInvoice) {
      pdf.drawText(item.hsnCode || "-", pdf.left + 205, rowY, { font: "F1", size: 8 });
      pdf.drawText(String(item.quantity), pdf.left + 258, rowY, {
        font: "F1",
        size: 8.5,
        align: "right",
      });
      pdf.drawText(item.taxableValue.toFixed(2), pdf.left + 328, rowY, {
        font: "F1",
        size: 8.5,
        align: "right",
      });
      pdf.drawText(`${item.gstRate.toFixed(0)}%`, pdf.left + 372, rowY, {
        font: "F1",
        size: 8.5,
        align: "right",
      });
      const itemTax = invoice.isInterstate
        ? item.igstAmount
        : item.cgstAmount + item.sgstAmount;
      pdf.drawText(itemTax.toFixed(2), pdf.left + 444, rowY, {
        font: "F1",
        size: 8.5,
        align: "right",
      });
      pdf.drawText(item.lineTotal.toFixed(2), pdf.right - 4, rowY, {
        font: "F2",
        size: 8.5,
        align: "right",
      });
    } else {
      pdf.drawText(String(item.quantity), pdf.left + 310, rowY, {
        font: "F1",
        size: 8.5,
        align: "right",
      });
      pdf.drawText(item.unitPrice.toFixed(2), pdf.left + 385, rowY, {
        font: "F1",
        size: 8.5,
        align: "right",
      });
      pdf.drawText(
        item.discountShare > 0 ? `-${item.discountShare.toFixed(2)}` : "0.00",
        pdf.left + 446,
        rowY,
        { font: "F1", size: 8.5, align: "right" }
      );
      pdf.drawText(item.lineTotal.toFixed(2), pdf.right - 4, rowY, {
        font: "F2",
        size: 8.5,
        align: "right",
      });
    }

    pdf.y -= rowHeight;
    pdf.drawLine(pdf.left, pdf.y + 4, pdf.right, pdf.y + 4, 0.4, [0.88, 0.9, 0.93]);
  });

  // Delivery charge row if > 0
  if (invoice.deliveryTotal > 0) {
    pdf.ensureSpace(24);
    const dY = pdf.y;
    pdf.drawText("Delivery & Handling Charges", pdf.left + (isGstTaxInvoice ? 20 : 24), dY, {
      font: "F1",
      size: 8.5,
    });
    if (isGstTaxInvoice) {
      pdf.drawText(invoice.deliverySacCode || "996812", pdf.left + 205, dY, {
        font: "F1",
        size: 8,
      });
      pdf.drawText("1", pdf.left + 258, dY, { font: "F1", size: 8.5, align: "right" });
      pdf.drawText(invoice.deliveryTaxable.toFixed(2), pdf.left + 328, dY, {
        font: "F1",
        size: 8.5,
        align: "right",
      });
      pdf.drawText(`${invoice.deliveryGstRate.toFixed(0)}%`, pdf.left + 372, dY, {
        font: "F1",
        size: 8.5,
        align: "right",
      });
      const delTax = invoice.isInterstate
        ? invoice.deliveryIgst
        : invoice.deliveryCgst + invoice.deliverySgst;
      pdf.drawText(delTax.toFixed(2), pdf.left + 444, dY, {
        font: "F1",
        size: 8.5,
        align: "right",
      });
      pdf.drawText(invoice.deliveryTotal.toFixed(2), pdf.right - 4, dY, {
        font: "F2",
        size: 8.5,
        align: "right",
      });
    } else {
      pdf.drawText(invoice.deliveryTotal.toFixed(2), pdf.right - 4, dY, {
        font: "F2",
        size: 8.5,
        align: "right",
      });
    }
    pdf.y -= 18;
    pdf.drawLine(pdf.left, pdf.y + 4, pdf.right, pdf.y + 4, 0.4, [0.88, 0.9, 0.93]);
  }

  pdf.y -= 10;
  pdf.ensureSpace(140);

  // Totals summary box (right) + Amount in words (left)
  const summaryStartY = pdf.y;

  const wordsLines = wrapText(amountToIndianWords(invoice.grandTotal), 44);
  let wordsY = summaryStartY;
  pdf.drawText("AMOUNT IN WORDS", pdf.left, wordsY, {
    font: "F2",
    size: 8,
    rgb: [0.35, 0.4, 0.5],
  });
  wordsY -= 12;
  for (const wl of wordsLines) {
    pdf.drawText(wl, pdf.left, wordsY, { font: "F2", size: 8.5 });
    wordsY -= 11.5;
  }

  if (invoice.notes) {
    wordsY -= 8;
    pdf.drawText("NOTES & DECLARATION", pdf.left, wordsY, {
      font: "F2",
      size: 8,
      rgb: [0.35, 0.4, 0.5],
    });
    wordsY -= 11;
    for (const nl of wrapText(invoice.notes, 48).slice(0, 4)) {
      pdf.drawText(nl, pdf.left, wordsY, {
        font: "F1",
        size: 8,
        rgb: [0.32, 0.36, 0.44],
      });
      wordsY -= 10.5;
    }
  }

  const totalsRows: [string, string, boolean?][] = [];
  if (isGstTaxInvoice) {
    totalsRows.push(["Taxable Value", fmtRs(invoice.taxableSubtotal)]);
    if (invoice.discountTotal > 0) {
      totalsRows.push(["Discount Applied", `-${fmtRs(invoice.discountTotal)}`]);
    }
    if (invoice.isInterstate) {
      totalsRows.push(["IGST Total", fmtRs(invoice.igstTotal)]);
    } else {
      totalsRows.push(["CGST Total", fmtRs(invoice.cgstTotal)]);
      totalsRows.push(["SGST Total", fmtRs(invoice.sgstTotal)]);
    }
  } else {
    totalsRows.push(["Subtotal (Net)", fmtRs(invoice.taxableSubtotal)]);
    if (invoice.discountTotal > 0) {
      totalsRows.push(["Discount Applied", `-${fmtRs(invoice.discountTotal)}`]);
    }
  }
  if (Math.abs(invoice.roundOff) >= 0.005) {
    totalsRows.push([
      "Round Off",
      `${invoice.roundOff >= 0 ? "+" : "-"}${fmtRs(Math.abs(invoice.roundOff))}`,
    ]);
  }
  totalsRows.push([
    isCreditNote ? "Total Credit Value" : "Grand Total",
    fmtRs(invoice.grandTotal),
    true,
  ]);

  let totalsY = summaryStartY;
  const totLabelX = pdf.left + 305;
  for (const [label, val, bold] of totalsRows) {
    if (bold) {
      pdf.drawFilledRect(totLabelX - 6, totalsY - 5, pdf.right - totLabelX + 10, 18, [0.94, 0.95, 0.98]);
      pdf.drawText(label, totLabelX, totalsY, { font: "F2", size: 9.5 });
      pdf.drawText(val, pdf.right - 2, totalsY, {
        font: "F2",
        size: 9.5,
        align: "right",
      });
      totalsY -= 20;
    } else {
      pdf.drawText(label, totLabelX, totalsY, {
        font: "F1",
        size: 8.5,
        rgb: [0.32, 0.36, 0.44],
      });
      pdf.drawText(val, pdf.right - 2, totalsY, {
        font: "F1",
        size: 8.5,
        align: "right",
      });
      totalsY -= 13;
    }
  }

  pdf.y = Math.min(wordsY, totalsY) - 20;
  pdf.drawLine(pdf.left, pdf.y, pdf.right, pdf.y);
  pdf.y -= 16;

  // Signatory & Computer-generated footer
  pdf.drawText(
    `For ${invoice.sellerSnapshot.name || "Gonal"}`,
    pdf.right,
    pdf.y,
    { font: "F2", size: 9, align: "right" }
  );
  pdf.drawText(
    "This is a computer-generated document and does not require a physical signature.",
    pdf.left,
    pdf.y - 14,
    { font: "F1", size: 7.5, rgb: [0.45, 0.49, 0.56] }
  );
  pdf.drawText("Authorized Signatory", pdf.right, pdf.y - 26, {
    font: "F1",
    size: 8,
    align: "right",
    rgb: [0.42, 0.46, 0.54],
  });

  return pdf.toBuffer();
}
