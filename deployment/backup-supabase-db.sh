#!/usr/bin/env bash
# backup-supabase-db.sh — Repeatable PostgreSQL custom-format backup with
# strict project-ref guard, SHA-256 checksum, manifest JSON, and TOC verification.
# Never prints database credentials or connection strings.
set -euo pipefail

PROJECT_REF="${1:?Usage: backup-supabase-db.sh <project_ref> <output_dir>}"
OUT_DIR="${2:?Usage: backup-supabase-db.sh <project_ref> <output_dir>}"
DB_URL_ENV="${DB_URL_ENV:-SUPABASE_DB_URL}"
RETENTION_KEEP="${RETENTION_KEEP:-0}" # 0 = do not auto-delete unless owner sets >= 2

# Validate env var name before indirect expansion and retention count before arithmetic
[[ "$DB_URL_ENV" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || {
  echo "ERROR: invalid env var name '$DB_URL_ENV'" >&2
  exit 1
}
[[ "$RETENTION_KEEP" =~ ^[0-9]+$ ]] || {
  echo "ERROR: RETENTION_KEEP must be a non-negative integer" >&2
  exit 1
}

# Strict canonical project-ref allowlist
case "$PROJECT_REF" in
  ehqpudikkkedgmsvycks) ENV_LABEL="production" ;;
  vlpschmvotaunsxcunnn) ENV_LABEL="staging" ;;
  dmtetjahbxedugszztla) echo "ERROR: quarantined legacy Supabase project ref '$PROJECT_REF' is blocked" >&2; exit 1 ;;
  *) echo "ERROR: unknown or unauthorized Supabase project ref '$PROJECT_REF'" >&2; exit 1 ;;
esac

DB_URL="${!DB_URL_ENV:-}"
[[ -n "$DB_URL" ]] || { echo "ERROR: required env var '$DB_URL_ENV' is unset" >&2; exit 1; }
[[ "$DB_URL" != *"dmtetjahbxedugszztla"* ]] || {
  echo "ERROR: resolved DB URL references quarantined legacy project ref — aborting" >&2
  exit 1
}
[[ "$DB_URL" == *"$PROJECT_REF"* ]] || {
  echo "ERROR: resolved DB URL does not match target project ref '$PROJECT_REF' — aborting" >&2
  exit 1
}

command -v pg_dump >/dev/null 2>&1 || { echo "ERROR: pg_dump not installed" >&2; exit 1; }
command -v pg_restore >/dev/null 2>&1 || { echo "ERROR: pg_restore not installed" >&2; exit 1; }
command -v sha256sum >/dev/null 2>&1 || { echo "ERROR: sha256sum not installed" >&2; exit 1; }

mkdir -p -- "$OUT_DIR"
TS="$(date -u +%Y%m%d-%H%M%S)"
ARCHIVE="${OUT_DIR}/supabase-${ENV_LABEL}-${PROJECT_REF}-${TS}.dump"
TMP_ARCHIVE="${ARCHIVE}.partial"
TMP_SHA="${ARCHIVE}.sha256.partial"
TMP_MANIFEST="${ARCHIVE}.manifest.json.partial"
trap 'rm -f -- "$TMP_ARCHIVE" "$TMP_SHA" "$TMP_MANIFEST"' EXIT

pg_dump --format=custom --no-owner --no-acl --file="$TMP_ARCHIVE" "$DB_URL"
TOC_LINES="$(pg_restore --list "$TMP_ARCHIVE" | wc -l | tr -d ' ')"
[[ "$TOC_LINES" -gt 0 ]] || { echo "ERROR: pg_restore --list returned empty TOC" >&2; exit 1; }

mv -- "$TMP_ARCHIVE" "$ARCHIVE"
ARCHIVE_NAME="$(basename -- "$ARCHIVE")"
SHA256="$(sha256sum -- "$ARCHIVE" | awk '{print $1}')"
SIZE_BYTES="$(wc -c < "$ARCHIVE" | tr -d ' ')"
printf '%s  %s\n' "$SHA256" "$ARCHIVE_NAME" > "$TMP_SHA"
mv -- "$TMP_SHA" "${ARCHIVE}.sha256"

cat > "$TMP_MANIFEST" <<EOF
{
  "project_ref": "${PROJECT_REF}",
  "environment": "${ENV_LABEL}",
  "timestamp_utc": "${TS}",
  "archive": "${ARCHIVE_NAME}",
  "size_bytes": ${SIZE_BYTES},
  "sha256": "${SHA256}",
  "pg_restore_toc_lines": ${TOC_LINES},
  "format": "pg_dump custom (--no-owner --no-acl)",
  "storage_included": false
}
EOF
mv -- "$TMP_MANIFEST" "${ARCHIVE}.manifest.json"

echo "OK: verified backup created -> $ARCHIVE ($SIZE_BYTES bytes, $TOC_LINES TOC lines, sha256=${SHA256:0:12}...)"

if [[ "$RETENTION_KEEP" -ge 2 ]]; then
  mapfile -t OLD < <(ls -1t -- "${OUT_DIR}/supabase-${ENV_LABEL}-${PROJECT_REF}-"*.dump 2>/dev/null | tail -n "+$((RETENTION_KEEP + 1))")
  for f in "${OLD[@]:-}"; do
    [[ -n "$f" && "$f" != "$ARCHIVE" ]] || continue
    rm -f -- "$f" "${f}.sha256" "${f}.manifest.json"
    echo "PRUNED: $f"
  done
fi
