import { NextResponse, type NextRequest } from "next/server";
import crypto from "node:crypto";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { getCustomerSession } from "@/lib/auth/customer";
import { getAdminSession } from "@/lib/auth/admin";
import { verifyPhoneMatchConstantTime } from "@/lib/checkout/guest-security";
import { enforceApiRateLimit } from "@/lib/security/rate-limit";
import { logSystemError } from "@/lib/ops/error-logger";

export const maxDuration = 30;

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

function detectSafeFileType(
  buf: Uint8Array,
  declaredMime: string
): { mime: string; ext: string } | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return { mime: "image/png", ext: "png" };
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  // PDF: %PDF-
  if (
    declaredMime === "application/pdf" &&
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  ) {
    return { mime: "application/pdf", ext: "pdf" };
  }

  return null;
}

/**
 * POST /api/after-sales/upload
 * Server-validated upload into the PRIVATE `support-attachments` bucket.
 * Requires either:
 *   - Signed-in Admin, OR
 *   - Signed-in Customer owning `orderId`, OR
 *   - Guest passing verified `orderNumber` + 10-digit `phone`.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceApiRateLimit(request, {
    scope: "api:after-sales:upload",
    maxRequests: 12,
    windowSeconds: 600,
  });
  if (limited) return limited;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Storage unavailable." }, { status: 503 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart upload." }, { status: 400 });
  }

  const file = formData.get("file");
  const orderId = formData.get("orderId")?.toString().trim() ?? "";
  const orderNumber = formData.get("orderNumber")?.toString().trim() ?? "";
  const guestPhone = formData.get("phone")?.toString().trim() ?? "";

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Select a valid image or PDF file." }, { status: 400 });
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "File must be 5 MB or smaller." },
      { status: 400 }
    );
  }

  const service = createSupabaseServiceClient();
  let authorizedFolder = "";

  const [admin, customer] = await Promise.all([
    getAdminSession(),
    getCustomerSession(),
  ]);

  if (admin && /^[0-9a-f-]{36}$/i.test(orderId)) {
    authorizedFolder = orderId;
  } else if (customer && /^[0-9a-f-]{36}$/i.test(orderId)) {
    const { data: ord } = await service
      .from("orders")
      .select("id, user_id")
      .eq("id", orderId)
      .maybeSingle();
    if (!ord || ord.user_id !== customer.userId) {
      return NextResponse.json({ error: "Order access denied." }, { status: 403 });
    }
    authorizedFolder = ord.id;
  } else if (orderNumber && guestPhone) {
    const { data: ord } = await service
      .from("orders")
      .select("id, customer_phone")
      .ilike("order_number", orderNumber)
      .maybeSingle();
    if (!ord || !verifyPhoneMatchConstantTime(guestPhone, ord.customer_phone)) {
      return NextResponse.json({ error: "Order verification failed." }, { status: 403 });
    }
    authorizedFolder = ord.id;
  } else {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const detected = detectSafeFileType(bytes, file.type);

  if (!detected) {
    return NextResponse.json(
      { error: "Only valid JPG, PNG, WebP images or PDF files are allowed." },
      { status: 400 }
    );
  }

  const objectPath = `${authorizedFolder}/${Date.now()}-${crypto
    .randomBytes(6)
    .toString("hex")}.${detected.ext}`;

  const { error: uploadErr } = await service.storage
    .from("support-attachments")
    .upload(objectPath, arrayBuffer, {
      contentType: detected.mime,
      upsert: false,
    });

  if (uploadErr) {
    await logSystemError({
      severity: "error",
      source: "storage",
      route: "/api/after-sales/upload",
      message: `Support attachment upload failed: ${uploadErr.message}`,
      context: { mime: detected.mime, sizeBytes: file.size },
    });
    return NextResponse.json(
      { error: "Upload failed. Please try again in a moment." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, path: objectPath });
}
