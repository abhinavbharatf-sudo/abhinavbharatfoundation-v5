#!/usr/bin/env bash
# verify-live.sh (v3) — Bounded timeouts, retries, strict HTTP 200 / 404
# assertions, and optional RELEASE_SHA.txt validation.
set -euo pipefail
DOMAIN="${1:?Usage: verify-live.sh <https://domain> <main|careers> [expected_release_sha]}"
SITE_KEY="${2:?}"
EXPECTED_RELEASE_SHA="${3:-}"

DOMAIN="${DOMAIN%/}"
[[ "$DOMAIN" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?$ ]] || { echo "ERROR: domain must be a valid https:// origin without path/query" >&2; exit 1; }
CURL_OPTS=(--silent --show-error --connect-timeout 10 --max-time 15 --retry 2 --retry-delay 2)

if [[ "$SITE_KEY" == "main" ]]; then
  ROUTES=("/" "/careers" "/district-partner" "/contact")
elif [[ "$SITE_KEY" == "careers" ]]; then
  ROUTES=("/" "/home" "/careers" "/login" "/district-partner")
else
  echo "ERROR: invalid SITE_KEY '$SITE_KEY'" >&2; exit 1
fi

for r in "${ROUTES[@]}"; do
  code="$(curl "${CURL_OPTS[@]}" -o /dev/null -w '%{http_code}' "${DOMAIN}${r}")"
  echo "GET ${DOMAIN}${r} -> HTTP ${code}"
  [[ "$code" == "200" ]] || { echo "FAIL: expected HTTP 200 for ${r}, got ${code}" >&2; exit 1; }
done

miss_code="$(curl "${CURL_OPTS[@]}" -o /dev/null -w '%{http_code}' "${DOMAIN}/assets/does-not-exist.js")"
echo "GET ${DOMAIN}/assets/does-not-exist.js -> HTTP ${miss_code}"
[[ "$miss_code" == "404" ]] || { echo "FAIL: expected HTTP 404 for missing asset, got ${miss_code}" >&2; exit 1; }

if [[ -n "$EXPECTED_RELEASE_SHA" ]]; then
  live_sha="$(curl "${CURL_OPTS[@]}" "${DOMAIN}/RELEASE_SHA.txt" | tr -d '[:space:]')"
  echo "GET ${DOMAIN}/RELEASE_SHA.txt -> ${live_sha}"
  [[ "$live_sha" == "$EXPECTED_RELEASE_SHA" ]] || {
    echo "FAIL: expected RELEASE_SHA '${EXPECTED_RELEASE_SHA}', got '${live_sha}'" >&2
    exit 1
  }
fi
echo "OK: live verification passed for ${DOMAIN}"
