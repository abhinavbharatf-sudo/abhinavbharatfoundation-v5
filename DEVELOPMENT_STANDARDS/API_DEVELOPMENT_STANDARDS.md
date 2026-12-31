# API Development Standards

1. Authenticate callers explicitly; never infer identity from request body or `localStorage`.
2. Enforce strict server-side authorization and ownership checks (NULL-safe).
3. Validate payloads strictly (types, ranges, enums, allowed fields).
4. Enforce idempotency on state-changing financial/booking endpoints.
5. Use constant-time comparisons for cryptographic signatures and tokens.
6. Never log passwords, tokens, API keys, OTPs, or unmasked PII.
7. Return consistent JSON errors with explicit status codes (`400`, `401`, `403`, `404`, `409`, `422`, `429`, `500`).
