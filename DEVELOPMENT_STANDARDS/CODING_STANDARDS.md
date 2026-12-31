# Coding Standards

1. **Strict TypeScript:** Avoid `any`, `@ts-ignore`, and disabled lint rules unless explicitly justified. Keep zero regressions vs. `scripts/check-typecheck-baseline.mjs`.
2. **Modularity:** Small, single-purpose functions and components. Reuse existing helpers before creating new ones.
3. **Fail Closed:** Validate inputs, environment variables, and authorization at entry points. Never add silent fallbacks or default secrets.
4. **Error Handling:** Return explicit structured errors; never swallow exceptions silently.
5. **No Magic Values:** Centralize constants (project refs, fee values, lifecycle stages, bucket lists).
6. **File Hygiene:** No leftover debug logs, dead code, temp files, or unrelated formatting churn.
