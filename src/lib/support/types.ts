export type SupportTicketCategory =
  | "order_issue"
  | "delivery_issue"
  | "product_issue"
  | "warranty"
  | "installation"
  | "return_replacement"
  | "payment"
  | "other";

export type SupportTicketPriority = "low" | "normal" | "high" | "urgent";

export type SupportTicketStatus =
  | "open"
  | "in_progress"
  | "awaiting_customer"
  | "escalated"
  | "resolved"
  | "closed";

export interface SupportTicketMessageRecord {
  id: string;
  ticketId: string;
  senderRole: "customer" | "admin" | "system";
  senderId: string | null;
  senderName: string;
  body: string;
  isInternalNote: boolean;
  createdAt: string;
}

export interface SupportTicketRecord {
  id: string;
  ticketNumber: string;
  userId: string | null;
  orderId: string | null;
  orderNumberSnapshot: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  subject: string;
  assignedTo: string | null;
  assignedToName: string | null;
  escalatedAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
  messages: SupportTicketMessageRecord[];
}

export interface AdminStaffOption {
  userId: string;
  name: string;
  email: string;
  role: string;
}

export const SUPPORT_CATEGORY_LABELS: Record<SupportTicketCategory, string> = {
  order_issue: "Order Issue",
  delivery_issue: "Delivery Issue",
  product_issue: "Product Issue",
  warranty: "Warranty",
  installation: "Installation",
  return_replacement: "Return / Replacement",
  payment: "Payment",
  other: "Other",
};

export const SUPPORT_PRIORITY_META: Record<
  SupportTicketPriority,
  { label: string; variant: "subtle" | "info" | "warning" | "danger" }
> = {
  low: { label: "Low", variant: "subtle" },
  normal: { label: "Normal", variant: "info" },
  high: { label: "High", variant: "warning" },
  urgent: { label: "Urgent", variant: "danger" },
};

export const SUPPORT_STATUS_META: Record<
  SupportTicketStatus,
  { label: string; variant: "info" | "primary" | "warning" | "danger" | "success" | "subtle" }
> = {
  open: { label: "Open", variant: "info" },
  in_progress: { label: "In Progress", variant: "primary" },
  awaiting_customer: { label: "Awaiting Customer", variant: "warning" },
  escalated: { label: "Escalated", variant: "danger" },
  resolved: { label: "Resolved", variant: "success" },
  closed: { label: "Closed", variant: "subtle" },
};
