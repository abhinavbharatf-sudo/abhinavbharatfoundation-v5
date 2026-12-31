# Authentication & Authorization

## Core Rules

1. **Session Source of Truth:** Only verified Supabase Auth JWT sessions (`auth.uid()`). Never trust `localStorage` flags, query parameters, or client-supplied user IDs for authorization.
2. **Role Separation:**
   - `anon`: Strictly public read-only where explicitly approved.
   - `authenticated`: Scoped strictly to own records (`user_id = auth.uid()`).
   - Staff (`admin`, `edbp_officer`, `interviewer`, `hr`, `hr_manager`): Scoped operational access.
   - Management (`super_admin`, `state_admin`, `director`): Approvals, configuration, destructive actions.
   - `service_role`: Server-side Edge Functions and webhooks only — **never** bundled in frontend code.
3. **WhatsApp OTP:** Both Careers and EDBP share the existing `whatsapp` Edge Function (`v13` on Staging). Do not break Careers auth when updating EDBP auth.
4. **Storage Isolation:** All 10 Production buckets are private. DR backup export uses the scoped `dr-storage-exporter` user with `app_metadata.dr_storage_exporter = true` and 5 `dr_storage_exporter_*` RLS policies (read-only).

## Known Limitation

- Full shared Supabase Auth OTP JWT session bridge between Careers and EDBP remains pending final Staging integration. See [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).
