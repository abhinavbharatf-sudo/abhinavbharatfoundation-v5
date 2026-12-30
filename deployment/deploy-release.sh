#!/usr/bin/env bash
# deploy-release.sh (v3) — Strict DOCROOT/STAGE_DIR isolation, cross-site guard,
# tamper-resistant SHA-256 verification, tar entry safety checks, confirmation
# gate, optional pre-deploy backup, and DRY_RUN default.
set -euo pipefail
SITE_KEY="${1:?Usage: deploy-release.sh <main|careers> <archive> <docroot> <stage-dir>}"
ARCHIVE="${2:?}"
DOCROOT="${3:?}"
STAGE_DIR="${4:?}"
DRY_RUN="${DRY_RUN:-true}"
CONFIRM_PROD_MUTATION="${CONFIRM_PROD_MUTATION:-NO}"
BACKUP_DIR="${BACKUP_DIR:-}"

case "$SITE_KEY" in
  main)
    APPROVED_ROOT="/home/abhinavb/public_html"
    APPROVED_STAGE="/home/abhinavb/staging-main"
    WRONG_PREFIX="careers-"
    ;;
  careers)
    APPROVED_ROOT="/home/abhinavb/careers.abfindiagov.org"
    APPROVED_STAGE="/home/abhinavb/staging-careers"
    WRONG_PREFIX="main-"
    ;;
  *) echo "ERROR: invalid SITE_KEY '$SITE_KEY' (must be main or careers)" >&2; exit 1 ;;
esac

# Fail closed: exact allowlist check before any filesystem operation
case "$DOCROOT" in
  /home/abhinavb/public_html|/home/abhinavb/careers.abfindiagov.org) ;;
  *) echo "ERROR: DOCROOT '$DOCROOT' rejected (not in approved allowlist)" >&2; exit 1 ;;
esac
[[ "$DOCROOT" == "$APPROVED_ROOT" ]] || { echo "ERROR: SITE_KEY '$SITE_KEY' does not match DOCROOT '$DOCROOT'" >&2; exit 1; }
[[ "$DOCROOT" != *".."* && "$ARCHIVE" != *".."* && "$STAGE_DIR" != *".."* ]] || { echo "ERROR: path traversal rejected" >&2; exit 1; }

ARCHIVE_BASENAME="$(basename -- "$ARCHIVE")"
if [[ "$ARCHIVE_BASENAME" == "${WRONG_PREFIX}"* || "$ARCHIVE_BASENAME" == "abf-${WRONG_PREFIX}"* ]]; then
  echo "ERROR: cross-site archive '$ARCHIVE_BASENAME' refused for SITE_KEY '$SITE_KEY'" >&2
  exit 1
fi
test -f "$ARCHIVE" || { echo "ERROR: archive not found: $ARCHIVE" >&2; exit 1; }
test ! -L "$ARCHIVE" || { echo "ERROR: refusing symlink archive: $ARCHIVE" >&2; exit 1; }

# Verify SHA-256 checksum directly against ARCHIVE (mandatory when DRY_RUN=false)
CHECKSUM_FILE="${ARCHIVE}.sha256"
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
  ACTUAL_HASH="$(sha256sum -- "$ARCHIVE" | awk '{print $1}')"
  if [[ "${ACTUAL_HASH,,}" != "${RECORDED_HASH,,}" ]]; then
    echo "ERROR: SHA-256 mismatch for $ARCHIVE (expected $RECORDED_HASH, got $ACTUAL_HASH)" >&2
    exit 1
  fi
  echo "OK: SHA-256 verified for $ARCHIVE_BASENAME"
elif [[ "$DRY_RUN" != "true" ]]; then
  echo "ERROR: missing mandatory checksum file ${CHECKSUM_FILE} for live deploy" >&2
  exit 1
else
  echo "WARN: ${CHECKSUM_FILE} missing (allowed in DRY_RUN only)" >&2
fi

# Validate archive entries before any extraction
TAR_LIST="$(tar -tvzf "$ARCHIVE")"
if printf '%s\n' "$TAR_LIST" | awk '
  {
    type = substr($1, 1, 1)
    if (type != "-" && type != "d") { bad = 1 }
    path = $6
    if (path ~ /^\// || path ~ /(^|\/)\.\.(\/|$)/) { bad = 1 }
    if ($0 ~ / -> /) { bad = 1 }
  }
  END { exit bad ? 1 : 0 }
'; then
  :
else
  echo "ERROR: release archive contains unsafe entries (absolute path, traversal, symlink/hardlink, or special file)" >&2
  exit 1
fi

if [[ "$DRY_RUN" == "true" ]]; then
  echo "[DRY-RUN] Verified SITE_KEY=$SITE_KEY DOCROOT=$DOCROOT STAGE_DIR=$STAGE_DIR"
  echo "[DRY-RUN] Would extract $ARCHIVE -> $STAGE_DIR and rsync (preserving .htaccess, cgi-bin/, .well-known/, php.ini, .user.ini)"
  tar -tzf "$ARCHIVE"
  exit 0
fi

[[ "$CONFIRM_PROD_MUTATION" == "YES_I_APPROVE" ]] || {
  echo "ERROR: real mutation blocked — set CONFIRM_PROD_MUTATION=YES_I_APPROVE explicitly" >&2
  exit 1
}

test ! -L "$DOCROOT" || { echo "ERROR: refusing to deploy through symlink DOCROOT" >&2; exit 1; }
test -d "$DOCROOT" || { echo "ERROR: DOCROOT directory does not exist: $DOCROOT" >&2; exit 1; }
case "$STAGE_DIR" in
  /home/abhinavb/staging-main|/home/abhinavb/staging-careers) ;;
  *) echo "ERROR: STAGE_DIR '$STAGE_DIR' rejected (must be /home/abhinavb/staging-main or /home/abhinavb/staging-careers)" >&2; exit 1 ;;
esac
[[ "$STAGE_DIR" == "$APPROVED_STAGE" ]] || { echo "ERROR: SITE_KEY '$SITE_KEY' does not match STAGE_DIR '$STAGE_DIR'" >&2; exit 1; }
test ! -L "$STAGE_DIR" || { echo "ERROR: refusing symlink STAGE_DIR: $STAGE_DIR" >&2; exit 1; }

# Optional atomic pre-deploy backup when BACKUP_DIR is specified
if [[ -n "$BACKUP_DIR" ]]; then
  [[ "$BACKUP_DIR" != *".."* ]] || { echo "ERROR: path traversal rejected in BACKUP_DIR" >&2; exit 1; }
  test ! -L "$BACKUP_DIR" || { echo "ERROR: refusing symlink BACKUP_DIR" >&2; exit 1; }
  mkdir -p -- "$BACKUP_DIR"
  TS="$(date -u +%Y%m%d-%H%M%S)"
  PRE_BACKUP="${BACKUP_DIR}/${SITE_KEY}-backup-${TS}-predeploy.tar.gz"
  tar -czf "${PRE_BACKUP}.tmp" -C "$DOCROOT" .
  tar -tzf "${PRE_BACKUP}.tmp" >/dev/null
  mv -- "${PRE_BACKUP}.tmp" "$PRE_BACKUP"
  sha256sum -- "$PRE_BACKUP" > "${PRE_BACKUP}.sha256"
  echo "BACKUP_OK=$PRE_BACKUP"
else
  echo "WARN: BACKUP_DIR not set — ensure caller captured a verified pre-deploy backup" >&2
fi

mkdir -p -- "$STAGE_DIR"
find "$STAGE_DIR" -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +
tar -xzf "$ARCHIVE" --no-same-owner --no-same-permissions -C "$STAGE_DIR"
test -f "$STAGE_DIR/index.html" || { echo "ERROR: staging index.html missing" >&2; exit 1; }

# Non-destructive rsync only: NO --delete, NO --delete-after, NO --delete-excluded, NO symlink traversal.
rsync -rt --no-owner --no-group --no-links \
  --exclude='.htaccess' \
  --exclude='cgi-bin/' \
  --exclude='.well-known/' \
  --exclude='php.ini' \
  --exclude='.user.ini' \
  --exclude='.env*' \
  --exclude='*.map' \
  --exclude='candidate-portal-preview.html' \
  --exclude='preview-step1-master-profile.html' \
  --exclude='test-step2-verification.html' \
  "$STAGE_DIR/" "$DOCROOT/"

echo "OK: deployed $ARCHIVE non-destructively to $DOCROOT (hosting config & unrelated files preserved)"
