"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Loader2,
  Lock,
  Send,
  UserCheck,
} from "lucide-react";
import {
  replySupportTicketAction,
  updateSupportTicketAction,
  type OperationsActionResult,
} from "@/app/(admin)/admin/operations/actions";
import {
  SUPPORT_CATEGORY_LABELS,
  SUPPORT_PRIORITY_META,
  SUPPORT_STATUS_META,
  type AdminStaffOption,
  type SupportTicketRecord,
} from "@/lib/support/types";
import { formatOrderDateTimeIST } from "@/lib/orders/constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const EMPTY: OperationsActionResult = { error: null, success: null };

export function SupportTicketsPanel({
  tickets,
  staffOptions,
  searchQuery,
  isOwnerOrManager,
  onFeedback,
}: {
  tickets: SupportTicketRecord[];
  staffOptions: AdminStaffOption[];
  searchQuery: string;
  isOwnerOrManager: boolean;
  onFeedback: (res: OperationsActionResult) => void;
}) {
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [priorityFilter, setPriorityFilter] = React.useState("all");

  const [updateState, updateAction, isUpdating] = React.useActionState(
    updateSupportTicketAction,
    EMPTY
  );
  const [replyState, replyAction, isReplying] = React.useActionState(
    replySupportTicketAction,
    EMPTY
  );

  React.useEffect(() => {
    if (updateState.error || updateState.success) onFeedback(updateState);
  }, [updateState, onFeedback]);

  React.useEffect(() => {
    if (replyState.error || replyState.success) onFeedback(replyState);
  }, [replyState, onFeedback]);

  const q = searchQuery.trim().toLowerCase();
  const filtered = React.useMemo(
    () =>
      tickets.filter((t) => {
        if (statusFilter !== "all" && t.status !== statusFilter) return false;
        if (categoryFilter !== "all" && t.category !== categoryFilter) return false;
        if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
        if (!q) return true;
        return (
          t.ticketNumber.toLowerCase().includes(q) ||
          (t.orderNumberSnapshot ?? "").toLowerCase().includes(q) ||
          t.subject.toLowerCase().includes(q) ||
          t.customerName.toLowerCase().includes(q) ||
          t.customerPhone.toLowerCase().includes(q)
        );
      }),
    [tickets, statusFilter, categoryFilter, priorityFilter, q]
  );

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter tickets by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-token-md border border-line bg-surface px-2.5 text-xs font-medium text-ink-primary"
        >
          <option value="all">All Statuses</option>
          {Object.entries(SUPPORT_STATUS_META).map(([k, meta]) => (
            <option key={k} value={k}>
              {meta.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter tickets by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-9 rounded-token-md border border-line bg-surface px-2.5 text-xs font-medium text-ink-primary"
        >
          <option value="all">All 8 Categories</option>
          {Object.entries(SUPPORT_CATEGORY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter tickets by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="h-9 rounded-token-md border border-line bg-surface px-2.5 text-xs font-medium text-ink-primary"
        >
          <option value="all">All Priorities</option>
          {Object.entries(SUPPORT_PRIORITY_META).map(([k, meta]) => (
            <option key={k} value={k}>
              {meta.label}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <Card className="p-8 text-center text-sm text-ink-secondary">
          No customer support tickets match this filter. Tickets submitted from{" "}
          <Link
            href="/support"
            className="font-semibold text-brand-primary underline"
          >
            /support
          </Link>{" "}
          appear here immediately.
        </Card>
      ) : (
        filtered.map((t) => (
          <Card key={t.id}>
            <CardHeader className="border-b border-line pb-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-ink-primary">
                      {t.ticketNumber}
                    </span>
                    <Badge variant={SUPPORT_STATUS_META[t.status].variant}>
                      {SUPPORT_STATUS_META[t.status].label}
                    </Badge>
                    <Badge variant={SUPPORT_PRIORITY_META[t.priority].variant}>
                      {SUPPORT_PRIORITY_META[t.priority].label}
                    </Badge>
                    <Badge variant="subtle">
                      {SUPPORT_CATEGORY_LABELS[t.category]}
                    </Badge>
                    {t.userId === null && <Badge variant="primary">Guest</Badge>}
                  </div>
                  <p className="text-sm font-semibold text-ink-primary">
                    {t.subject}
                  </p>
                  <p className="text-xs text-ink-secondary">
                    {t.customerName} ({t.customerPhone})
                    {t.customerEmail ? ` · ${t.customerEmail}` : ""} · Opened{" "}
                    {formatOrderDateTimeIST(t.createdAt)}
                    {t.orderNumberSnapshot && (
                      <>
                        {" · "}
                        {t.orderId ? (
                          <Link
                            href={`/admin/orders/${t.orderId}`}
                            className="font-mono font-semibold text-brand-primary hover:underline"
                          >
                            {t.orderNumberSnapshot}
                          </Link>
                        ) : (
                          <span className="font-mono">
                            {t.orderNumberSnapshot}
                          </span>
                        )}
                      </>
                    )}
                  </p>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 pt-4 text-xs">
              {/* Ticket Triage Controls */}
              <form
                action={updateAction}
                className="grid gap-2.5 rounded-token-md border border-line bg-canvas p-3 sm:grid-cols-2 lg:grid-cols-5"
              >
                <input type="hidden" name="ticketId" value={t.id} />

                <div className="space-y-1">
                  <label className="font-semibold text-ink-primary">Status</label>
                  <select
                    name="status"
                    defaultValue={t.status}
                    className="h-9 w-full rounded-token-sm border border-line bg-surface px-2 text-xs text-ink-primary"
                  >
                    {Object.entries(SUPPORT_STATUS_META).map(([k, meta]) => (
                      <option
                        key={k}
                        value={k}
                        disabled={!isOwnerOrManager && k === "closed"}
                      >
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-ink-primary">
                    Priority
                  </label>
                  <select
                    name="priority"
                    defaultValue={t.priority}
                    className="h-9 w-full rounded-token-sm border border-line bg-surface px-2 text-xs text-ink-primary"
                  >
                    {Object.entries(SUPPORT_PRIORITY_META).map(([k, meta]) => (
                      <option key={k} value={k}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 lg:col-span-2">
                  <label className="flex items-center gap-1 font-semibold text-ink-primary">
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>Assigned Staff</span>
                  </label>
                  <select
                    name="assignedTo"
                    defaultValue={t.assignedTo ?? ""}
                    className="h-9 w-full rounded-token-sm border border-line bg-surface px-2 text-xs text-ink-primary"
                  >
                    <option value="">Unassigned</option>
                    {staffOptions.map((st) => (
                      <option key={st.userId} value={st.userId}>
                        {st.name} ({st.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end">
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    className="w-full"
                    disabled={isUpdating}
                  >
                    {isUpdating && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>Save Triage</span>
                  </Button>
                </div>
              </form>

              {/* Conversation History */}
              <div className="space-y-2">
                {t.messages.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      "rounded-token-md border p-3",
                      m.isInternalNote
                        ? "border-amber-400/50 bg-amber-50/70 dark:bg-amber-950/20"
                        : m.senderRole === "admin"
                          ? "border-brand-primary/30 bg-brand-primary/5"
                          : "border-line bg-surface"
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-semibold text-ink-primary">
                        <span>{m.senderName}</span>
                        {m.isInternalNote ? (
                          <Badge variant="warning" className="text-[10px]">
                            <Lock className="mr-1 h-2.5 w-2.5" />
                            Internal Note (Hidden from Customer)
                          </Badge>
                        ) : m.senderRole === "admin" ? (
                          <Badge variant="primary" className="text-[10px]">
                            Admin Reply
                          </Badge>
                        ) : (
                          <Badge variant="subtle" className="text-[10px]">
                            Customer
                          </Badge>
                        )}
                      </span>
                      <span className="text-[11px] text-ink-secondary">
                        {formatOrderDateTimeIST(m.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-ink-primary">
                      {m.body}
                    </p>
                  </div>
                ))}
              </div>

              {/* Admin Reply / Internal Note Composer */}
              <form
                action={replyAction}
                className="space-y-2 rounded-token-md border border-line bg-canvas p-3"
              >
                <input type="hidden" name="ticketId" value={t.id} />
                <textarea
                  name="body"
                  rows={2}
                  required
                  minLength={2}
                  placeholder="Write a customer-visible reply or internal staff note..."
                  className="w-full rounded-token-sm border border-line bg-surface p-2 text-xs text-ink-primary"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-primary">
                    <input
                      type="checkbox"
                      name="isInternalNote"
                      className="h-4 w-4 accent-brand-primary"
                    />
                    <span className="flex items-center gap-1">
                      <AlertTriangle className="h-3.5 w-3.5 text-status-warning" />
                      Save as Internal Staff Note (never visible to customer)
                    </span>
                  </label>
                  <Button type="submit" size="sm" disabled={isReplying}>
                    {isReplying ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>Post Message</span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
