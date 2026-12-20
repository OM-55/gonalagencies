#!/usr/bin/env node
/**
 * Gonal Zero-Cost Supabase Storage Backup Script
 *
 * Supabase database backups (even on Pro) do NOT include Storage buckets.
 * This script mirrors all 4 Gonal buckets (`product-images`, `brand-assets`,
 * `homepage-media`, `support-attachments`) to a local timestamped folder and
 * writes a `manifest.json` with SHA-256 hashes for integrity verification.
 *
 * Usage (PowerShell):
 *   $env:NEXT_PUBLIC_SUPABASE_URL = "https://<ref>.supabase.co"
 *   $env:SUPABASE_SERVICE_ROLE_KEY = "<service-role-key>"
 *   node scripts/backup-storage.mjs ./backups/storage
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const BUCKETS = [
  "product-images",
  "brand-assets",
  "homepage-media",
  "support-attachments",
];

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

if (!url || !serviceKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment."
  );
  process.exit(1);
}

const outRoot = path.resolve(
  process.argv[2] ||
    path.join("backups", "storage", new Date().toISOString().slice(0, 10))
);
fs.mkdirSync(outRoot, { recursive: true });

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function listRecursive(bucket, prefix = "") {
  const files = [];
  let offset = 0;
  const limit = 100;

  while (true) {
    const { data, error } = await supabase.storage.from(bucket).list(prefix, {
      limit,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw new Error(`${bucket}/${prefix}: ${error.message}`);
    if (!data || data.length === 0) break;

    for (const item of data) {
      const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
      // Folders in Supabase Storage have `id === null`
      if (!item.id) {
        const nested = await listRecursive(bucket, fullPath);
        files.push(...nested);
      } else {
        files.push(fullPath);
      }
    }

    if (data.length < limit) break;
    offset += limit;
  }

  return files;
}

async function main() {
  const manifest = {
    format: "gonal-storage-backup-v1",
    exportedAt: new Date().toISOString(),
    buckets: {},
    totalFiles: 0,
    totalBytes: 0,
    errors: [],
  };

  for (const bucket of BUCKETS) {
    console.log(`Scanning bucket: ${bucket}...`);
    const entries = [];
    try {
      const objectPaths = await listRecursive(bucket);
      for (const objPath of objectPaths) {
        const { data, error } = await supabase.storage
          .from(bucket)
          .download(objPath);
        if (error || !data) {
          manifest.errors.push(`${bucket}/${objPath}: ${error?.message ?? "download failed"}`);
          continue;
        }
        const buf = Buffer.from(await data.arrayBuffer());
        const dest = path.join(outRoot, bucket, ...objPath.split("/"));
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, buf);

        const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
        entries.push({ path: objPath, bytes: buf.length, sha256 });
        manifest.totalFiles += 1;
        manifest.totalBytes += buf.length;
      }
    } catch (err) {
      manifest.errors.push(
        `${bucket}: ${err instanceof Error ? err.message : String(err)}`
      );
    }
    manifest.buckets[bucket] = entries;
  }

  const manifestPath = path.join(outRoot, "manifest.json");
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");

  console.log(
    `Storage backup complete: ${manifest.totalFiles} files (${(
      manifest.totalBytes /
      (1024 * 1024)
    ).toFixed(2)} MB) -> ${outRoot}`
  );
  if (manifest.errors.length > 0) {
    console.warn(`Completed with ${manifest.errors.length} error(s). See manifest.json.`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Storage backup failed:", err);
  process.exit(1);
});
