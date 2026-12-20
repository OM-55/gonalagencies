"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Search,
  Send,
} from "lucide-react";
import {
  SUPPORT_CATEGORY_LABELS,
  SUPPORT_PRIORITY_META,
  SUPPORT_STATUS_META,
  type SupportTicketCategory,
  type SupportTicketPriority,
  type SupportTicketStatus,
} from "@/lib/support/types";
import { formatOrderDateTimeIST } from "@/lib/orders/constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface TrackedTicket {
  ticketNumber: string;
  orderNumber: string | null;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  subject: string;
  assignedToName: string | null;
  createdAt: string;
  updatedAt: string;
  messages: {
    id: string;
    senderRole: "customer" | "admin" | "system";
    senderName: string;
    body: string;
    createdAt: string;
  }[];
}

export function SupportCentreClient({
  initialOrderNumber = "",
  initialName = "",
  initialPhone = "",
  initialEmail = "",
}: {
  initialOrderNumber?: string;
  initialName?: string;
  initialPhone?: string;
  initialEmail?: string;
}) {
  const [tab, setTab] = React.useState<"raise" | "track">("raise");

  // Raise form state
  const [name, setName] = React.useState(initialName);
  const [phone, setPhone] = React.useState(initialPhone);
  const [email, setEmail] = React.useState(initialEmail);
  const [orderNumber, setOrderNumber] = React.useState(initialOrderNumber);
  const [category, setCategory] = React.useState<SupportTicketCategory>(
    initialOrderNumber ? "order_issue" : "product_issue"
  );
  const [subject, setSubject] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);
  const [createdTicketNumber, setCreatedTicketNumber] = React.useState<string | null>(
    null
  );

  // Track form state
  const [trackNumber, setTrackNumber] = React.useState("");
  const [trackPhone, setTrackPhone] = React.useState(initialPhone);
  const [tracking, setTracking] = React.useState(false);
  const [trackError, setTrackError] = React.useState<string | null>(null);
  const [tracked, setTracked] = React.useState<TrackedTicket | null>(null);
  const [replyText, setReplyText] = React.useState("");
  const [replying, setReplying] = React.useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setCreateError(null);
    setCreatedTicketNumber(null);

    try {
      const res = await fetch("/api/support/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: name,
          customerPhone: phone,
          customerEmail: email,
          orderNumber,
          category,
          subject,
          message,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        ticketNumber?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.ticketNumber) {
        setCreateError(data.error ?? "Could not submit your support request.");
        return;
      }
      setCreatedTicketNumber(data.ticketNumber);
      setTrackNumber(data.ticketNumber);
      setTrackPhone(phone);
      setSubject("");
      setMessage("");
    } catch {
      setCreateError("Network error while submitting your support ticket.");
    } finally {
      setCreating(false);
    }
  };

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tracking) return;
    setTracking(true);
    setTrackError(null);
    setTracked(null);

    try {
      const res = await fetch("/api/support/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketNumber: trackNumber.trim().toUpperCase(),
          phone: trackPhone.trim(),
        }),
      });
      const data = (await res.json()) as {
        ticket?: TrackedTicket;
        error?: string;
      };
      if (!res.ok || !data.ticket) {
        setTrackError(
          data.error ?? "No matching support ticket found. Check both details."
        );
        return;
      }
      setTracked(data.ticket);
    } catch {
      setTrackError("Network error while loading ticket status.");
    } finally {
      setTracking(false);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tracked || replying || !replyText.trim()) return;
    setReplying(true);
    setTrackError(null);
    try {
      const res = await fetch("/api/support/track", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketNumber: tracked.ticketNumber,
          phone: trackPhone.trim(),
          message: replyText.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        ticket?: TrackedTicket;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setTrackError(data.error ?? "Could not send reply.");
        return;
      }
      if (data.ticket) setTracked(data.ticket);
      setReplyText("");
    } catch {
      setTrackError("Network error while sending reply.");
    } finally {
      setReplying(false);
    }
  };

  return (
    <Card>
      <CardHeader className="space-y-3 border-b border-line pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="font-display text-lg font-bold text-ink-primary">
              Online Support Desk (Registered &amp; Guest Customers)
            </CardTitle>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Raise a complaint or service query, or track an existing ticket
              with your Ticket Number &amp; 10-digit mobile number.
            </p>
          </div>
          <div className="flex gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={tab === "raise" ? "primary" : "outline"}
              onClick={() => setTab("raise")}
            >
              <MessageSquarePlus className="h-4 w-4" />
              <span>Raise a Ticket</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tab === "track" ? "primary" : "outline"}
              onClick={() => setTab("track")}
            >
              <Search className="h-4 w-4" />
              <span>Track Ticket</span>
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-5">
        {tab === "raise" && (
          <form onSubmit={handleCreate} className="space-y-4">
            {createError && (
              <div className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-xs text-status-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}
            {createdTicketNumber && (
              <div className="space-y-2 rounded-token-md border border-status-success/30 bg-status-success-bg p-3.5 text-xs text-status-success">
                <p className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    Support Ticket{" "}
                    <strong className="font-mono">{createdTicketNumber}</strong>{" "}
                    created!
                  </span>
                </p>
                <p>
                  Save this Ticket Number. You can check replies anytime under{" "}
                  <button
                    type="button"
                    className="font-semibold underline"
                    onClick={() => setTab("track")}
                  >
                    Track Ticket
                  </button>{" "}
                  using this number and your mobile number.
                </p>
              </div>
            )}

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-ink-primary">
                  Your Name *
                </label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-ink-primary">
                  10-Digit Mobile Number *
                </label>
                <Input
                  required
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-ink-primary">
                  Email Address (optional)
                </label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-ink-primary">
                  Related Order Number (optional)
                </label>
                <Input
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  placeholder="e.g. GNL-20261220-XXXXXX"
                  className="font-mono uppercase"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-ink-primary">
                  Issue Category *
                </label>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as SupportTicketCategory)
                  }
                  className="h-10 w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                >
                  {Object.entries(SUPPORT_CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-ink-primary">
                  Subject *
                </label>
                <Input
                  required
                  minLength={4}
                  maxLength={160}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Short summary of your issue"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-ink-primary">
                Message / Details *
              </label>
              <textarea
                required
                minLength={10}
                maxLength={2000}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share appliance model, issue details, or delivery/warranty questions..."
                className="w-full rounded-token-md border border-line bg-surface p-3 text-sm text-ink-primary"
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={creating}>
                {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Submit Support Ticket</span>
              </Button>
            </div>
          </form>
        )}

        {tab === "track" && (
          <div className="space-y-5">
            <form
              onSubmit={handleTrack}
              className="grid gap-3 rounded-token-md border border-line bg-canvas p-4 sm:grid-cols-3"
            >
              <div className="space-y-1">
                <label className="text-xs font-semibold text-ink-primary">
                  Ticket Number *
                </label>
                <Input
                  required
                  value={trackNumber}
                  onChange={(e) => setTrackNumber(e.target.value)}
                  placeholder="TKT-20261220-XXXXXX"
                  className="font-mono uppercase"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-ink-primary">
                  10-Digit Mobile Number *
                </label>
                <Input
                  required
                  type="tel"
                  inputMode="numeric"
                  value={trackPhone}
                  onChange={(e) => setTrackPhone(e.target.value)}
                  placeholder="9876543210"
                />
              </div>
              <div className="flex items-end">
                <Button type="submit" className="w-full" disabled={tracking}>
                  {tracking && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>View Ticket</span>
                </Button>
              </div>
            </form>

            {trackError && (
              <div className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-xs text-status-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{trackError}</span>
              </div>
            )}

            {tracked && (
              <div className="space-y-4 rounded-token-lg border border-line bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-ink-primary">
                        {tracked.ticketNumber}
                      </span>
                      <Badge variant={SUPPORT_STATUS_META[tracked.status].variant}>
                        {SUPPORT_STATUS_META[tracked.status].label}
                      </Badge>
                      <Badge
                        variant={SUPPORT_PRIORITY_META[tracked.priority].variant}
                      >
                        {SUPPORT_PRIORITY_META[tracked.priority].label}
                      </Badge>
                      <Badge variant="subtle">
                        {SUPPORT_CATEGORY_LABELS[tracked.category]}
                      </Badge>
                    </div>
                    <p className="font-semibold text-ink-primary">
                      {tracked.subject}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      Opened {formatOrderDateTimeIST(tracked.createdAt)}
                      {tracked.orderNumber ? ` · Order ${tracked.orderNumber}` : ""}
                      {tracked.assignedToName
                        ? ` · Assigned to ${tracked.assignedToName}`
                        : ""}
                    </p>
                  </div>
                </div>

                {/* Conversation Thread */}
                <div className="space-y-2.5">
                  {tracked.messages.map((m) => (
                    <div
                      key={m.id}
                      className={cn(
                        "rounded-token-md border p-3 text-xs",
                        m.senderRole === "admin"
                          ? "border-brand-primary/30 bg-brand-primary/5"
                          : "border-line bg-canvas"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink-primary">
                          {m.senderName}{" "}
                          {m.senderRole === "admin" && (
                            <Badge variant="primary" className="ml-1 text-[10px]">
                              Gonal Support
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

                {tracked.status !== "closed" && (
                  <form onSubmit={handleReply} className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write a follow-up reply..."
                      className="flex-1"
                    />
                    <Button type="submit" size="sm" disabled={replying}>
                      {replying ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      <span>Send Reply</span>
                    </Button>
                  </form>
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
