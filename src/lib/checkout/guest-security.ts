import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const GUEST_ORDER_COOKIE_NAME = "gonal_guest_order_access";
const MAX_STORED_GUEST_TOKENS = 5;

/**
 * Extracts normalized 10-digit Indian mobile number (strips +91, leading 0, spaces, hyphens).
 * Returns null if not a valid 10-digit Indian mobile number (starts with 6-9).
 */
export function normalizeIndianMobile(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  let last10 = digits;
  if (digits.length === 12 && digits.startsWith("91")) {
    last10 = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    last10 = digits.slice(1);
  }
  if (!/^[6-9][0-9]{9}$/.test(last10)) {
    return null;
  }
  return last10;
}

export function generateGuestTrackingToken(): {
  rawToken: string;
  tokenHash: string;
} {
  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hashGuestTrackingToken(rawToken);
  return { rawToken, tokenHash };
}

export function hashGuestTrackingToken(rawToken: string): string {
  return createHash("sha256").update(rawToken.trim()).digest("hex");
}

export function verifyGuestTrackingTokenHash(
  rawToken: string | null | undefined,
  expectedHash: string | null | undefined
): boolean {
  if (!rawToken || !expectedHash || expectedHash.length !== 64) {
    return false;
  }
  const actualHash = hashGuestTrackingToken(rawToken);
  const a = Buffer.from(actualHash, "hex");
  const b = Buffer.from(expectedHash, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function verifyPhoneMatchConstantTime(
  providedPhone: string | null | undefined,
  orderPhone: string | null | undefined
): boolean {
  const aNorm = normalizeIndianMobile(providedPhone);
  const bNorm = normalizeIndianMobile(orderPhone);
  if (!aNorm || !bNorm) return false;
  const a = Buffer.from(aNorm, "utf8");
  const b = Buffer.from(bNorm, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

interface GuestOrderCookieEntry {
  orderNumber: string;
  token: string;
}

export async function readGuestOrderCookieEntries(): Promise<
  GuestOrderCookieEntry[]
> {
  const store = await cookies();
  const raw = store.get(GUEST_ORDER_COOKIE_NAME)?.value;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is GuestOrderCookieEntry =>
        Boolean(item) &&
        typeof (item as GuestOrderCookieEntry).orderNumber === "string" &&
        typeof (item as GuestOrderCookieEntry).token === "string"
    );
  } catch {
    return [];
  }
}

export function buildUpdatedGuestOrderCookieValue(
  existing: GuestOrderCookieEntry[],
  orderNumber: string,
  token: string
): string {
  const filtered = existing.filter(
    (entry) => entry.orderNumber.toUpperCase() !== orderNumber.toUpperCase()
  );
  const next = [{ orderNumber: orderNumber.toUpperCase(), token }, ...filtered].slice(
    0,
    MAX_STORED_GUEST_TOKENS
  );
  return JSON.stringify(next);
}

export async function getGuestTokenForOrderFromCookie(
  orderNumber: string
): Promise<string | null> {
  const entries = await readGuestOrderCookieEntries();
  const match = entries.find(
    (e) => e.orderNumber.toUpperCase() === orderNumber.trim().toUpperCase()
  );
  return match?.token ?? null;
}
