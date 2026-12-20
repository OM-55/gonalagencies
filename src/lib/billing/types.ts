export type BillingTaxRegime =
  | "unregistered_retail"
  | "gst_regular"
  | "gst_composition";

export type InvoiceDocType =
  | "retail_bill"
  | "bill_of_supply"
  | "tax_invoice"
  | "credit_note";

export type DeliveryGstMode = "exempt" | "fixed_rate" | "highest_item_rate";

export interface BillingSettingsRecord {
  taxRegime: BillingTaxRegime;
  gstRegistrationConfirmed: boolean;
  legalName: string;
  tradeName: string;
  gstin: string | null;
  registeredAddress: string | null;
  stateName: string;
  stateCode: string;
  pricesIncludeGst: boolean;
  defaultGstRate: number;
  invoicePrefix: string;
  creditNotePrefix: string;
  autoGenerateOnDelivery: boolean;
  deliverySacCode: string;
  deliveryGstMode: DeliveryGstMode;
  deliveryGstRate: number;
  invoiceFooterNotes: string | null;
  bankDetailsText: string | null;
  authorizedSignatoryName: string | null;
  defaultReturnWindowDays: number;
  warrantyStartPolicy:
    | "invoice_then_delivery"
    | "delivery_date"
    | "invoice_date"
    | "order_date";
  updatedAt?: string;
}

export interface BillingSequenceRecord {
  docType: "invoice" | "credit_note";
  financialYear: string;
  lastNumber: number;
  nextNumber: number;
}

export interface InvoicePartySnapshot {
  name: string;
  tradeName?: string | null;
  gstin?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  stateCode?: string | null;
  pincode?: string | null;
  phone?: string | null;
  email?: string | null;
}

export interface InvoiceBuyerSnapshot {
  name: string;
  phone: string;
  email?: string | null;
  gstin?: string | null;
  billingAddress: {
    line1?: string | null;
    line2?: string | null;
    landmark?: string | null;
    city?: string | null;
    state?: string | null;
    pincode?: string | null;
  };
  shippingAddress: {
    recipientName?: string | null;
    phone?: string | null;
    line1?: string | null;
    line2?: string | null;
    landmark?: string | null;
    city?: string | null;
    state?: string | null;
    pincode?: string | null;
  };
  fulfillmentType: "delivery" | "store_pickup";
  paymentMethod: string;
  paymentStatus: string;
}

export interface InvoiceLineItemSnapshot {
  orderItemId?: string | null;
  productId?: string | null;
  title: string;
  sku: string;
  hsnCode: string | null;
  quantity: number;
  unitPrice: number;
  grossAmount: number;
  discountShare: number;
  taxableValue: number;
  gstRate: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  lineTotal: number;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string | null;
  docType: InvoiceDocType;
  financialYear: string;
  sequenceNumber: number | null;
  orderId: string | null;
  orderNumberSnapshot: string | null;
  inStoreSaleId: string | null;
  parentInvoiceId: string | null;
  parentInvoiceNumber?: string | null;
  userId: string | null;
  status: "issued" | "failed";
  failureReason: string | null;
  taxRegimeSnapshot: BillingTaxRegime;
  pricesIncludeGstSnapshot: boolean;
  sellerSnapshot: InvoicePartySnapshot;
  buyerSnapshot: InvoiceBuyerSnapshot;
  placeOfSupplyState: string | null;
  placeOfSupplyCode: string | null;
  isInterstate: boolean;
  taxableSubtotal: number;
  discountTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  taxTotal: number;
  deliverySacCode: string | null;
  deliveryGstRate: number;
  deliveryTaxable: number;
  deliveryCgst: number;
  deliverySgst: number;
  deliveryIgst: number;
  deliveryTotal: number;
  roundOff: number;
  grandTotal: number;
  lineItems: InvoiceLineItemSnapshot[];
  creditNoteReason: string | null;
  notes: string | null;
  issuedAt: string | null;
  issuedBy: string | null;
  createdAt: string;
}

export const GST_RATE_PRESETS = [0, 5, 12, 18, 28] as const;

export const GSTIN_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const TAX_REGIME_LABELS: Record<BillingTaxRegime, string> = {
  unregistered_retail: "Unregistered Retail Bill (No GST)",
  gst_regular: "Regular GST (Tax Invoice — CGST/SGST/IGST)",
  gst_composition: "Composition GST (Bill of Supply — No Tax Collected)",
};

export const DOC_TYPE_TITLES: Record<InvoiceDocType, string> = {
  retail_bill: "RETAIL INVOICE / BILL OF SALE",
  bill_of_supply: "BILL OF SUPPLY",
  tax_invoice: "TAX INVOICE",
  credit_note: "CREDIT NOTE",
};

export const DOC_TYPE_SHORT_LABELS: Record<InvoiceDocType, string> = {
  retail_bill: "Retail Bill",
  bill_of_supply: "Bill of Supply",
  tax_invoice: "Tax Invoice",
  credit_note: "Credit Note",
};

export const INDIAN_STATE_CODES: readonly { code: string; name: string }[] = [
  { code: "01", name: "Jammu and Kashmir" },
  { code: "02", name: "Himachal Pradesh" },
  { code: "03", name: "Punjab" },
  { code: "04", name: "Chandigarh" },
  { code: "05", name: "Uttarakhand" },
  { code: "06", name: "Haryana" },
  { code: "07", name: "Delhi" },
  { code: "08", name: "Rajasthan" },
  { code: "09", name: "Uttar Pradesh" },
  { code: "10", name: "Bihar" },
  { code: "11", name: "Sikkim" },
  { code: "12", name: "Arunachal Pradesh" },
  { code: "13", name: "Nagaland" },
  { code: "14", name: "Manipur" },
  { code: "15", name: "Mizoram" },
  { code: "16", name: "Tripura" },
  { code: "17", name: "Meghalaya" },
  { code: "18", name: "Assam" },
  { code: "19", name: "West Bengal" },
  { code: "20", name: "Jharkhand" },
  { code: "21", name: "Odisha" },
  { code: "22", name: "Chhattisgarh" },
  { code: "23", name: "Madhya Pradesh" },
  { code: "24", name: "Gujarat" },
  { code: "26", name: "Dadra and Nagar Haveli and Daman and Diu" },
  { code: "27", name: "Maharashtra" },
  { code: "29", name: "Karnataka" },
  { code: "30", name: "Goa" },
  { code: "31", name: "Lakshadweep" },
  { code: "32", name: "Kerala" },
  { code: "33", name: "Tamil Nadu" },
  { code: "34", name: "Puducherry" },
  { code: "35", name: "Andaman and Nicobar Islands" },
  { code: "36", name: "Telangana" },
  { code: "37", name: "Andhra Pradesh" },
  { code: "38", name: "Ladakh" },
];

const STATE_ALIASES: Record<string, string> = {
  mh: "27",
  maharastra: "27",
  maharashtra: "27",
  mp: "23",
  cg: "22",
  chattisgarh: "22",
  chhattisgarh: "22",
  up: "09",
  dl: "07",
  "new delhi": "07",
  ka: "29",
  tn: "33",
  gj: "24",
  rj: "08",
  wb: "19",
  ts: "36",
  ap: "37",
  orissa: "21",
  odisha: "21",
};

export function resolveIndianState(
  rawState: string | null | undefined,
  fallback: { code: string; name: string } = { code: "27", name: "Maharashtra" }
): { code: string; name: string } {
  const cleaned = (rawState ?? "").trim().toLowerCase().replace(/[^a-z0-9\s]/g, "");
  if (!cleaned) return fallback;

  if (/^[0-9]{2}$/.test(cleaned)) {
    const byCode = INDIAN_STATE_CODES.find((s) => s.code === cleaned);
    if (byCode) return byCode;
  }

  const aliasCode = STATE_ALIASES[cleaned];
  if (aliasCode) {
    const byAlias = INDIAN_STATE_CODES.find((s) => s.code === aliasCode);
    if (byAlias) return byAlias;
  }

  const exact = INDIAN_STATE_CODES.find(
    (s) => s.name.toLowerCase() === cleaned
  );
  if (exact) return exact;

  const partial = INDIAN_STATE_CODES.find(
    (s) =>
      s.name.toLowerCase().includes(cleaned) ||
      cleaned.includes(s.name.toLowerCase())
  );
  return partial ?? fallback;
}

export function isValidIndianGstin(gstin: string | null | undefined): boolean {
  if (!gstin) return false;
  return GSTIN_REGEX.test(gstin.trim().toUpperCase());
}

/**
 * Returns the Indian Financial Year in `YYYY-YY` format (Apr 1 – Mar 31 IST).
 * Example: 2026-12-20 -> "2026-27", 2027-02-15 -> "2026-27", 2027-04-01 -> "2027-28".
 */
export function getIndianFinancialYearIST(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === "year")?.value ?? date.getUTCFullYear());
  const month = Number(parts.find((p) => p.type === "month")?.value ?? date.getUTCMonth() + 1);

  const startYear = month >= 4 ? year : year - 1;
  const endYearTwoDigits = String((startYear + 1) % 100).padStart(2, "0");
  return `${startYear}-${endYearTwoDigits}`;
}

export function formatInvoiceDateIST(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(d);
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function twoDigitWords(n: number): string {
  if (n < 20) return ONES[n] ?? "";
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o > 0 ? `${TENS[t]} ${ONES[o]}` : TENS[t] ?? "";
}

function threeDigitWords(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (h > 0 && rem > 0) return `${ONES[h]} Hundred ${twoDigitWords(rem)}`;
  if (h > 0) return `${ONES[h]} Hundred`;
  return twoDigitWords(rem);
}

/**
 * Converts a positive INR amount to standard Indian numbering words
 * (Crore / Lakh / Thousand / Hundred / Paise).
 */
export function amountToIndianWords(amount: number): string {
  const safe = Math.max(0, Math.round(amount * 100) / 100);
  const rupees = Math.floor(safe);
  const paise = Math.round((safe - rupees) * 100);

  const parts: string[] = [];
  if (rupees === 0) {
    parts.push("Zero");
  } else {
    const crore = Math.floor(rupees / 10000000);
    const lakh = Math.floor((rupees % 10000000) / 100000);
    const thousand = Math.floor((rupees % 100000) / 1000);
    const rest = rupees % 1000;

    if (crore > 0) parts.push(`${threeDigitWords(crore)} Crore`);
    if (lakh > 0) parts.push(`${twoDigitWords(lakh)} Lakh`);
    if (thousand > 0) parts.push(`${twoDigitWords(thousand)} Thousand`);
    if (rest > 0) parts.push(threeDigitWords(rest));
  }

  let out = `Rupees ${parts.join(" ")}`;
  if (paise > 0) {
    out += ` and ${twoDigitWords(paise)} Paise`;
  }
  return `${out} Only`;
}

export const DEFAULT_BILLING_SETTINGS: BillingSettingsRecord = {
  taxRegime: "unregistered_retail",
  gstRegistrationConfirmed: false,
  legalName: "Gonal",
  tradeName: "Gonal",
  gstin: null,
  registeredAddress: null,
  stateName: "Maharashtra",
  stateCode: "27",
  pricesIncludeGst: true,
  defaultGstRate: 0,
  invoicePrefix: "GNL",
  creditNotePrefix: "CN",
  autoGenerateOnDelivery: false,
  deliverySacCode: "996812",
  deliveryGstMode: "exempt",
  deliveryGstRate: 0,
  invoiceFooterNotes:
    "Thank you for shopping with Gonal Showroom, Sakoli. Retain this bill for warranty and service assistance.",
  bankDetailsText: null,
  authorizedSignatoryName: null,
  defaultReturnWindowDays: 7,
  warrantyStartPolicy: "invoice_then_delivery",
};
