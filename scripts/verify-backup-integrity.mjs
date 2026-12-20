#!/usr/bin/env node
/**
 * Gonal Backup Integrity Verification Utility
 *
 * Supports:
 * 1. JSON Business Data Snapshot (`gonal-data-snapshot-YYYY-MM-DD.json`)
 *    - Verifies `_meta.format`, recomputes SHA-256 of `tables`, confirms row counts match.
 * 2. PostgreSQL SQL Dump (`gonal-full-db-*.sql`)
 *    - Verifies non-empty PostgreSQL header, `CREATE TABLE` statements, and `.sha256` sidecar file.
 * 3. Storage Backup Manifest (`manifest.json`)
 *    - Verifies every backed-up file exists on disk and matches its recorded SHA-256 digest.
 *
 * Usage:
 *   node scripts/verify-backup-integrity.mjs <path-to-json-or-sql-or-manifest>
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const target = process.argv[2];
if (!target) {
  console.error(
    "Usage: node scripts/verify-backup-integrity.mjs <snapshot.json | dump.sql | manifest.json>"
  );
  process.exit(1);
}

const resolved = path.resolve(target);
if (!fs.existsSync(resolved)) {
  console.error(`File not found: ${resolved}`);
  process.exit(1);
}

function sha256Buffer(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

if (resolved.endsWith(".sql")) {
  const buf = fs.readFileSync(resolved);
  const text = buf.toString("utf8");
  const hasPgHeader = text.includes("PostgreSQL database dump");
  const hasTables = /CREATE TABLE\s+/i.test(text);
  const actualHash = sha256Buffer(buf);

  const sidecarPath = `${resolved}.sha256`;
  let sidecarMatch = null;
  if (fs.existsSync(sidecarPath)) {
    const expected = fs.readFileSync(sidecarPath, "utf8").trim().split(/\s+/)[0];
    sidecarMatch = expected?.toLowerCase() === actualHash.toLowerCase();
  }

  const ok = hasPgHeader && hasTables && sidecarMatch !== false;
  console.log(
    JSON.stringify(
      {
        type: "pg_dump_sql",
        file: path.basename(resolved),
        bytes: buf.length,
        hasPgHeader,
        hasTables,
        sha256: actualHash,
        sidecarVerified: sidecarMatch,
        status: ok ? "PASS" : "FAIL",
      },
      null,
      2
    )
  );
  process.exit(ok ? 0 : 1);
}

if (resolved.endsWith(".json")) {
  const parsed = JSON.parse(fs.readFileSync(resolved, "utf8"));

  if (parsed?.format === "gonal-storage-backup-v1") {
    const baseDir = path.dirname(resolved);
    let checked = 0;
    let mismatches = 0;
    for (const [bucket, entries] of Object.entries(parsed.buckets ?? {})) {
      for (const entry of entries) {
        const filePath = path.join(baseDir, bucket, ...entry.path.split("/"));
        checked += 1;
        if (!fs.existsSync(filePath)) {
          mismatches += 1;
          continue;
        }
        const actual = sha256Buffer(fs.readFileSync(filePath));
        if (actual !== entry.sha256) {
          mismatches += 1;
        }
      }
    }
    const ok = mismatches === 0;
    console.log(
      JSON.stringify(
        {
          type: "storage_backup_manifest",
          checkedFiles: checked,
          mismatches,
          status: ok ? "PASS" : "FAIL",
        },
        null,
        2
      )
    );
    process.exit(ok ? 0 : 1);
  }

  if (parsed?._meta?.format === "gonal-business-data-snapshot-v1") {
    const expectedSha = parsed._meta.integritySha256;
    const actualSha = crypto
      .createHash("sha256")
      .update(JSON.stringify(parsed.tables))
      .digest("hex");
    const shaMatches = expectedSha === actualSha;

    let rowCountMismatches = 0;
    for (const [table, expectedCount] of Object.entries(
      parsed._meta.rowCounts ?? {}
    )) {
      const actualCount = Array.isArray(parsed.tables?.[table])
        ? parsed.tables[table].length
        : -1;
      if (actualCount !== expectedCount) {
        rowCountMismatches += 1;
      }
    }

    const ok = shaMatches && rowCountMismatches === 0;
    console.log(
      JSON.stringify(
        {
          type: "json_business_snapshot",
          exportedAt: parsed._meta.exportedAt,
          tableCount: parsed._meta.tableCount,
          totalRows: parsed._meta.totalRows,
          shaMatches,
          rowCountMismatches,
          status: ok ? "PASS" : "FAIL",
        },
        null,
        2
      )
    );
    process.exit(ok ? 0 : 1);
  }

  console.error("Unrecognized JSON backup format.");
  process.exit(1);
}

console.error("Unsupported file extension. Pass a .json or .sql backup file.");
process.exit(1);
