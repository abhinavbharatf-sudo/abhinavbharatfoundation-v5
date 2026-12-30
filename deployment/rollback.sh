#!/usr/bin/env bash
# rollback.sh (v4) — Hardened Website Rollback with strict DOCROOT allowlist,
# cross-site archive guard, tamper-resistant SHA-256 verification, tar entry
# safety checks, hosting-config exclusions, and post-rollback live verification.
set -euo pipefail

SITE_KEY="${1:?Usage: rollback.sh <main|careers> <backup.tar.gz> <docroot> [expected_release_sha]}"
BACKUP_ARCHIVE="${2:?Usage: rollback.sh <main|careers> <backup.tar.gz> <docroot> [expected_release_sha]}"
DOCROOT="${3:?Usage: rollback.sh <main|careers> <backup.tar.gz> <docroot> [expected_release_sha]}"
EXPECTED_RELEASE_SHA="${4:-}"
DRY_RUN="${DRY_RUN:-true}"
CONFIRM_PROD_MUTATION="${CONFIRM_PROD_MUTATION:-NO}"
SKIP_LIVE_VERIFY="${SKIP_LIVE_VERIFY:-false}"
SCRIPT_DIR="$(cd -- "$(dirname -- "$0")" && pwd)"

case "$SITE_KEY" in
  main)
    APPROVED_ROOT="/home/abhinavb/public_html"
    DOMAIN="https://abfindiagov.org"
    WRONG_PREFIX="careers-backup-"
    ;;
  careers)
    APPROVED_ROOT="/home/abhinavb/careers.abfindiagov.org"
    DOMAIN="https://careers.abfindiagov.org"
    WRONG_PREFIX="main-backup-"
    ;;
  *) echo "ERROR: invalid SITE_KEY '$SITE_KEY' (must be main or careers)" >&2; exit 1 ;;
esac

case "$DOCROOT" in
  /home/abhinavb/public_html|/home/abhinavb/careers.abfindiagov.org) ;;
  *) echo "ERROR: DOCROOT '$DOCROOT' rejected (not in approved allowlist)" >&2; exit 1 ;;
esac
[[ "$DOCROOT" == "$APPROVED_ROOT" ]] || { echo "ERROR: SITE_KEY '$SITE_KEY' does not match DOCROOT '$DOCROOT'" >&2; exit 1; }
[[ "$DOCROOT" != *".."* && "$BACKUP_ARCHIVE" != *".."* ]] || { echo "ERROR: path traversal rejected" >&2; exit 1; }
ARCHIVE_BASENAME="$(basename -- "$BACKUP_ARCHIVE")"
if [[ "$ARCHIVE_BASENAME" == "${WRONG_PREFIX}"* ]]; then
  echo "ERROR: cross-site backup archive '$ARCHIVE_BASENAME' refused for SITE_KEY '$SITE_KEY'" >&2
  exit 1
fi
test -f "$BACKUP_ARCHIVE" || { echo "ERROR: backup archive not found: $BACKUP_ARCHIVE" >&2; exit 1; }
test ! -L "$BACKUP_ARCHIVE" || { echo "ERROR: refusing symlink backup archive" >&2; exit 1; }

# Verify SHA-256 checksum directly against BACKUP_ARCHIVE (mandatory when DRY_RUN=false)
CHECKSUM_FILE="${BACKUP_ARCHIVE}.sha256"
if [[ -e "$CHECKSUM_FILE" || -L "$CHECKSUM_FILE" ]]; then
  test ! -L "$CHECKSUM_FILE" || { echo "ERROR: refusing symlink checksum file: $CHECKSUM_FILE" >&2; exit 1; }
  test -f "$CHECKSUM_FILE" || { echo "ERROR: invalid checksum file: $CHECKSUM_FILE" >&2; exit 1; }
  RECORDED_LINE="$(head -n 1 -- "$CHECKSUM_FILE" | tr -d '\r')"
  RECORDED_HASH="${RECORDED_LINE%%[[:space:]]*}"
  if [[ ! "$RECORDED_HASH" =~ ^[0-9a-fA-F]{64}$ ]]; then
    echo "ERROR: malformed SHA-256 hash in $CHECKSUM_FILE" >&2
    exit 1
  fi
  RECORDED_NAME="$(printf '%s' "$RECORDED_LINE" | awk '{print $2}')"
  RECORDED_NAME="${RECORDED_NAME#\*}"
  if [[ -n "$RECORDED_NAME" && "$RECORDED_NAME" != "$ARCHIVE_BASENAME" && "$RECORDED_NAME" != "./$ARCHIVE_BASENAME" ]]; then
    echo "ERROR: checksum file target '$RECORDED_NAME' does not match archive '$ARCHIVE_BASENAME'" >&2
    exit 1
  fi
  ACTUAL_HASH="$(sha256sum -- "$BACKUP_ARCHIVE" | awk '{print $1}')"
  if [[ "${ACTUAL_HASH,,}" != "${RECORDED_HASH,,}" ]]; then
    echo "ERROR: SHA-256 mismatch for $BACKUP_ARCHIVE (expected $RECORDED_HASH, got $ACTUAL_HASH)" >&2
    exit 1
  fi
  echo "OK: SHA-256 verified for $ARCHIVE_BASENAME"
elif [[ "$DRY_RUN" != "true" ]]; then
  echo "ERROR: missing mandatory checksum file ${CHECKSUM_FILE} for live rollback" >&2
  exit 1
else
  echo "WARN: ${CHECKSUM_FILE} missing (allowed in DRY_RUN only)" >&2
fi

# Validate archive integrity and reject unsafe tar entries (traversal, absolute paths, links, devices)
TAR_LIST="$(tar -tvzf "$BACKUP_ARCHIVE")"
if printf '%s\n' "$TAR_LIST" | awk '
  {
    type = substr($1, 1, 1)
    if (type != "-" && type != "d") { print "UNSAFE_TYPE:" $0; bad = 1 }
    path = $6
    if (path ~ /^\// || path ~ /(^|\/)\.\.(\/|$)/) { print "UNSAFE_PATH:" path; bad = 1 }
    if ($0 ~ / -> /) { print "UNSAFE_LINK:" $0; bad = 1 }
  }
  END { exit bad ? 1 : 0 }
'; then
  :
else
  echo "ERROR: backup archive contains unsafe entries (absolute path, traversal, symlink/hardlink, or special file)" >&2
  exit 1
fi

# Verify index.html exists inside archive before allowing rollback
tar -tzf "$BACKUP_ARCHIVE" | grep -Eq '(^\./index\.html$|^index\.html$)' || {
  echo "ERROR: backup archive missing index.html" >&2
  exit 1
}

if [[ "$DRY_RUN" == "true" ]]; then
  echo "[DRY-RUN] Verified rollback plan: SITE_KEY=$SITE_KEY ARCHIVE=$BACKUP_ARCHIVE -> DOCROOT=$DOCROOT (verify $DOMAIN)"
  exit 0
fi

[[ "$CONFIRM_PROD_MUTATION" == "YES_I_APPROVE" ]] || {
  echo "ERROR: real rollback blocked — set CONFIRM_PROD_MUTATION=YES_I_APPROVE explicitly" >&2
  exit 1
}

test ! -L "$DOCROOT" || { echo "ERROR: refusing to rollback through symlink DOCROOT" >&2; exit 1; }
test -d "$DOCROOT" || { echo "ERROR: DOCROOT directory does not exist: $DOCROOT" >&2; exit 1; }

TMP_RESTORE="$(mktemp -d)"
chmod 700 -- "$TMP_RESTORE"
trap 'if [[ -n "${TMP_RESTORE:-}" && -d "$TMP_RESTORE" ]]; then rm -rf -- "$TMP_RESTORE"; fi' EXIT
tar -xzf "$BACKUP_ARCHIVE" --no-same-owner --no-same-permissions -C "$TMP_RESTORE"
test -f "$TMP_RESTORE/index.html" || { echo "ERROR: extracted archive missing index.html" >&2; exit 1; }

RESTORED_SHA="UNKNOWN"
if [[ -f "$TMP_RESTORE/RELEASE_SHA.txt" && ! -L "$TMP_RESTORE/RELEASE_SHA.txt" ]]; then
  RESTORED_SHA="$(tr -d '[:space:]' < "$TMP_RESTORE/RELEASE_SHA.txt")"
fi
if [[ -n "$EXPECTED_RELEASE_SHA" && "$RESTORED_SHA" != "$EXPECTED_RELEASE_SHA" ]]; then
  echo "ERROR: restored archive RELEASE_SHA '$RESTORED_SHA' does not match expected '$EXPECTED_RELEASE_SHA'" >&2
  exit 1
fi
echo "INFO: restoring RELEASE_SHA=${RESTORED_SHA} to ${DOCROOT}"

# Preserve hosting-level configuration & sensitive files on target docroot
rsync -rt --no-owner --no-group --no-links --delete \
  --exclude='.htaccess' \
  --exclude='cgi-bin/' \
  --exclude='.well-known/' \
  --exclude='php.ini' \
  --exclude='.user.ini' \
  --exclude='.env*' \
  --exclude='*.map' \
  "$TMP_RESTORE/" "$DOCROOT/"

if [[ "$SKIP_LIVE_VERIFY" != "true" ]]; then
  if ! bash "$SCRIPT_DIR/verify-live.sh" "$DOMAIN" "$SITE_KEY" "$EXPECTED_RELEASE_SHA"; then
    echo "EMERGENCY: post-rollback live verification FAILED for $DOMAIN" >&2
    exit 2
  fi
else
  echo "WARN: SKIP_LIVE_VERIFY=true — post-rollback HTTP verification was bypassed" >&2
fi

echo "OK: rolled back and verified $DOMAIN (RELEASE_SHA=${RESTORED_SHA}) from $BACKUP_ARCHIVE"
