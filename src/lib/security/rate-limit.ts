import "server-only";

import crypto from "node:crypto";
import { headers } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

export interface RateLimitConfig {
  /** Logical endpoint key, e.g. "api:orders:track" */
  scope: string;
  /** Maximum requests allowed within `windowSeconds` */
  maxRequests: number;
  /** Window duration in seconds */
  windowSeconds: number;
  /** Optional extra discriminator (e.g. lowercased email hash) */
  discriminator?: string;
}

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  currentCount: number;
  source: "database" | "memory-fallback";
}

interface MemoryBucket {
  count: number;
  windowStartMs: number;
}

const memoryBuckets = new Map<string, MemoryBucket>();

function extractClientIpFromHeaders(headerGetter: (name: string) => string | null): string {
  const xff = headerGetter("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headerGetter("x-real-ip")?.trim();
  if (realIp) return realIp;

  const cfIp = headerGetter("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  return "unknown";
}

function hashIdentifier(raw: string): string {
  const pepper =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.slice(0, 24) ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.slice(0, 24) ||
    "gonal-rate-limit-v1";
  return crypto
    .createHmac("sha256", pepper)
    .update(raw)
    .digest("hex")
    .slice(0, 28);
}

function buildBucketKey(
  scope: string,
  clientIp: string,
  discriminator?: string
): string {
  const ipHash = hashIdentifier(clientIp);
  if (discriminator) {
    const discHash = hashIdentifier(discriminator.trim().toLowerCase());
    return `${scope}:${ipHash}:${discHash}`.slice(0, 175);
  }
  return `${scope}:${ipHash}`.slice(0, 175);
}

function checkInMemoryFallback(
  bucketKey: string,
  maxRequests: number,
  windowSeconds: number
): RateLimitDecision {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;

  // Bound memory map size defensively
  if (memoryBuckets.size > 1500) {
    for (const [k, v] of memoryBuckets.entries()) {
      if (now - v.windowStartMs >= windowMs) {
        memoryBuckets.delete(k);
      }
    }
  }

  const existing = memoryBuckets.get(bucketKey);
  if (!existing || now - existing.windowStartMs >= windowMs) {
    memoryBuckets.set(bucketKey, { count: 1, windowStartMs: now });
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
      retryAfterSeconds: 0,
      currentCount: 1,
      source: "memory-fallback",
    };
  }

  if (existing.count < maxRequests) {
    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - existing.count),
      retryAfterSeconds: 0,
      currentCount: existing.count,
      source: "memory-fallback",
    };
  }

  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((existing.windowStartMs + windowMs - now) / 1000)
  );
  return {
    allowed: false,
    remaining: 0,
    retryAfterSeconds,
    currentCount: existing.count,
    source: "memory-fallback",
  };
}

async function evaluateBucket(
  bucketKey: string,
  maxRequests: number,
  windowSeconds: number
): Promise<RateLimitDecision> {
  if (!isSupabaseConfigured()) {
    return checkInMemoryFallback(bucketKey, maxRequests, windowSeconds);
  }

  try {
    const service = createSupabaseServiceClient();
    const { data, error } = await service.rpc("check_rate_limit_atomic", {
      p_bucket_key: bucketKey,
      p_max_requests: maxRequests,
      p_window_seconds: windowSeconds,
    });

    if (error || !data) {
      return checkInMemoryFallback(bucketKey, maxRequests, windowSeconds);
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row.allowed !== "boolean") {
      return checkInMemoryFallback(bucketKey, maxRequests, windowSeconds);
    }

    return {
      allowed: Boolean(row.allowed),
      remaining: Number(row.remaining ?? 0),
      retryAfterSeconds: Number(row.retry_after_seconds ?? 0),
      currentCount: Number(row.current_count ?? 0),
      source: "database",
    };
  } catch {
    return checkInMemoryFallback(bucketKey, maxRequests, windowSeconds);
  }
}

/**
 * Checks a serverless-safe rate limit for an API Route (`NextRequest`).
 * Returns a ready `429 Too Many Requests` `NextResponse` if exceeded, or `null` if allowed.
 */
export async function enforceApiRateLimit(
  request: NextRequest,
  config: RateLimitConfig
): Promise<NextResponse | null> {
  const clientIp = extractClientIpFromHeaders((name) =>
    request.headers.get(name)
  );
  const bucketKey = buildBucketKey(
    config.scope,
    clientIp,
    config.discriminator
  );
  const decision = await evaluateBucket(
    bucketKey,
    config.maxRequests,
    config.windowSeconds
  );

  if (decision.allowed) {
    return null;
  }

  const minutes = Math.ceil(decision.retryAfterSeconds / 60);
  const waitHint =
    decision.retryAfterSeconds < 60
      ? `${decision.retryAfterSeconds} seconds`
      : `${minutes} minute${minutes === 1 ? "" : "s"}`;

  return NextResponse.json(
    {
      error: `Too many requests. Please wait ${waitHint} and try again.`,
      retryAfterSeconds: decision.retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(decision.retryAfterSeconds),
        "X-RateLimit-Limit": String(config.maxRequests),
        "X-RateLimit-Remaining": "0",
        "Cache-Control": "no-store",
      },
    }
  );
}

/**
 * Checks a serverless-safe rate limit inside a Next.js Server Action (e.g. login / password reset).
 */
export async function checkServerActionRateLimit(
  config: RateLimitConfig
): Promise<RateLimitDecision> {
  const headerStore = await headers();
  const clientIp = extractClientIpFromHeaders((name) => headerStore.get(name));
  const bucketKey = buildBucketKey(
    config.scope,
    clientIp,
    config.discriminator
  );
  return evaluateBucket(bucketKey, config.maxRequests, config.windowSeconds);
}
