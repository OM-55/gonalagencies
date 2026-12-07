import "server-only";

import zlib from "node:zlib";
import type { AdminAnalyticsDashboardData } from "./types";

type CellValue = string | number | null | undefined;

interface SheetDefinition {
  name: string;
  headers: string[];
  rows: CellValue[][];
}

/**
 * Prevents CSV / Excel formula injection when opening untrusted product/note strings.
 */
function sanitizeSpreadsheetText(raw: string): string {
  const trimmed = raw.replace(/\r?\n/g, " ");
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

function escapeCsvCell(val: CellValue): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "number") {
    return Number.isFinite(val) ? String(val) : "";
  }
  const safe = sanitizeSpreadsheetText(String(val));
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

function buildAnalyticsSheets(
  data: AdminAnalyticsDashboardData
): SheetDefinition[] {
  const c = data.salesOrders.current;
  const p = data.salesOrders.previous;
  const sb = data.salesOrders.statusBreakdown;
  const inv = data.inventory.summary;
  const ch = data.inventory.channelComparison;
  const cu = data.customers.summary;

  return [
    {
      name: "Executive Summary",
      headers: ["Section", "Metric", "Current Period", "Previous Period", "Notes"],
      rows: [
        [
          "Report Period",
          "Date Range (IST)",
          `${data.filters.startDate} to ${data.filters.endDate}`,
          `${p.startDate} to ${p.endDate}`,
          `Granularity: ${data.filters.granularity}`,
        ],
        [
          "Sales (Online)",
          "Gross Product Sales (INR)",
          c.grossProductSales,
          p.grossProductSales,
          "Excludes cancelled, returned & refunded orders",
        ],
        ["Sales (Online)", "Order Discounts (INR)", c.discounts, "", "Order-level discounts"],
        ["Sales (Online)", "Delivery Charges (INR)", c.deliveryCharges, "", "Porter / area delivery fees"],
        [
          "Sales (Online)",
          "Net Order Value / Online Revenue (INR)",
          c.netOrderValue,
          p.netOrderValue,
          "Gross Product Sales - Discounts + Delivery Charges (Revenue, not Profit)",
        ],
        [
          "Sales (Online)",
          "Delivered / Realized Revenue (INR)",
          c.deliveredRevenue,
          p.deliveredRevenue,
          "Delivered & collected showroom pickup orders only",
        ],
        [
          "Physical Showroom",
          "In-Store Counter Sales (INR)",
          c.showroomSalesRevenue,
          p.showroomSalesRevenue,
          `${c.showroomSalesUnits} unit(s) across ${c.showroomSalesCount} counter sale(s)`,
        ],
        [
          "Combined Store",
          "Total Store Revenue (Online + Showroom, INR)",
          c.combinedStoreRevenue,
          p.combinedStoreRevenue,
          "No double counting across online orders and in-store sales",
        ],
        [
          "Orders",
          "Valid Orders (Non-Cancelled)",
          c.validOrdersCount,
          p.validOrdersCount,
          `Total orders incl. cancelled: ${c.totalOrdersCount}`,
        ],
        [
          "Orders",
          "Average Order Value (INR)",
          c.averageOrderValue,
          p.averageOrderValue,
          "Net Order Value / Valid Orders",
        ],
        [
          "Financials & COD",
          "COD Collected (INR)",
          c.codCollectedAmount,
          "",
          `${c.codCollectedCount} paid COD order(s)`,
        ],
        [
          "Financials & COD",
          "COD Outstanding (INR)",
          c.codOutstandingAmount,
          "",
          `${c.codOutstandingCount} unpaid/pending COD order(s)`,
        ],
        [
          "Financials & COD",
          "Cancelled Order Value (INR)",
          c.cancelledOrderValue,
          "",
          `${c.cancelledOrderCount} cancelled order(s) — excluded from sales`,
        ],
        [
          "Financials & COD",
          "Returned / Refunded Value (INR)",
          c.refundedOrderValue,
          "",
          `${c.refundedOrderCount} order(s); partial refunds: ${c.partialRefundCount}`,
        ],
        [
          "Financials & COD",
          "Estimated Gross Profit (INR)",
          c.estimatedGrossProfit !== null ? c.estimatedGrossProfit : "Not available (no cost prices)",
          "",
          "Excludes GST/taxes, operating expenses, rent, salaries, Porter subsidies & payment fees",
        ],
        [
          "Customers",
          "Unique Buyers / New / Returning",
          `${cu.totalUniqueBuyers} (${cu.newCustomers} new, ${cu.returningCustomers} returning)`,
          "",
          `Repeat purchase rate: ${cu.repeatPurchaseRate}% · Guest orders: ${cu.guestOrders} · Registered orders: ${cu.registeredOrders}`,
        ],
        [
          "Inventory",
          "Total Units in Stock",
          inv.totalUnitsInStock,
          "",
          `Low stock: ${inv.lowStockCount} · Out of stock: ${inv.outOfStockCount} · Retail value: INR ${inv.retailStockValue}`,
        ],
      ],
    },
    {
      name: "Sales Trend",
      headers: [
        "Period Date (IST)",
        "Label",
        "Online Revenue (INR)",
        "Delivered Revenue (INR)",
        "Showroom Sales (INR)",
        "Valid Orders",
        "Cancelled Orders",
      ],
      rows: data.salesOrders.trends.map((t) => [
        t.bucketDate,
        t.label,
        t.onlineRevenue,
        t.deliveredRevenue,
        t.showroomRevenue,
        t.validOrders,
        t.cancelledOrders,
      ]),
    },
    {
      name: "Order Status",
      headers: ["Metric", "Count"],
      rows: [
        ["Total Orders", sb.totalOrders],
        ["Pending (Placed)", sb.pending],
        ["Confirmed", sb.confirmed],
        ["Preparing (Processing)", sb.processing],
        ["Dispatched", sb.dispatched],
        ["Out for Delivery", sb.outForDelivery],
        ["Delivered / Collected", sb.delivered],
        ["Cancelled", sb.cancelled],
        ["Failed Deliveries", sb.failedDeliveries],
        ["Returned / Return Requested", sb.returned],
        ["Refunded", sb.refunded],
        ["Home Delivery Orders", sb.deliveryOrders],
        ["Showroom Pickup Orders", sb.pickupOrders],
        ["COD Orders", sb.codOrders],
      ],
    },
    {
      name: "Products",
      headers: [
        "Product Name",
        "SKU",
        "Category",
        "Brand",
        "Units Sold",
        "Product Revenue (INR)",
        "Avg Selling Price (INR)",
        "Current Stock",
      ],
      rows: data.products.topByRevenue.map((item) => [
        item.name,
        item.sku,
        item.categoryName,
        item.brandName,
        item.unitsSold,
        item.revenue,
        item.asp,
        item.currentStock,
      ]),
    },
    {
      name: "Categories & Brands",
      headers: [
        "Type",
        "Name",
        "Units Sold",
        "Orders",
        "Product Revenue (INR)",
        "Revenue Share (%)",
      ],
      rows: [
        ...data.products.categories.map((cat) => [
          "Category",
          cat.categoryName,
          cat.unitsSold,
          cat.orderCount,
          cat.revenue,
          cat.sharePercent,
        ]),
        ...data.products.brands.map((br) => [
          "Brand",
          br.brandName,
          br.unitsSold,
          br.orderCount,
          br.revenue,
          br.sharePercent,
        ]),
      ],
    },
    {
      name: "Inventory & Channels",
      headers: ["Section", "Item / Reason", "SKU / Details", "Units / Delta", "Value / Notes"],
      rows: [
        [
          "Channel Comparison",
          "Online Store Sales",
          "Valid non-cancelled online orders",
          ch.onlineUnits,
          ch.onlineRevenue,
        ],
        [
          "Channel Comparison",
          "Physical Showroom Sales (Sakoli)",
          "Counter in-store sales",
          ch.showroomUnits,
          ch.showroomRevenue,
        ],
        ...data.inventory.warnings.map((w) => [
          w.stockQty <= 0 ? "Out of Stock" : "Low Stock",
          w.name,
          w.sku,
          w.stockQty,
          `Threshold: ${w.lowStockThreshold} · Selling Price: INR ${w.sellingPrice}`,
        ]),
        ...data.inventory.movementsByReason.map((m) => [
          "Stock Movement Summary",
          m.reason,
          `${m.movementCount} movement(s)`,
          m.netDelta,
          `Added: +${m.unitsAdded} / Deducted: -${m.unitsDeducted}`,
        ]),
      ],
    },
  ];
}

/**
 * Builds a clean multi-section UTF-8 CSV report with BOM and formula-injection escaping.
 */
export function buildAnalyticsCsv(data: AdminAnalyticsDashboardData): string {
  const sheets = buildAnalyticsSheets(data);
  const lines: string[] = [];

  for (const sheet of sheets) {
    lines.push(escapeCsvCell(`=== ${sheet.name.toUpperCase()} ===`));
    lines.push(sheet.headers.map(escapeCsvCell).join(","));
    for (const row of sheet.rows) {
      lines.push(row.map(escapeCsvCell).join(","));
    }
    lines.push("");
  }

  return `\uFEFF${lines.join("\r\n")}`;
}

// ============================================================================
// PURE-NODE ZERO-DEPENDENCY OOXML (.XLSX) WORKBOOK GENERATOR
// Uses Node built-in `zlib.deflateRawSync` + CRC-32 to emit genuine multi-sheet
// Excel `.xlsx` files without third-party spreadsheet dependencies or CVEs.
// ============================================================================

function xmlEscape(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function colIndexToLetter(colIdx: number): string {
  let n = colIdx + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function buildWorksheetXml(sheet: SheetDefinition): string {
  const allRows: { cells: CellValue[]; isHeader: boolean }[] = [
    { cells: sheet.headers, isHeader: true },
    ...sheet.rows.map((r) => ({ cells: r, isHeader: false })),
  ];

  const rowXmlParts: string[] = [];
  allRows.forEach((rowObj, rIdx) => {
    const rowNum = rIdx + 1;
    const cellXmlParts: string[] = [];
    rowObj.cells.forEach((val, cIdx) => {
      if (val === null || val === undefined || val === "") return;
      const ref = `${colIndexToLetter(cIdx)}${rowNum}`;
      const styleAttr = rowObj.isHeader ? ' s="1"' : "";
      if (typeof val === "number" && Number.isFinite(val)) {
        cellXmlParts.push(`<c r="${ref}"${styleAttr}><v>${val}</v></c>`);
      } else {
        const safe = xmlEscape(sanitizeSpreadsheetText(String(val)));
        cellXmlParts.push(
          `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${safe}</t></is></c>`
        );
      }
    });
    rowXmlParts.push(`<row r="${rowNum}">${cellXmlParts.join("")}</row>`);
  });

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetData>${rowXmlParts.join("")}</sheetData>` +
    `</worksheet>`
  );
}

// Standard IEEE 802.3 CRC-32 table
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipArchive(entries: { name: string; content: Buffer }[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const uncompressed = entry.content;
    const compressed = zlib.deflateRawSync(uncompressed);
    const checksum = crc32(uncompressed);

    // Local file header (30 bytes + name)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0, 6); // flags
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0, 12); // mod date
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    // Central directory header (46 bytes + name)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10); // deflate
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDirSize = centralParts.reduce((s, b) => s + b.length, 0);

  // End of Central Directory (22 bytes)
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

export function buildAnalyticsXlsx(data: AdminAnalyticsDashboardData): Buffer {
  const sheets = buildAnalyticsSheets(data);

  const sheetOverrides = sheets
    .map(
      (_, idx) =>
        `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join("");

  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    sheetOverrides +
    `</Types>`;

  const rootRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const workbookSheetsXml = sheets
    .map((s, idx) => {
      const safeName = xmlEscape(s.name.replace(/[:\\/?*\[\]]/g, " ").slice(0, 31));
      return `<sheet name="${safeName}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`;
    })
    .join("");

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets>${workbookSheetsXml}</sheets>` +
    `</workbook>`;

  const workbookRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    sheets
      .map(
        (_, idx) =>
          `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`
      )
      .join("") +
    `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  // Minimal stylesheet: style 0 = normal, style 1 = bold header with subtle fill
  const stylesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
    `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEFEFF5"/></patternFill></fill></fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>` +
    `</styleSheet>`;

  const entries: { name: string; content: Buffer }[] = [
    { name: "[Content_Types].xml", content: Buffer.from(contentTypesXml, "utf8") },
    { name: "_rels/.rels", content: Buffer.from(rootRelsXml, "utf8") },
    { name: "xl/workbook.xml", content: Buffer.from(workbookXml, "utf8") },
    { name: "xl/_rels/workbook.xml.rels", content: Buffer.from(workbookRelsXml, "utf8") },
    { name: "xl/styles.xml", content: Buffer.from(stylesXml, "utf8") },
    ...sheets.map((sheet, idx) => ({
      name: `xl/worksheets/sheet${idx + 1}.xml`,
      content: Buffer.from(buildWorksheetXml(sheet), "utf8"),
    })),
  ];

  return buildZipArchive(entries);
}
