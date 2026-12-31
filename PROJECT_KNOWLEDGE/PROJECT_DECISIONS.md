# Architectural Decision Records (ADR Summary)

| ID | Decision | Rationale | Status |
| :--- | :--- | :--- | :--- |
| ADR-001 | ₹0 additional budget mandate | Avoid recurring cloud/API fees; prefer open-source & free tiers | Active |
| ADR-002 | Vendor-neutral Markdown/Git governance | Work seamlessly across humans and any AI coding tool | Active |
| ADR-003 | Strict Production/Staging/Quarantined separation | Prevent accidental data loss or cross-environment contamination | Active |
| ADR-004 | Laptop-independent GitHub Actions DR backup | Owner laptop may stay powered off 4–7+ consecutive days | Active (PR #6/#7) |
| ADR-005 | Scoped `dr_storage_exporter` over `service_role` | Least-privilege read-only backup of 10 private Storage buckets | Active |
| ADR-006 | Atomic PostgreSQL `FOR UPDATE` RPCs for slots | Eliminate race-condition double booking | Active |
| ADR-007 | Constant-time HMAC-SHA256 + `event_id` idempotency | Prevent spoofed or replayed payment webhooks | Active |
| ADR-008 | Separate permanent knowledge vs. live project state | Prevent stale docs from misleading future audits | Active |
