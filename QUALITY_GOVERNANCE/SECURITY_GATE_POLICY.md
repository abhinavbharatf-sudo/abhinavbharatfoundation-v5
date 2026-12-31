# Security Gate Policy

## Release-Blocking Conditions (Automatic `FAIL`)

- Exposed secret, token, password, OTP, private key, or DPAPI vault in Git/logs/artifacts.
- Missing RLS or unauthorized cross-tenant `SELECT/INSERT/UPDATE/DELETE`.
- Non-atomic slot/balance mutation allowing double booking or double spend.
- Missing constant-time HMAC verification or replay protection on payment webhooks.
- Direct client-side payment verification or sandbox bypass left in code.
- Any reference targeting quarantined project `QUARANTINED_SUPABASE_REF` as active.
- Unresolved `CRITICAL` or `HIGH` dependency vulnerability with reachable exploit path.
