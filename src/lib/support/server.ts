import "server-only";

import crypto from "node:crypto";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  generateGuestTrackingToken,
  normalizeIndianMobile,
  verifyPhoneMatchConstantTime,
} from "@/lib/checkout/guest-security";
import { emitAdminAlert } from "@/lib/notifications/service";
import {
  SUPPORT_CATEGORY_LABELS,
  type AdminStaffOption,
  type SupportTicketCategory,
  type SupportTicketMessageRecord,
  type SupportTicketPriority,
  type SupportTicketRecord,
  type SupportTicketStatus,
} from "./types";

function generateTicketNumber(): string {
  const datePart = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(new Date())
    .replace(/-/g, "");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `TKT-${datePart}-${rand}`;
}

function mapMessage(r: Record<string, unknown>): SupportTicketMessageRecord {
  return {
    id: String(r.id),
    ticketId: String(r.ticket_id),
    senderRole:
      r.sender_role === "admin" || r.sender_role === "system"
        ? r.sender_role
        : "customer",
    senderId: (r.sender_id as string | null) ?? null,
    senderName: String(r.sender_name ?? "Customer"),
    body: String(r.body ?? ""),
    isInternalNote: Boolean(r.is_internal_note),
    createdAt: String(r.created_at),
  };
}

function mapTicket(
  r: Record<string, unknown>,
  messages: SupportTicketMessageRecord[]
): SupportTicketRecord {
  return {
    id: String(r.id),
    ticketNumber: String(r.ticket_number),
    userId: (r.user_id as string | null) ?? null,
    orderId: (r.order_id as string | null) ?? null,
    orderNumberSnapshot: (r.order_number_snapshot as string | null) ?? null,
    customerName: String(r.customer_name ?? ""),
    customerPhone: String(r.customer_phone ?? ""),
    customerEmail: (r.customer_email as string | null) ?? null,
    category: (r.category as SupportTicketCategory) ?? "other",
    priority: (r.priority as SupportTicketPriority) ?? "normal",
    status: (r.status as SupportTicketStatus) ?? "open",
    subject: String(r.subject ?? ""),
    assignedTo: (r.assigned_to as string | null) ?? null,
    assignedToName: (r.assigned_to_name as string | null) ?? null,
    escalatedAt: (r.escalated_at as string | null) ?? null,
    resolvedAt: (r.resolved_at as string | null) ?? null,
    closedAt: (r.closed_at as string | null) ?? null,
    lastMessageAt: String(r.last_message_at ?? r.created_at),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    messages,
  };
}

/**
 * Creates a support ticket for either a signed-in Customer or a Guest.
 * If an optional Order Number is provided, it only links `order_id` when
 * ownership (user_id match OR constant-time phone match) verifies cleanly,
 * never revealing whether another customer's order exists.
 */
export async function createSupportTicketServer(params: {
  userId: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  orderNumber?: string | null;
  category: SupportTicketCategory;
  subject: string;
  message: string;
}): Promise<
  | { ok: true; ticketId: string; ticketNumber: string }
  | { ok: false; error: string }
> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Support system is temporarily unavailable." };
  }

  const normalizedPhone = normalizeIndianMobile(params.customerPhone);
  if (!normalizedPhone) {
    return {
      ok: false,
      error: "Please enter a valid 10-digit Indian mobile number.",
    };
  }

  const service = createSupabaseServiceClient();
  let linkedOrderId: string | null = null;
  let linkedOrderNumber: string | null = null;

  const cleanOrderNum = params.orderNumber?.trim().toUpperCase() || "";
  if (cleanOrderNum) {
    const { data: ord } = await service
      .from("orders")
      .select("id, order_number, user_id, customer_phone")
      .ilike("order_number", cleanOrderNum)
      .maybeSingle();

    if (ord) {
      const ownsByUser = Boolean(params.userId && ord.user_id === params.userId);
      const ownsByPhone = verifyPhoneMatchConstantTime(
        normalizedPhone,
        ord.customer_phone
      );
      if (ownsByUser || ownsByPhone) {
        linkedOrderId = ord.id;
        linkedOrderNumber = ord.order_number;
      }
    }
  }

  const ticketNumber = generateTicketNumber();
  const { tokenHash } = generateGuestTrackingToken();

  const initialPriority: SupportTicketPriority =
    params.category === "payment" || params.category === "delivery_issue"
      ? "high"
      : "normal";

  const { data: ticket, error: ticketErr } = await service
    .from("support_tickets")
    .insert({
      ticket_number: ticketNumber,
      user_id: params.userId,
      order_id: linkedOrderId,
      order_number_snapshot: linkedOrderNumber || (cleanOrderNum || null),
      customer_name: params.customerName.trim(),
      customer_phone: normalizedPhone,
      customer_email: params.customerEmail?.trim() || null,
      guest_access_token_hash: tokenHash,
      category: params.category,
      priority: initialPriority,
      status: "open",
      subject: params.subject.trim(),
      last_message_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (ticketErr || !ticket) {
    return {
      ok: false,
      error: ticketErr?.message ?? "Could not create support ticket.",
    };
  }

  const { error: msgErr } = await service
    .from("support_ticket_messages")
    .insert({
      ticket_id: ticket.id,
      sender_role: "customer",
      sender_id: params.userId,
      sender_name: params.customerName.trim(),
      body: params.message.trim(),
      is_internal_note: false,
    });

  if (msgErr) {
    console.error("[support] initial message insert failed:", msgErr.message);
  }

  await emitAdminAlert({
    alertType: "admin.new_ticket",
    idempotencyKey: `adm:tkt:${ticket.id}`,
    severity: initialPriority === "high" ? "warning" : "info",
    title: `New Support Ticket: ${ticketNumber} (${SUPPORT_CATEGORY_LABELS[params.category]})`,
    message: `${params.customerName.trim()} — ${params.subject.trim()}`,
    entityType: "support_ticket",
    entityId: ticket.id,
    actionHref: "/admin/operations?tab=tickets",
  });

  return { ok: true, ticketId: ticket.id, ticketNumber };
}

/**
 * Appends a customer reply (registered or verified guest) to a non-closed ticket.
 */
export async function addCustomerTicketReplyServer(params: {
  ticketId: string;
  senderId: string | null;
  senderName: string;
  body: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Support system unavailable." };
  }
  const cleanBody = params.body.trim();
  if (cleanBody.length < 2) {
    return { ok: false, error: "Reply message cannot be empty." };
  }

  const service = createSupabaseServiceClient();
  const { data: ticket } = await service
    .from("support_tickets")
    .select("id, status")
    .eq("id", params.ticketId)
    .maybeSingle();

  if (!ticket) return { ok: false, error: "Ticket not found." };
  if (ticket.status === "closed") {
    return {
      ok: false,
      error: "This ticket is closed. Please raise a new support ticket if you still need help.",
    };
  }

  const { error: msgErr } = await service
    .from("support_ticket_messages")
    .insert({
      ticket_id: ticket.id,
      sender_role: "customer",
      sender_id: params.senderId,
      sender_name: params.senderName,
      body: cleanBody,
      is_internal_note: false,
    });

  if (msgErr) return { ok: false, error: msgErr.message };

  await service
    .from("support_tickets")
    .update({
      status: ticket.status === "awaiting_customer" || ticket.status === "resolved" ? "open" : ticket.status,
      last_message_at: new Date().toISOString(),
    })
    .eq("id", ticket.id);

  return { ok: true };
}

/**
 * Loads tickets strictly belonging to `userId`, stripping any internal admin notes.
 */
export async function getCustomerTickets(
  userId: string
): Promise<SupportTicketRecord[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const service = createSupabaseServiceClient();
    const { data: ticketRows, error } = await service
      .from("support_tickets")
      .select("*")
      .eq("user_id", userId)
      .order("last_message_at", { ascending: false })
      .limit(50);

    if (error || !ticketRows || ticketRows.length === 0) return [];

    const ids = ticketRows.map((t) => t.id);
    const { data: msgRows } = await service
      .from("support_ticket_messages")
      .select("*")
      .in("ticket_id", ids)
      .eq("is_internal_note", false)
      .order("created_at", { ascending: true });

    const msgsByTicket = new Map<string, SupportTicketMessageRecord[]>();
    for (const m of msgRows ?? []) {
      const mapped = mapMessage(m as Record<string, unknown>);
      const list = msgsByTicket.get(mapped.ticketId) ?? [];
      list.push(mapped);
      msgsByTicket.set(mapped.ticketId, list);
    }

    return ticketRows.map((t) =>
      mapTicket(
        t as Record<string, unknown>,
        msgsByTicket.get(String(t.id)) ?? []
      )
    );
  } catch {
    return [];
  }
}

/**
 * Verifies BOTH Ticket Number AND 10-digit Mobile Number (constant-time) for Guest tracking.
 * Strips internal staff notes unconditionally; returns null on any mismatch.
 */
export async function getVerifiedGuestTicket(
  ticketNumber: string,
  phone: string
): Promise<SupportTicketRecord | null> {
  if (!isSupabaseConfigured()) return null;
  const service = createSupabaseServiceClient();
  const { data: row } = await service
    .from("support_tickets")
    .select("*")
    .ilike("ticket_number", ticketNumber.trim())
    .maybeSingle();

  if (!row || !verifyPhoneMatchConstantTime(phone, row.customer_phone)) {
    return null;
  }

  const { data: msgRows } = await service
    .from("support_ticket_messages")
    .select("*")
    .eq("ticket_id", row.id)
    .eq("is_internal_note", false)
    .order("created_at", { ascending: true });

  return mapTicket(
    row as Record<string, unknown>,
    (msgRows ?? []).map((m) => mapMessage(m as Record<string, unknown>))
  );
}

/**
 * Admin view: loads all support tickets with BOTH public replies and internal staff notes,
 * plus available admin staff members for assignment dropdowns.
 */
export async function getAdminSupportQueue(): Promise<{
  tickets: SupportTicketRecord[];
  staffOptions: AdminStaffOption[];
  openTicketsCount: number;
  resolvedTicketsCount: number;
}> {
  if (!isSupabaseConfigured()) {
    return {
      tickets: [],
      staffOptions: [],
      openTicketsCount: 0,
      resolvedTicketsCount: 0,
    };
  }

  try {
    const service = createSupabaseServiceClient();
    const [{ data: ticketRows }, { data: roleRows }] = await Promise.all([
      service
        .from("support_tickets")
        .select("*")
        .order("last_message_at", { ascending: false })
        .limit(100),
      service
        .from("user_roles")
        .select("user_id, roles(name), profiles!user_roles_user_id_fkey(id, full_name, email)"),
    ]);

    const rows = ticketRows ?? [];
    const ids = rows.map((t) => t.id);

    const msgsByTicket = new Map<string, SupportTicketMessageRecord[]>();
    if (ids.length > 0) {
      const { data: msgRows } = await service
        .from("support_ticket_messages")
        .select("*")
        .in("ticket_id", ids)
        .order("created_at", { ascending: true });

      for (const m of msgRows ?? []) {
        const mapped = mapMessage(m as Record<string, unknown>);
        const list = msgsByTicket.get(mapped.ticketId) ?? [];
        list.push(mapped);
        msgsByTicket.set(mapped.ticketId, list);
      }
    }

    const tickets = rows.map((t) =>
      mapTicket(
        t as Record<string, unknown>,
        msgsByTicket.get(String(t.id)) ?? []
      )
    );

    const staffMap = new Map<string, AdminStaffOption>();
    for (const r of roleRows ?? []) {
      const roleObj = Array.isArray(r.roles) ? r.roles[0] : r.roles;
      const roleName = roleObj?.name;
      if (roleName !== "owner" && roleName !== "manager" && roleName !== "staff") {
        continue;
      }
      const profObj = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
      if (!profObj?.id) continue;
      if (!staffMap.has(profObj.id)) {
        staffMap.set(profObj.id, {
          userId: profObj.id,
          name: profObj.full_name?.trim() || profObj.email || "Admin",
          email: profObj.email ?? "",
          role: roleName,
        });
      }
    }

    const openTicketsCount = tickets.filter(
      (t) => t.status !== "resolved" && t.status !== "closed"
    ).length;
    const resolvedTicketsCount = tickets.filter(
      (t) => t.status === "resolved" || t.status === "closed"
    ).length;

    return {
      tickets,
      staffOptions: Array.from(staffMap.values()),
      openTicketsCount,
      resolvedTicketsCount,
    };
  } catch {
    return {
      tickets: [],
      staffOptions: [],
      openTicketsCount: 0,
      resolvedTicketsCount: 0,
    };
  }
}
