export type ReturnRequestType = "return" | "replacement";

export type ReturnReasonCode =
  | "damaged_in_transit"
  | "defective_not_working"
  | "wrong_item_delivered"
  | "missing_parts"
  | "other";

export type ReturnRequestStatus =
  | "requested"
  | "under_review"
  | "info_requested"
  | "approved"
  | "rejected"
  | "pickup_pending"
  | "received"
  | "resolved";

export type ReturnStockAction =
  | "none"
  | "restocked"
  | "replacement_dispatched"
  | "damaged_no_restock";

export type ReturnInspectionCondition =
  | "resellable"
  | "damaged_defective"
  | "wrong_item";

export type ManualRefundStatus =
  | "not_applicable"
  | "pending"
  | "initiated"
  | "completed"
  | "rejected";

export type ManualRefundMode =
  | "cash_showroom"
  | "upi_manual"
  | "bank_transfer"
  | "store_credit";

export type WarrantyType =
  | "none"
  | "manufacturer"
  | "seller"
  | "manufacturer_and_seller";

export type WarrantyStartPolicy =
  | "invoice_then_delivery"
  | "delivery_date"
  | "invoice_date"
  | "order_date";

export type WarrantyClaimStatus =
  | "submitted"
  | "under_review"
  | "brand_service_logged"
  | "in_repair"
  | "resolved"
  | "rejected";

export type InstallationMode =
  | "not_required"
  | "brand_authorized"
  | "showroom_technician"
  | "optional";

export type ServiceRequestType = "installation" | "demo" | "service";

export type ServiceRequestStatus =
  | "requested"
  | "scheduled"
  | "assigned"
  | "in_progress"
  | "completed"
  | "cancelled";

export type ServiceFeeStatus = "free" | "pending" | "collected" | "waived";

export interface ReturnRequestRecord {
  id: string;
  returnNumber: string;
  orderId: string;
  orderNumberSnapshot: string;
  orderItemId: string;
  productId: string | null;
  productTitleSnapshot: string;
  skuSnapshot: string;
  userId: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  requestType: ReturnRequestType;
  quantity: number;
  reasonCode: ReturnReasonCode;
  description: string;
  evidencePaths: string[];
  status: ReturnRequestStatus;
  customerVisibleNote: string | null;
  adminNotes: string | null;
  inspectionCondition: ReturnInspectionCondition | null;
  stockAction: ReturnStockAction;
  stockProcessedAt: string | null;
  refundStatus: ManualRefundStatus;
  refundAmount: number;
  refundMode: ManualRefundMode | null;
  refundReference: string | null;
  refundCompletedAt: string | null;
  creditNoteId: string | null;
  processedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WarrantyRecord {
  id: string;
  warrantyNumber: string;
  orderId: string;
  orderNumberSnapshot: string;
  orderItemId: string;
  productId: string | null;
  userId: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  productTitleSnapshot: string;
  skuSnapshot: string;
  quantity: number;
  invoiceNumberSnapshot: string | null;
  serialNumber: string | null;
  warrantyType: WarrantyType;
  warrantyProvider: string | null;
  durationMonths: number;
  startDate: string;
  endDate: string | null;
  startDateSource: "invoice_date" | "delivery_date" | "order_date" | "manual_override";
  termsSnapshot: string | null;
  expiryReminderSentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WarrantyClaimRecord {
  id: string;
  claimNumber: string;
  warrantyRecordId: string;
  warrantyNumber?: string | null;
  productTitleSnapshot?: string | null;
  orderNumberSnapshot?: string | null;
  orderId: string;
  userId: string | null;
  customerName: string;
  customerPhone: string;
  issueDescription: string;
  evidencePaths: string[];
  status: WarrantyClaimStatus;
  brandServiceRef: string | null;
  adminNotes: string | null;
  resolutionNote: string | null;
  handledBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceRequestRecord {
  id: string;
  requestNumber: string;
  requestType: ServiceRequestType;
  orderId: string;
  orderNumberSnapshot: string;
  orderItemId: string | null;
  productId: string | null;
  productTitleSnapshot: string;
  userId: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  serviceAddressSnapshot: {
    line1?: string | null;
    line2?: string | null;
    landmark?: string | null;
    city?: string | null;
    state?: string | null;
    pincode?: string | null;
  };
  preferredDate: string | null;
  preferredSlot: string | null;
  issueDescription: string | null;
  installationModeSnapshot: string;
  serviceFee: number;
  feeStatus: ServiceFeeStatus;
  assignedTechnicianName: string | null;
  assignedTechnicianPhone: string | null;
  status: ServiceRequestStatus;
  serviceNotes: string | null;
  completionNotes: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const RETURN_REASON_LABELS: Record<ReturnReasonCode, string> = {
  damaged_in_transit: "Damaged during delivery / transit",
  defective_not_working: "Defective or not working properly",
  wrong_item_delivered: "Wrong model or item delivered",
  missing_parts: "Missing accessories or parts",
  other: "Other reason",
};

export const RETURN_STATUS_META: Record<
  ReturnRequestStatus,
  { label: string; variant: "info" | "warning" | "primary" | "success" | "danger" | "subtle" }
> = {
  requested: { label: "Requested", variant: "info" },
  under_review: { label: "Under Review", variant: "primary" },
  info_requested: { label: "More Info Needed", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  rejected: { label: "Rejected", variant: "danger" },
  pickup_pending: { label: "Pickup / Return Pending", variant: "warning" },
  received: { label: "Received at Showroom", variant: "primary" },
  resolved: { label: "Resolved", variant: "success" },
};

export const REFUND_STATUS_LABELS: Record<ManualRefundStatus, string> = {
  not_applicable: "Not Applicable",
  pending: "Refund Pending",
  initiated: "Refund Initiated",
  completed: "Refund Completed",
  rejected: "Refund Rejected",
};

export const REFUND_MODE_LABELS: Record<ManualRefundMode, string> = {
  cash_showroom: "Cash at Sakoli Showroom",
  upi_manual: "Direct UPI Transfer",
  bank_transfer: "Bank Transfer (NEFT/IMPS)",
  store_credit: "Showroom Store Credit",
};

export const WARRANTY_TYPE_LABELS: Record<WarrantyType, string> = {
  none: "No Warranty",
  manufacturer: "Manufacturer Warranty",
  seller: "Seller (Showroom) Warranty",
  manufacturer_and_seller: "Manufacturer + Seller Warranty",
};

export const WARRANTY_CLAIM_STATUS_META: Record<
  WarrantyClaimStatus,
  { label: string; variant: "info" | "warning" | "primary" | "success" | "danger" | "subtle" }
> = {
  submitted: { label: "Submitted", variant: "info" },
  under_review: { label: "Under Review", variant: "primary" },
  brand_service_logged: { label: "Logged with Brand", variant: "warning" },
  in_repair: { label: "In Repair / Service", variant: "warning" },
  resolved: { label: "Resolved", variant: "success" },
  rejected: { label: "Rejected", variant: "danger" },
};

export const INSTALLATION_MODE_LABELS: Record<InstallationMode, string> = {
  not_required: "No Installation Needed (Plug & Play)",
  brand_authorized: "Brand-Authorized Technician Installation",
  showroom_technician: "Gonal Showroom Technician Installation",
  optional: "Optional Installation Assistance",
};

export const SERVICE_STATUS_META: Record<
  ServiceRequestStatus,
  { label: string; variant: "info" | "warning" | "primary" | "success" | "danger" | "subtle" }
> = {
  requested: { label: "Requested", variant: "info" },
  scheduled: { label: "Scheduled", variant: "primary" },
  assigned: { label: "Technician Assigned", variant: "warning" },
  in_progress: { label: "In Progress", variant: "warning" },
  completed: { label: "Completed", variant: "success" },
  cancelled: { label: "Cancelled", variant: "danger" },
};

export const SERVICE_TIME_SLOTS = [
  "Morning (10 AM – 1 PM)",
  "Afternoon (1 PM – 4 PM)",
  "Evening (4 PM – 7 PM)",
] as const;

/**
 * Pure helper to add N calendar months to an ISO YYYY-MM-DD date string.
 * Clamps month-end dates safely (e.g. 2026-01-31 + 1 month -> 2026-02-28)
 * and subtracts 1 day for non-clamped dates (2026-01-01 + 12 months -> 2026-12-31).
 */
export function addMonthsToIsoDate(startIsoDate: string, months: number): string | null {
  if (!startIsoDate || months <= 0) return null;
  const parts = startIsoDate.slice(0, 10).split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;

  const [year, monthOneBased, day] = parts;
  const zeroBasedTargetMonth = monthOneBased - 1 + months;
  const targetYear = year + Math.floor(zeroBasedTargetMonth / 12);
  const targetMonth = ((zeroBasedTargetMonth % 12) + 12) % 12;

  // Day 0 of (targetMonth + 1) yields the exact last day of targetMonth
  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0)
  ).getUTCDate();

  if (day > lastDayOfTargetMonth) {
    return new Date(
      Date.UTC(targetYear, targetMonth, lastDayOfTargetMonth)
    )
      .toISOString()
      .slice(0, 10);
  }

  const endDate = new Date(Date.UTC(targetYear, targetMonth, day));
  endDate.setUTCDate(endDate.getUTCDate() - 1);
  return endDate.toISOString().slice(0, 10);
}

/**
 * Evaluates whether a return/replacement request is within the configured return window.
 * Under Indian consumer protection norms, damaged-in-transit or wrong-item claims are still
 * flagged clearly rather than silently dropped; standard window applies strictly otherwise.
 */
export function evaluateReturnWindow(params: {
  deliveredAtIso: string | null | undefined;
  isReturnable: boolean;
  productWindowDays: number | null | undefined;
  globalWindowDays: number;
  now?: Date;
}): {
  eligible: boolean;
  windowDays: number;
  daysSinceDelivery: number | null;
  expiresOnIso: string | null;
  reason?: string;
} {
  const windowDays =
    params.productWindowDays !== null && params.productWindowDays !== undefined
      ? Math.max(0, params.productWindowDays)
      : Math.max(0, params.globalWindowDays);

  if (!params.isReturnable || windowDays === 0) {
    return {
      eligible: false,
      windowDays,
      daysSinceDelivery: null,
      expiresOnIso: null,
      reason:
        "This item is marked non-returnable under standard policy (for transit damage or wrong item, contact showroom support).",
    };
  }

  if (!params.deliveredAtIso) {
    return {
      eligible: false,
      windowDays,
      daysSinceDelivery: null,
      expiresOnIso: null,
      reason: "Returns or replacements open after the order is delivered or picked up.",
    };
  }

  const delivered = new Date(params.deliveredAtIso);
  if (Number.isNaN(delivered.getTime())) {
    return {
      eligible: true,
      windowDays,
      daysSinceDelivery: 0,
      expiresOnIso: null,
    };
  }

  const now = params.now ?? new Date();
  const diffMs = Math.max(0, now.getTime() - delivered.getTime());
  const daysSinceDelivery = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const expiresDate = new Date(delivered.getTime() + windowDays * 24 * 60 * 60 * 1000);
  const expiresOnIso = expiresDate.toISOString().slice(0, 10);

  if (daysSinceDelivery > windowDays) {
    return {
      eligible: false,
      windowDays,
      daysSinceDelivery,
      expiresOnIso,
      reason: `The ${windowDays}-day return window closed on ${expiresOnIso}. Use Warranty or Support if the appliance has a defect.`,
    };
  }

  return {
    eligible: true,
    windowDays,
    daysSinceDelivery,
    expiresOnIso,
  };
}
