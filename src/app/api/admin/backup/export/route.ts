import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminSession, recordAuditLog } from "@/lib/auth/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { logSystemError } from "@/lib/ops/error-logger";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Tables included in the Owner-only JSON Business Data Snapshot.
 * Excludes Supabase auth.users hashes, active sessions, and transient rate-limit buckets.
 */
const SNAPSHOT_TABLES = [
  "store_settings",
  "banners",
  "homepage_sections",
  "categories",
  "subcategories",
  "brands",
  "products",
  "product_images",
  "product_specifications",
  "inventory",
  "inventory_movements",
  "delivery_settings",
  "delivery_zones",
  "delivery_pincodes",
  "coupons",
  "orders",
  "order_items",
  "order_status_history",
  "order_deliveries",
  "payments",
  "in_store_sales",
  "billing_settings",
  "billing_sequences",
  "invoices",
  "return_requests",
  "warranty_records",
  "warranty_claims",
  "service_requests",
  "support_tickets",
  "support_ticket_messages",
  "notification_settings",
  "notification_event_rules",
  "notification_templates",
  "seo_redirects",
] as const;

/**
 * GET /api/admin/backup/export
 * Strictly OWNER-ONLY downloadable JSON business-data snapshot with SHA-256 checksum.
 * Explicitly labelled as a business-data snapshot — NOT a replacement for full
 * PostgreSQL `pg_dump` (schema + RLS + auth) or Supabase Storage file backups.
 */
export async function GET() {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  if (!admin.roles.includes("owner")) {
    return NextResponse.json(
      { error: "Forbidden: Data backup exports require the Owner role." },
      { status: 403 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 }
    );
  }

  try {
    const service = createSupabaseServiceClient();
    const tables: Record<string, unknown[]> = {};
    const rowCounts: Record<string, number> = {};
    const tableErrors: Record<string, string> = {};

    // Fetch tables in small batches to stay fast and memory-safe on serverless
    for (const tableName of SNAPSHOT_TABLES) {
      const { data, error } = await service.from(tableName).select("*").limit(10000);
      if (error) {
        tableErrors[tableName] = error.message;
        tables[tableName] = [];
        rowCounts[tableName] = 0;
      } else {
        const rows = data ?? [];
        tables[tableName] = rows;
        rowCounts[tableName] = rows.length;
      }
    }

    const exportedAt = new Date().toISOString();
    const dataDigest = crypto
      .createHash("sha256")
      .update(JSON.stringify(tables))
      .digest("hex");

    const payload = {
      _meta: {
        format: "gonal-business-data-snapshot-v1",
        exportedAt,
        exportedBy: admin.email,
        integritySha256: dataDigest,
        tableCount: SNAPSHOT_TABLES.length,
        totalRows: Object.values(rowCounts).reduce((a, b) => a + b, 0),
        rowCounts,
        tableErrors,
        scopeWarning:
          "This JSON file is a portable business-data snapshot of Gonal's public tables. It does NOT include PostgreSQL schema/RLS definitions, auth.users credentials, or binary Storage files (product-images, brand-assets, homepage-media, support-attachments). For a complete bare-metal backup on Supabase Free, combine this snapshot with `scripts/backup-db.ps1` (pg_dump) and `scripts/backup-storage.mjs`.",
      },
      tables,
    };

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "backup.json_export",
      entityType: "backup",
      afterData: {
        tableCount: SNAPSHOT_TABLES.length,
        totalRows: payload._meta.totalRows,
        integritySha256: dataDigest.slice(0, 16),
        hasTableErrors: Object.keys(tableErrors).length > 0,
      },
    });

    const dateStamp = exportedAt.slice(0, 10);
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="gonal-data-snapshot-${dateStamp}.json"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Robots-Tag": "noindex, nofollow",
        "X-Backup-Sha256": dataDigest,
      },
    });
  } catch (err) {
    await logSystemError({
      severity: "error",
      source: "backup",
      route: "/api/admin/backup/export",
      message:
        err instanceof Error ? err.message : "Failed to generate backup export.",
    });
    return NextResponse.json(
      { error: "Could not generate backup snapshot right now." },
      { status: 500 }
    );
  }
}
