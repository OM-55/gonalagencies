import {
  isValidIndianGstin,
  resolveIndianState,
  type BillingSettingsRecord,
  type InvoiceDocType,
  type InvoiceLineItemSnapshot,
  type InvoiceRecord,
} from "./types";

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface ComputeInvoiceItemInput {
  orderItemId?: string | null;
  productId?: string | null;
  title: string;
  sku: string;
  hsnCode?: string | null;
  gstRate?: number | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface ComputeInvoiceInput {
  settings: BillingSettingsRecord;
  items: ComputeInvoiceItemInput[];
  discountAmount: number;
  deliveryFee: number;
  orderTotalAmount: number;
  fulfillmentType: "delivery" | "store_pickup";
  buyerState?: string | null;
}

export interface ComputedInvoiceTotals {
  docType: Exclude<InvoiceDocType, "credit_note">;
  placeOfSupplyState: string;
  placeOfSupplyCode: string;
  isInterstate: boolean;
  lineItems: InvoiceLineItemSnapshot[];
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
}

/**
 * Pure, legally configurable Indian billing & GST calculation engine.
 * - `unregistered_retail` -> Retail Bill (`retail_bill`), 0 tax collected.
 * - `gst_composition` -> Bill of Supply (`bill_of_supply`), 0 tax collected (requires confirmed GSTIN).
 * - `gst_regular` -> Tax Invoice (`tax_invoice`), CGST+SGST (intra-state) or IGST (inter-state).
 *   When `pricesIncludeGst = true` (default retail MRP pricing), GST is reverse-extracted
 *   so `grandTotal` ALWAYS matches the customer's checkout `orderTotalAmount`.
 */
export function computeOrderInvoiceTotals(
  input: ComputeInvoiceInput
): ComputedInvoiceTotals {
  const { settings, items } = input;

  if (!items || items.length === 0) {
    throw new Error("Cannot generate an invoice for an order with zero line items.");
  }

  const sellerState = resolveIndianState(settings.stateCode || settings.stateName, {
    code: "27",
    name: "Maharashtra",
  });

  // For showroom pickup at Sakoli, Place of Supply is the showroom state (Maharashtra 27).
  // For home delivery, Place of Supply is the customer's delivery state.
  const pos =
    input.fulfillmentType === "store_pickup"
      ? sellerState
      : resolveIndianState(input.buyerState, sellerState);

  const isInterstate = pos.code !== sellerState.code;

  if (settings.taxRegime !== "unregistered_retail") {
    if (!settings.gstRegistrationConfirmed || !isValidIndianGstin(settings.gstin)) {
      throw new Error(
        "GST registration is not confirmed or GSTIN is invalid. Confirm your GSTIN in Admin -> Billing Settings before issuing GST documents."
      );
    }
  }

  const docType: Exclude<InvoiceDocType, "credit_note"> =
    settings.taxRegime === "gst_regular"
      ? "tax_invoice"
      : settings.taxRegime === "gst_composition"
        ? "bill_of_supply"
        : "retail_bill";

  const collectGst = settings.taxRegime === "gst_regular";
  const grossSubtotal = round2(
    items.reduce((sum, item) => sum + Math.max(0, Number(item.lineTotal) || 0), 0)
  );
  const safeDiscount = Math.min(
    grossSubtotal,
    Math.max(0, round2(Number(input.discountAmount) || 0))
  );
  const safeDeliveryFee = Math.max(0, round2(Number(input.deliveryFee) || 0));

  // Distribute order-level discount proportionally across items (exact last-item remainder)
  let remainingDiscount = safeDiscount;
  let highestItemGstRate = 0;

  const computedItems: InvoiceLineItemSnapshot[] = items.map((item, idx) => {
    const qty = Math.max(1, Math.trunc(item.quantity));
    const grossAmount = round2(Math.max(0, Number(item.lineTotal) || 0));
    const isLast = idx === items.length - 1;

    let discountShare = 0;
    if (safeDiscount > 0 && grossSubtotal > 0) {
      discountShare = isLast
        ? round2(remainingDiscount)
        : round2((safeDiscount * grossAmount) / grossSubtotal);
      discountShare = Math.min(grossAmount, Math.max(0, discountShare));
      remainingDiscount = round2(Math.max(0, remainingDiscount - discountShare));
    }

    const netAmount = round2(Math.max(0, grossAmount - discountShare));
    const effectiveRate = collectGst
      ? round2(
          Math.max(
            0,
            Math.min(
              100,
              item.gstRate !== null && item.gstRate !== undefined
                ? Number(item.gstRate)
                : Number(settings.defaultGstRate || 0)
            )
          )
        )
      : 0;

    if (effectiveRate > highestItemGstRate) {
      highestItemGstRate = effectiveRate;
    }

    let taxableValue = netAmount;
    let totalItemTax = 0;
    let lineTotal = netAmount;

    if (collectGst && effectiveRate > 0) {
      if (settings.pricesIncludeGst) {
        taxableValue = round2(netAmount / (1 + effectiveRate / 100));
        totalItemTax = round2(netAmount - taxableValue);
        lineTotal = netAmount;
      } else {
        taxableValue = netAmount;
        totalItemTax = round2((netAmount * effectiveRate) / 100);
        lineTotal = round2(taxableValue + totalItemTax);
      }
    }

    let cgstRate = 0;
    let sgstRate = 0;
    let igstRate = 0;
    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;

    if (collectGst && effectiveRate > 0) {
      if (isInterstate) {
        igstRate = effectiveRate;
        igstAmount = totalItemTax;
      } else {
        cgstRate = round2(effectiveRate / 2);
        sgstRate = round2(effectiveRate - cgstRate);
        cgstAmount = round2(totalItemTax / 2);
        sgstAmount = round2(totalItemTax - cgstAmount);
      }
    }

    return {
      orderItemId: item.orderItemId ?? null,
      productId: item.productId ?? null,
      title: item.title,
      sku: item.sku,
      hsnCode: item.hsnCode?.trim() || null,
      quantity: qty,
      unitPrice: round2(Math.max(0, Number(item.unitPrice) || 0)),
      grossAmount,
      discountShare,
      taxableValue,
      gstRate: effectiveRate,
      cgstRate,
      cgstAmount,
      sgstRate,
      sgstAmount,
      igstRate,
      igstAmount,
      lineTotal,
    };
  });

  // Delivery charge tax treatment
  let deliveryGstRate = 0;
  if (collectGst && safeDeliveryFee > 0) {
    if (settings.deliveryGstMode === "fixed_rate") {
      deliveryGstRate = round2(Math.max(0, Math.min(100, settings.deliveryGstRate || 0)));
    } else if (settings.deliveryGstMode === "highest_item_rate") {
      deliveryGstRate = highestItemGstRate;
    } else {
      deliveryGstRate = 0;
    }
  }

  let deliveryTaxable = safeDeliveryFee;
  let deliveryTax = 0;
  let deliveryTotal = safeDeliveryFee;

  if (collectGst && safeDeliveryFee > 0 && deliveryGstRate > 0) {
    if (settings.pricesIncludeGst) {
      deliveryTaxable = round2(safeDeliveryFee / (1 + deliveryGstRate / 100));
      deliveryTax = round2(safeDeliveryFee - deliveryTaxable);
      deliveryTotal = safeDeliveryFee;
    } else {
      deliveryTaxable = safeDeliveryFee;
      deliveryTax = round2((safeDeliveryFee * deliveryGstRate) / 100);
      deliveryTotal = round2(deliveryTaxable + deliveryTax);
    }
  }

  const deliveryCgst =
    collectGst && deliveryTax > 0 && !isInterstate ? round2(deliveryTax / 2) : 0;
  const deliverySgst =
    collectGst && deliveryTax > 0 && !isInterstate
      ? round2(deliveryTax - deliveryCgst)
      : 0;
  const deliveryIgst = collectGst && deliveryTax > 0 && isInterstate ? deliveryTax : 0;

  const itemsTaxable = round2(
    computedItems.reduce((s, i) => s + i.taxableValue, 0)
  );
  const itemsCgst = round2(computedItems.reduce((s, i) => s + i.cgstAmount, 0));
  const itemsSgst = round2(computedItems.reduce((s, i) => s + i.sgstAmount, 0));
  const itemsIgst = round2(computedItems.reduce((s, i) => s + i.igstAmount, 0));

  const taxableSubtotal = round2(itemsTaxable + deliveryTaxable);
  const cgstTotal = round2(itemsCgst + deliveryCgst);
  const sgstTotal = round2(itemsSgst + deliverySgst);
  const igstTotal = round2(itemsIgst + deliveryIgst);
  const taxTotal = round2(cgstTotal + sgstTotal + igstTotal);

  const exactComputedGrand = round2(taxableSubtotal + taxTotal);
  const targetGrand =
    settings.pricesIncludeGst || !collectGst
      ? round2(Math.max(0, Number(input.orderTotalAmount) || exactComputedGrand))
      : exactComputedGrand;

  const roundOff = round2(targetGrand - exactComputedGrand);
  const grandTotal = round2(exactComputedGrand + roundOff);

  return {
    docType,
    placeOfSupplyState: pos.name,
    placeOfSupplyCode: pos.code,
    isInterstate,
    lineItems: computedItems,
    taxableSubtotal,
    discountTotal: safeDiscount,
    cgstTotal,
    sgstTotal,
    igstTotal,
    taxTotal,
    deliverySacCode: safeDeliveryFee > 0 ? settings.deliverySacCode || "996812" : null,
    deliveryGstRate,
    deliveryTaxable,
    deliveryCgst,
    deliverySgst,
    deliveryIgst,
    deliveryTotal,
    roundOff,
    grandTotal,
  };
}

export interface ComputedCreditNoteTotals {
  taxableSubtotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  taxTotal: number;
  deliveryTaxable: number;
  deliveryCgst: number;
  deliverySgst: number;
  deliveryIgst: number;
  deliveryTotal: number;
  roundOff: number;
  grandTotal: number;
  lineItems: InvoiceLineItemSnapshot[];
}

/**
 * Computes proportional Credit Note taxable & GST reversal breakdown from a
 * parent issued invoice so full or partial returns/cancellations stay balanced.
 */
export function computeCreditNoteTotals(
  parent: InvoiceRecord,
  creditAmount: number,
  reason: string
): ComputedCreditNoteTotals {
  const safeCredit = round2(Math.max(0, creditAmount));
  if (safeCredit <= 0) {
    throw new Error("Credit Note amount must be greater than ₹0.");
  }
  if (parent.grandTotal <= 0) {
    throw new Error("Parent invoice has zero grand total.");
  }

  const ratio = Math.min(1, safeCredit / parent.grandTotal);
  const isFullCredit = Math.abs(safeCredit - parent.grandTotal) < 0.01;

  if (isFullCredit) {
    return {
      taxableSubtotal: parent.taxableSubtotal,
      cgstTotal: parent.cgstTotal,
      sgstTotal: parent.sgstTotal,
      igstTotal: parent.igstTotal,
      taxTotal: parent.taxTotal,
      deliveryTaxable: parent.deliveryTaxable,
      deliveryCgst: parent.deliveryCgst,
      deliverySgst: parent.deliverySgst,
      deliveryIgst: parent.deliveryIgst,
      deliveryTotal: parent.deliveryTotal,
      roundOff: parent.roundOff,
      grandTotal: parent.grandTotal,
      lineItems: parent.lineItems,
    };
  }

  const cgstTotal = round2(parent.cgstTotal * ratio);
  const sgstTotal = round2(parent.sgstTotal * ratio);
  const igstTotal = round2(parent.igstTotal * ratio);
  const taxTotal = round2(cgstTotal + sgstTotal + igstTotal);
  const taxableSubtotal = round2(Math.max(0, safeCredit - taxTotal));

  const singleSummaryLine: InvoiceLineItemSnapshot = {
    title: `Partial Credit Adjustment — ${reason.slice(0, 120)}`,
    sku: parent.invoiceNumber ?? "CREDIT",
    hsnCode: null,
    quantity: 1,
    unitPrice: safeCredit,
    grossAmount: safeCredit,
    discountShare: 0,
    taxableValue: taxableSubtotal,
    gstRate:
      taxableSubtotal > 0 && taxTotal > 0
        ? round2((taxTotal / taxableSubtotal) * 100)
        : 0,
    cgstRate:
      taxableSubtotal > 0 && cgstTotal > 0
        ? round2((cgstTotal / taxableSubtotal) * 100)
        : 0,
    cgstAmount: cgstTotal,
    sgstRate:
      taxableSubtotal > 0 && sgstTotal > 0
        ? round2((sgstTotal / taxableSubtotal) * 100)
        : 0,
    sgstAmount: sgstTotal,
    igstRate:
      taxableSubtotal > 0 && igstTotal > 0
        ? round2((igstTotal / taxableSubtotal) * 100)
        : 0,
    igstAmount: igstTotal,
    lineTotal: safeCredit,
  };

  return {
    taxableSubtotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    taxTotal,
    deliveryTaxable: 0,
    deliveryCgst: 0,
    deliverySgst: 0,
    deliveryIgst: 0,
    deliveryTotal: 0,
    roundOff: 0,
    grandTotal: safeCredit,
    lineItems: [singleSummaryLine],
  };
}
