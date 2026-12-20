<#
.SYNOPSIS
  Gonal Zero-Cost Full PostgreSQL Backup Script (pg_dump + SHA-256 Checksum).

.DESCRIPTION
  Creates a complete logical SQL dump of the Gonal Supabase PostgreSQL database
  (tables, data, RLS policies, functions, triggers, and sequences) and generates
  a `.sha256` integrity checksum file.

  Use this on Supabase Free Plan (where automated daily backups are not included)
  alongside `scripts/backup-storage.mjs` for binary images/attachments.

.USAGE
  1. Get your direct PostgreSQL connection URI from:
     Supabase Dashboard -> Project Settings -> Database -> Connection string (URI)
  2. Run:
     $env:SUPABASE_DB_URL = "postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres"
     .\scripts\backup-db.ps1 -OutDir ".\backups\db"
  3. Verify backup integrity:
     node .\scripts\verify-backup-integrity.mjs ".\backups\db\<file>.sql"
#>

param(
  [string]$OutDir = ".\backups\db",
  [string]$DbUrl = $env:SUPABASE_DB_URL
)

$ErrorActionPreference = "Stop"

if (-not $DbUrl) {
  Write-Error "Missing SUPABASE_DB_URL. Set `$env:SUPABASE_DB_URL or pass -DbUrl before running."
  exit 1
}

$pgDump = Get-Command pg_dump -ErrorAction SilentlyContinue
if (-not $pgDump) {
  Write-Error "pg_dump was not found on PATH. Install PostgreSQL client tools (or scoop/winget install PostgreSQL.PostgreSQL) and retry."
  exit 1
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$stamp = (Get-Date).ToUniversalTime().ToString("yyyy-MM-dd_HHmmssZ")
$sqlPath = Join-Path $OutDir "gonal-full-db-$stamp.sql"
$hashPath = "$sqlPath.sha256"

Write-Host "Starting full PostgreSQL logical backup to $sqlPath ..."
& pg_dump --no-owner --no-privileges --format=plain --schema=public --file="$sqlPath" "$DbUrl"

if ($LASTEXITCODE -ne 0) {
  Write-Error "pg_dump failed with exit code $LASTEXITCODE."
  exit $LASTEXITCODE
}

$fileInfo = Get-Item $sqlPath
if ($fileInfo.Length -lt 1024) {
  Write-Error "Backup file is unexpectedly small ($($fileInfo.Length) bytes). Check database connectivity."
  exit 1
}

$hash = (Get-FileHash -Path $sqlPath -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  $(Split-Path $sqlPath -Leaf)" | Set-Content -Path $hashPath -Encoding utf8

Write-Host "Backup complete!"
Write-Host "  SQL file : $sqlPath ($([Math]::Round($fileInfo.Length / 1KB, 1)) KB)"
Write-Host "  SHA-256  : $hash"
Write-Host "  Checksum : $hashPath"
Write-Host "Store both files safely in Google Drive or an external backup drive."
