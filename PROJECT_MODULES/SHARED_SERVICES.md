# Module: Shared Services

- **Paths:** `src/lib/` (Supabase client, auth context, hostname routing, feature flags, security helpers), `src/services/` (WhatsApp/WhatAPI), `src/components/` (shared header/footer/layout/Turnstile).
- **State:** **Deployed**.
- **Guardrail:** Any edit to shared auth, routing, WhatsApp OTP, or layout triggers **cross-module Change Impact Analysis** across Main Website, Careers, and EDBP.
