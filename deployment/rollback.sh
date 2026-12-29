#!/usr/bin/env bash
# rollback.sh (v3) — Hardened Website Rollback with strict DOCROOT allowlist,
# mandatory SHA-256 verification in live mode, hosting-config exclusions, and
# post-rollback live verification.
set -euo pipefail

SITE_KEY="${1:?Usage: rollback.sh <main|careers> <backup.tar.gz> <docroot>}"
BACKUP_ARCHIVE="${2:?Usage: rollback.sh <main|careers> <backup.tar.gz> <docroot>}"
DOCROOT="${3:?Usage: rollback.sh <main|careers> <backup.tar.gz> <docroot>}"
DRY_RUN="${DRY_RUN:-true}"
CONFIRM_PROD_MUTATION="${CONFIRM_PROD_MUTATION:-NO}"
SKIP_LIVE_VERIFY="${SKIP_LIVE_VERIFY:-false}"
SCRIPT_DIR="$(cd -- "$(dirname -- "$0")" && pwd)"

case "$SITE_KEY" in
  main)    APPROVED_ROOT="/home/abhinavb/public_html"; DOMAIN="https://abfindiagov.org" ;;
  careers) APPROVED_ROOT="/home/abhinavb/careers.abfindiagov.org"; DOMAIN="https://careers.abfindiagov.org" ;;
  *) echo "ERROR: invalid SITE_KEY '$SITE_KEY' (must be main or careers)" >&2; exit 1 ;;
esac

case "$DOCROOT" in
  /home/abhinavb/public_html|/home/abhinavb/careers.abfindiagov.org) ;;
  *) echo "ERROR: DOCROOT '$DOCROOT' rejected (not in approved allowlist)" >&2; exit 1 ;;
esac
[[ "$DOCROOT" == "$APPROVED_ROOT" ]] || { echo "ERROR: SITE_KEY '$SITE_KEY' does not match DOCROOT '$DOCROOT'" >&2; exit 1; }
[[ "$DOCROOT" != *".."* && "$BACKUP_ARCHIVE" != *".."* ]] || { echo "ERROR: path traversal rejected" >&2; exit 1; }
test -f "$BACKUP_ARCHIVE" || { echo "ERROR: backup archive not found: $BACKUP_ARCHIVE" >&2; exit 1; }
test ! -L "$BACKUP_ARCHIVE" || { echo "ERROR: refusing symlink backup archive" >&2; exit 1; }

# Verify SHA-256 checksum (mandatory when DRY_RUN=false)
if [[ -f "${BACKUP_ARCHIVE}.sha256" ]]; then
  (cd -- "$(dirname -- "$BACKUP_ARCHIVE")" && sha256sum -c -- "$(basename -- "${BACKUP_ARCHIVE}.sha256")")
elif [[ "$DRY_RUN" != "true" ]]; then
  echo "ERROR: missing mandatory checksum file ${BACKUP_ARCHIVE}.sha256 for live rollback" >&2
  exit 1
else
  echo "WARN: ${BACKUP_ARCHIVE}.sha256 missing (allowed in DRY_RUN only)" >&2
fi

tar -tzf "$BACKUP_ARCHIVE" >/dev/null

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

TMP_RESTORE="$(mktemp -d)"
trap 'rm -rf -- "$TMP_RESTORE"' EXIT
tar -xzpf "$BACKUP_ARCHIVE" -C "$TMP_RESTORE"
test -f "$TMP_RESTORE/index.html" || { echo "ERROR: extracted archive missing index.html" >&2; exit 1; }

# Preserve hosting-level configuration & sensitive files on target docroot
rsync -a --delete \
  --exclude='.htaccess' \
  --exclude='cgi-bin/' \
  --exclude='.well-known/' \
  --exclude='php.ini' \
  --exclude='.user.ini' \
  --exclude='.env*' \
  --exclude='*.map' \
  "$TMP_RESTORE/" "$DOCROOT/"

if [[ "$SKIP_LIVE_VERIFY" != "true" ]]; then
  if ! bash "$SCRIPT_DIR/verify-live.sh" "$DOMAIN" "$SITE_KEY"; then
    echo "EMERGENCY: post-rollback live verification FAILED for $DOMAIN" >&2
    exit 2
  fi
fi

echo "OK: rolled back and verified $DOMAIN from $BACKUP_ARCHIVE"
