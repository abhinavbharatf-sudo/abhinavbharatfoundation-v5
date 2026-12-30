#!/usr/bin/env bash
# restore-supabase-db.sh — Safe PostgreSQL restore with mandatory SHA-256 check,
# TOC validation, DRY_RUN default, env-only credential passing (zero password on argv),
# and hard Production/Staging/Quarantined restore protection.
set -euo pipefail
set +x 2>/dev/null || true

ARCHIVE="${1:?Usage: restore-supabase-db.sh <backup.dump> <target_db_url_env>}"
TARGET_URL_ENV="${2:-ISOLATED_RESTORE_DB_URL}"
DRY_RUN="${DRY_RUN:-true}"
CONFIRM_RESTORE="${CONFIRM_RESTORE:-NO}"
ALLOW_PRODUCTION_RESTORE="${ALLOW_PRODUCTION_RESTORE:-NO}"

# Fail closed on invalid DRY_RUN or env var identifier
case "$DRY_RUN" in
  true|false) ;;
  *) echo "ERROR: DRY_RUN must be 'true' or 'false' (got '$DRY_RUN')" >&2; exit 1 ;;
esac
[[ "$TARGET_URL_ENV" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || {
  echo "ERROR: invalid target env var name '$TARGET_URL_ENV'" >&2
  exit 1
}

command -v sha256sum >/dev/null 2>&1 || { echo "ERROR: sha256sum not installed" >&2; exit 1; }
command -v pg_restore >/dev/null 2>&1 || { echo "ERROR: pg_restore not installed" >&2; exit 1; }

test -f "$ARCHIVE" || { echo "ERROR: backup archive not found: $ARCHIVE" >&2; exit 1; }
test -f "${ARCHIVE}.sha256" || { echo "ERROR: mandatory checksum file missing: ${ARCHIVE}.sha256" >&2; exit 1; }

# Reject tampered checksum files containing extra lines or referencing a different file
ARCHIVE_NAME="$(basename -- "$ARCHIVE")"
SHA_LINE_COUNT="$(wc -l < "${ARCHIVE}.sha256" | tr -d ' ')"
[[ "$SHA_LINE_COUNT" -eq 1 ]] || {
  echo "ERROR: checksum file must contain exactly one entry: ${ARCHIVE}.sha256" >&2
  exit 1
}
SHA_FILE_ENTRY="$(awk '{sub(/^[*]/, "", $2); print $2}' "${ARCHIVE}.sha256")"
[[ "$SHA_FILE_ENTRY" == "$ARCHIVE_NAME" ]] || {
  echo "ERROR: checksum file target mismatch (expected '$ARCHIVE_NAME')" >&2
  exit 1
}

(cd -- "$(dirname -- "$ARCHIVE")" && sha256sum -c -- "$(basename -- "${ARCHIVE}.sha256")")
TOC_LINES="$(pg_restore --list "$ARCHIVE" | wc -l | tr -d ' ')"
[[ "$TOC_LINES" -gt 0 ]] || { echo "ERROR: invalid or empty backup TOC" >&2; exit 1; }

if [[ "$DRY_RUN" == "true" ]]; then
  echo "[DRY-RUN] Verified $ARCHIVE ($TOC_LINES TOC lines). Would restore using env var '$TARGET_URL_ENV'."
  exit 0
fi

TARGET_URL="${!TARGET_URL_ENV:-}"
[[ -n "$TARGET_URL" ]] || { echo "ERROR: target env var '$TARGET_URL_ENV' is unset" >&2; exit 1; }

# Hard fail-closed block against quarantined legacy ref
if [[ "$TARGET_URL" == *"dmtetjahbxedugszztla"* ]]; then
  echo "ERROR: refusing restore into quarantined legacy project ref dmtetjahbxedugszztla" >&2
  exit 1
fi

# Hard fail-closed block against Staging ref
if [[ "$TARGET_URL" == *"vlpschmvotaunsxcunnn"* ]]; then
  echo "ERROR: refusing restore into Staging project ref vlpschmvotaunsxcunnn" >&2
  exit 1
fi

# Hard fail-closed guard against accidental Production restore
if [[ "$TARGET_URL" == *"ehqpudikkkedgmsvycks"* && "$ALLOW_PRODUCTION_RESTORE" != "YES_I_APPROVE_PROD_RESTORE" ]]; then
  echo "ERROR: refusing restore into Production ehqpudikkkedgmsvycks without explicit ALLOW_PRODUCTION_RESTORE=YES_I_APPROVE_PROD_RESTORE" >&2
  exit 1
fi

[[ "$CONFIRM_RESTORE" == "YES_I_APPROVE" ]] || {
  echo "ERROR: restore blocked — set CONFIRM_RESTORE=YES_I_APPROVE explicitly" >&2
  exit 1
}

# Parse PostgreSQL URI into libpq env vars (NEVER pass password on CLI argv)
parse_pg_uri() {
  local raw="$1"
  local rest="${raw#*://}"
  if [[ "$rest" == "$raw" ]]; then
    echo "ERROR: invalid target database URL scheme" >&2
    return 1
  fi
  local auth_host="${rest%%/*}"
  local path_q=""
  [[ "$rest" == */* ]] && path_q="${rest#*/}"
  local db_part="${path_q%%\?*}"
  local query_part=""
  [[ "$path_q" == *\?* ]] && query_part="${path_q#*\?}"

  local userinfo="" hostport="$auth_host"
  if [[ "$auth_host" == *@* ]]; then
    userinfo="${auth_host%@*}"
    hostport="${auth_host##*@}"
  fi
  if [[ "$userinfo" == *:* ]]; then
    PGUSER="${userinfo%%:*}"
    PGPASSWORD="${userinfo#*:}"
  else
    PGUSER="$userinfo"
    PGPASSWORD=""
  fi
  if [[ "$hostport" == *:* ]]; then
    PGHOST="${hostport%%:*}"
    PGPORT="${hostport##*:}"
  else
    PGHOST="$hostport"
    PGPORT="5432"
  fi
  PGDATABASE="${db_part:-postgres}"
  PGSSLMODE="require"
  if [[ "$query_part" =~ sslmode=([A-Za-z-]+) ]]; then
    PGSSLMODE="${BASH_REMATCH[1]}"
  fi
  export PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE
}

cleanup() {
  unset PGPASSWORD TARGET_URL 2>/dev/null || true
}
trap cleanup EXIT INT TERM

(
  parse_pg_uri "$TARGET_URL"
  pg_restore --no-owner --no-acl --clean --if-exists --dbname="$PGDATABASE" "$ARCHIVE"
)
echo "OK: restored $ARCHIVE ($TOC_LINES TOC entries) into target referenced by $TARGET_URL_ENV"
