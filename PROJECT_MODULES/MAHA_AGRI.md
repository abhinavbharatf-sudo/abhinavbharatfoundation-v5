# Module: MAHA-AGRI Operations Modules

- **Paths:** `src/modules/` (admin, agridoot, analytics, auth, documents, drone, edp, farmer, forms, geography, master, mission, notification, payments, platform, portal, requests, root, soil, upp, workflow, workforce).
- **State:** **Partially Implemented** (frontend domain modules; several endpoints rely on external `VITE_API_BASE_URL`).
- **Guardrail:** Verify whether backend API endpoints exist before activating any module in public production routes.
