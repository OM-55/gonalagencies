import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/**
 * Validates MIME type and file size server-side before uploading to a Supabase Storage bucket.
 * Caller MUST verify admin RBAC before invoking.
 */
export async function uploadValidatedImage(params: {
  file: File;
  bucket: "product-images" | "store-branding" | "banners";
  folder: string;
}): Promise<{ ok: true; publicUrl: string } | { ok: false; error: string }> {
  const { file, bucket, folder } = params;

  if (!file || file.size === 0) {
    return { ok: false, error: "Please choose a valid image file." };
  }

  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, error: "Image must be 5 MB or smaller." };
  }

  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    return {
      ok: false,
      error: "Only JPG, PNG, WebP, or AVIF images are allowed.",
    };
  }

  const ext =
    file.type === "image/png"
      ? "png"
      : file.type === "image/webp"
        ? "webp"
        : file.type === "image/avif"
          ? "avif"
          : "jpg";

  const safeFolder = folder.replace(/[^a-zA-Z0-9_-]/g, "");
  const path = `${safeFolder}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;

  const supabase = await createSupabaseServerClient();
  const arrayBuffer = await file.arrayBuffer();

  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, arrayBuffer, {
      contentType: file.type,
      cacheControl: "31536000",
      upsert: false,
    });

  if (error) {
    return { ok: false, error: `Upload failed: ${error.message}` };
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from(bucket).getPublicUrl(path);

  return { ok: true, publicUrl };
}
