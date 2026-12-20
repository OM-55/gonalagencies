import "server-only";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

export type SystemErrorSeverity = "warn" | "error" | "critical";
export type SystemErrorSource =
  | "checkout"
  | "billing"
  | "inventory"
  | "notifications"
  | "storage"
  | "auth"
  | "api"
  | "backup"
  | "health";

export interface LogSystemErrorInput {
  severity?: SystemErrorSeverity;
  source: SystemErrorSource;
  route?: string;
  message: string;
  errorCode?: string | null;
  context?: Record<string, unknown>;
}

const SENSITIVE_KEY_RE =
  /pass(word)?|token|secret|authorization|cookie|api[-_]?key|phone|mobile|email|address|gstin/i;

function scrubString(raw: string): string {
  return raw
    // Mask email addresses
    .replace(
      /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
      "[redacted-email]"
    )
    // Mask 10-digit Indian mobile numbers (optional +91)
    .replace(/(?:\+?91[\s-]?)?[6-9]\d{9}\b/g, "[redacted-phone]")
    // Mask Bearer / JWT tokens
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [redacted]")
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[redacted-jwt]")
    .slice(0, 950);
}

function sanitizeContext(
  input: Record<string, unknown> | undefined
): Record<string, unknown> {
  if (!input) return {};
  const clean: Record<string, unknown> = {};
  const entries = Object.entries(input).slice(0, 25);

  for (const [key, val] of entries) {
    if (SENSITIVE_KEY_RE.test(key)) {
      clean[key] = "[redacted]";
      continue;
    }
    if (val === null || val === undefined) {
      clean[key] = null;
    } else if (typeof val === "string") {
      clean[key] = scrubString(val);
    } else if (typeof val === "number" || typeof val === "boolean") {
      clean[key] = val;
    } else if (Array.isArray(val)) {
      clean[key] = val.slice(0, 10).map((item) =>
        typeof item === "string"
          ? scrubString(item)
          : typeof item === "number" || typeof item === "boolean"
            ? item
            : "[object]"
      );
    } else {
      clean[key] = "[object]";
    }
  }
  return clean;
}

/**
 * Persists a PII-scrubbed operational error into `public.system_error_logs`.
 * Always non-throwing so telemetry never disrupts customer or admin requests.
 */
export async function logSystemError(
  input: LogSystemErrorInput
): Promise<void> {
  const safeMessage = scrubString(input.message || "Unknown server error");
  const safeContext = sanitizeContext(input.context);

  // Mirror sanitized summary to server logs for Vercel Runtime visibility
  console.error(
    `[gonal:${input.source}:${input.severity ?? "error"}] ${input.route ?? "-"} :: ${safeMessage}`
  );

  if (!isSupabaseConfigured()) return;

  try {
    const service = createSupabaseServiceClient();
    await service.from("system_error_logs").insert({
      severity: input.severity ?? "error",
      source: input.source.slice(0, 64),
      route: input.route ? input.route.slice(0, 180) : null,
      message: safeMessage,
      error_code: input.errorCode ? String(input.errorCode).slice(0, 64) : null,
      context: safeContext,
    });
  } catch {
    // Telemetry must never crash the caller
  }
}
