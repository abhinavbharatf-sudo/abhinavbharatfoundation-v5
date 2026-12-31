# Project Overview

**Repository:** `abhinavbharatf-sudo/abhinavbharatfoundation-v5`  
**Platform:** Abhinav Bharat Foundation (ABF) V5 & MAHA-AGRI Digital Operations Platform  
**Cost Constraint:** ₹0 additional expenditure unless explicitly approved by the owner.

## Websites & Subdomains (`deployment/sites.json`)

| Site Key | URL | Status |
| :--- | :--- | :--- |
| `main` | `https://abfindiagov.org/` | Live (Under Construction homepage preserved) |
| `careers` | `https://careers.abfindiagov.org/` | Live (Careers & Recruitment Portal) |
| `partners` | `https://partners.abfindiagov.org/` | `planned_not_deployed` |

## Core Pillars

1. **Main Website** — Public foundation landing & informational pages.
2. **Careers Portal (RMS)** — Candidate registration, applications, payments, interview slots, evaluations, and appointment letters.
3. **EDBP** — Exclusive District Business Partner onboarding, atomic slot booking, and Razorpay webhook settlement (on separate feature branch & Staging).
4. **MAHA-AGRI Modules** — Modular domain services under `src/modules/` (EDP, farmer, drone, soil, payments, workflow, master, geography, admin).
5. **Disaster Recovery & CI/CD** — Automated GitHub Actions builds, rollback tooling, and daily laptop-independent encrypted backups.

See [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) and [CURRENT_PROJECT_STATE.md](CURRENT_PROJECT_STATE.md).
