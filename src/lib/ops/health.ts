import "server-only";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface StorageBucketHealth {
  name: string;
  ok: boolean;
  isPublic: boolean | null;
  error: string | null;
}

export interface SystemErrorLogRow {
  id: string;
  severity: "warn" | "error" | "critical";
  source: string;
  route: string | null;
  message: string;
  errorCode: string | null;
  context: Record<string, unknown>;
  resolvedAt: string | null;
  createdAt: string;
}

export interface SystemHealthReport {
  status: "healthy" | "degraded";
  checkedAt: string;
  database: {
    ok: boolean;
    latencyMs: number;
    error: string | null;
  };
  storage: {
    ok: boolean;
    latencyMs: number;
    buckets: StorageBucketHealth[];
  };
  operations: {
    unresolvedErrors: number;
    errorsLast24h: number;
    failedNotifications7d: number;
    failedInvoices: number;
    outOfStockProducts: number;
    lowStockProducts: number;
  };
  environment: {
    supabaseConfigured: boolean;
    serviceRoleConfigured: boolean;
    sandboxNotificationsActive: boolean;
    siteUrlConfigured: boolean;
  };
  backup: {
    lastJsonSnapshotAt: string | null;
    lastJsonSnapshotBy: string | null;
  };
  recentErrors: SystemErrorLogRow[];
}

const EXPECTED_BUCKETS = [
  "product-images",
  "store-branding",
  "banners",
  "support-attachments",
] as const;

/**
 * Lightweight public probe for `/api/health` (no secrets or internal schema details exposed).
 */
export async function runMinimalPublicHealthProbe(): Promise<{
  ok: boolean;
  timestamp: string;
}> {
  const timestamp = new Date().toISOString();
  if (!isSupabaseConfigured()) {
    return { ok: false, timestamp };
  }

  try {
    const service = createSupabaseServiceClient();
    const { error } = await service
      .from("store_settings")
      .select("id")
      .eq("id", 1)
      .maybeSingle();
    return { ok: !error, timestamp };
  } catch {
    return { ok: false, timestamp };
  }
}

/**
 * Full operational health report for `/admin/system-health` and `/api/health?detail=1`
 * (strictly restricted to `owner` and `manager`).
 */
export async function getAdminSystemHealthReport(): Promise<SystemHealthReport> {
  const checkedAt = new Date().toISOString();
  const supabaseConfigured = isSupabaseConfigured();
  const serviceRoleConfigured = Boolean(
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
  const siteUrlConfigured = Boolean(
    process.env.NEXT_PUBLIC_SITE_URL?.trim()
  );

  if (!supabaseConfigured || !serviceRoleConfigured) {
    return {
      status: "degraded",
      checkedAt,
      database: {
        ok: false,
        latencyMs: 0,
        error: "Supabase environment variables are not configured.",
      },
      storage: {
        ok: false,
        latencyMs: 0,
        buckets: EXPECTED_BUCKETS.map((name) => ({
          name,
          ok: false,
          isPublic: null,
          error: "Supabase not configured",
        })),
      },
      operations: {
        unresolvedErrors: 0,
        errorsLast24h: 0,
        failedNotifications7d: 0,
        failedInvoices: 0,
        outOfStockProducts: 0,
        lowStockProducts: 0,
      },
      environment: {
        supabaseConfigured,
        serviceRoleConfigured,
        sandboxNotificationsActive: true,
        siteUrlConfigured,
      },
      backup: {
        lastJsonSnapshotAt: null,
        lastJsonSnapshotBy: null,
      },
      recentErrors: [],
    };
  }

  const service = createSupabaseServiceClient();
  const authClient = await createSupabaseServerClient();

  // 1. Database connectivity + latency
  const dbStart = Date.now();
  const dbProbe = await service
    .from("store_settings")
    .select("id")
    .eq("id", 1)
    .maybeSingle();
  const dbLatencyMs = Date.now() - dbStart;
  const dbOk = !dbProbe.error;

  // 2. Storage connectivity + bucket presence
  const storageStart = Date.now();
  const bucketListRes = await service.storage.listBuckets();
  const storageLatencyMs = Date.now() - storageStart;

  const bucketMap = new Map(
    (bucketListRes.data ?? []).map((b) => [b.name, b])
  );
  const buckets: StorageBucketHealth[] = EXPECTED_BUCKETS.map((name) => {
    if (bucketListRes.error) {
      return {
        name,
        ok: false,
        isPublic: null,
        error: bucketListRes.error.message,
      };
    }
    const found = bucketMap.get(name);
    if (!found) {
      return {
        name,
        ok: false,
        isPublic: null,
        error: "Bucket not found",
      };
    }
    return {
      name,
      ok: true,
      isPublic: Boolean(found.public),
      error: null,
    };
  });
  const storageOk = !bucketListRes.error && buckets.every((b) => b.ok);

  // 3. Operational telemetry & background failure counts in parallel
  const nowMs = Date.now();
  const iso24hAgo = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();
  const iso7dAgo = new Date(nowMs - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [
    unresolvedErrRes,
    err24hRes,
    recentErrRes,
    failedNotifRes,
    failedInvRes,
    invRowsRes,
    notifSettingsRes,
    lastBackupRes,
  ] = await Promise.all([
    service
      .from("system_error_logs")
      .select("id", { count: "exact", head: true })
      .is("resolved_at", null),
    service
      .from("system_error_logs")
      .select("id", { count: "exact", head: true })
      .gte("created_at", iso24hAgo),
    service
      .from("system_error_logs")
      .select(
        "id, severity, source, route, message, error_code, context, resolved_at, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(25),
    service
      .from("notification_logs")
      .select("id", { count: "exact", head: true })
      .eq("status", "failed")
      .gte("created_at", iso7dAgo),
    service
      .from("invoices")
      .select("id", { count: "exact", head: true })
      .eq("status", "failed"),
    service
      .from("inventory")
      .select("stock_qty, low_stock_threshold, products!inner(status)")
      .eq("products.status", "published"),
    service
      .from("notification_settings")
      .select("sandbox_mode")
      .eq("id", 1)
      .maybeSingle(),
    authClient
      .from("audit_logs")
      .select("created_at, actor_email")
      .eq("action", "backup.json_export")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  let outOfStockProducts = 0;
  let lowStockProducts = 0;
  for (const row of invRowsRes.data ?? []) {
    const qty = Number(row.stock_qty ?? 0);
    const threshold = Number(row.low_stock_threshold ?? 3);
    if (qty <= 0) {
      outOfStockProducts += 1;
    } else if (qty <= threshold) {
      lowStockProducts += 1;
    }
  }

  const recentErrors: SystemErrorLogRow[] = (recentErrRes.data ?? []).map(
    (row) => ({
      id: String(row.id),
      severity:
        row.severity === "critical" || row.severity === "warn"
          ? row.severity
          : "error",
      source: String(row.source ?? "api"),
      route: row.route ? String(row.route) : null,
      message: String(row.message ?? ""),
      errorCode: row.error_code ? String(row.error_code) : null,
      context:
        row.context && typeof row.context === "object"
          ? (row.context as Record<string, unknown>)
          : {},
      resolvedAt: row.resolved_at ? String(row.resolved_at) : null,
      createdAt: String(row.created_at),
    })
  );

  const status: "healthy" | "degraded" =
    dbOk && storageOk ? "healthy" : "degraded";

  return {
    status,
    checkedAt,
    database: {
      ok: dbOk,
      latencyMs: dbLatencyMs,
      error: dbProbe.error?.message ?? null,
    },
    storage: {
      ok: storageOk,
      latencyMs: storageLatencyMs,
      buckets,
    },
    operations: {
      unresolvedErrors: unresolvedErrRes.count ?? 0,
      errorsLast24h: err24hRes.count ?? 0,
      failedNotifications7d: failedNotifRes.count ?? 0,
      failedInvoices: failedInvRes.count ?? 0,
      outOfStockProducts,
      lowStockProducts,
    },
    environment: {
      supabaseConfigured,
      serviceRoleConfigured,
      sandboxNotificationsActive: Boolean(
        notifSettingsRes.data?.sandbox_mode ?? true
      ),
      siteUrlConfigured,
    },
    backup: {
      lastJsonSnapshotAt: lastBackupRes.data?.created_at ?? null,
      lastJsonSnapshotBy: lastBackupRes.data?.actor_email ?? null,
    },
    recentErrors,
  };
}
