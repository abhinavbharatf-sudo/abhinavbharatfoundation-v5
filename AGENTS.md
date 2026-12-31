# ABF V5 Universal Development Governance — AGENTS.md

**Canonical Control Document** | **Cost:** ₹0 additional | **Vendor Lock-In:** None (Markdown, Git, JSON, YAML, open-source tools only)

> This is the single mandatory entry point for every human developer and AI coding agent working in `abhinavbharatf-sudo/abhinavbharatfoundation-v5`. Tool-specific configs, if any, must remain thin optional adapters referencing this file.

## Non-Negotiable Environment Boundaries

| Environment | Supabase Project Ref | Policy |
| :--- | :--- | :--- |
| **Production** | `ehqpudikkkedgmsvycks` | **STRICTLY READ-ONLY / PROTECTED.** Never connect for writes, migrate, deploy, or alter data/secrets without explicit owner approval. |
| **Staging** | `vlpschmvotaunsxcunnn` | Development & QA target only. Never run destructive SQL or unapproved resets. |
| **Quarantined** | `dmtetjahbxedugszztla` | **PERMANENTLY BLOCKED.** Never access, resume, query, or reference as an active target. |

## Mandatory 17-Step Operating Protocol

1. Read this `AGENTS.md` before starting any work.
2. Read relevant docs in [PROJECT_KNOWLEDGE/](PROJECT_KNOWLEDGE/PROJECT_OVERVIEW.md).
3. Identify the target module in [PROJECT_MODULES/](PROJECT_MODULES/MAIN_WEBSITE.md).
4. Understand existing architecture before modifying code.
5. Perform [Change Impact Analysis](QUALITY_GOVERNANCE/CHANGE_IMPACT_ANALYSIS.md).
6. Identify affected databases, APIs, auth flows, payments, CI/CD, and DR.
7. Follow [Security Standards](DEVELOPMENT_STANDARDS/SECURITY_STANDARDS.md).
8. Follow [Coding Standards](DEVELOPMENT_STANDARDS/CODING_STANDARDS.md).
9. Perform thorough self-review before asking for review.
10. Run all applicable automated tests, typecheck baseline, and build.
11. Identify, reproduce, and fix root-cause defects ([Bug Management](DEVELOPMENT_STANDARDS/BUG_MANAGEMENT.md)).
12. Provide verifiable evidence (commands, outputs, exit codes, commit SHAs).
13. Update only relevant docs ([Documentation Standards](DEVELOPMENT_STANDARDS/DOCUMENTATION_STANDARDS.md)).
14. **Never fabricate** passing test results, runs, or verifications.
15. **Never disable or skip** tests to hide failures.
16. **Never introduce** unnecessary or paid dependencies without owner approval.
17. **Never deploy, merge to `main`, or touch Production/DR** without explicit human approval.

## Quick Navigation

- **Knowledge:** [PROJECT_KNOWLEDGE/PROJECT_OVERVIEW.md](PROJECT_KNOWLEDGE/PROJECT_OVERVIEW.md) | [CURRENT_PROJECT_STATE.md](PROJECT_KNOWLEDGE/CURRENT_PROJECT_STATE.md) | [KNOWN_LIMITATIONS.md](PROJECT_KNOWLEDGE/KNOWN_LIMITATIONS.md)
- **Standards:** [DEVELOPER_QUALITY_STANDARDS.md](DEVELOPMENT_STANDARDS/DEVELOPER_QUALITY_STANDARDS.md) | [DEVELOPER_SELECTION.md](DEVELOPMENT_STANDARDS/DEVELOPER_SELECTION.md) | [GIT_WORKFLOW.md](DEVELOPMENT_STANDARDS/GIT_WORKFLOW.md) | [RELEASE_APPROVAL.md](DEVELOPMENT_STANDARDS/RELEASE_APPROVAL.md)
- **Modules:** [MAIN_WEBSITE.md](PROJECT_MODULES/MAIN_WEBSITE.md) | [CAREERS.md](PROJECT_MODULES/CAREERS.md) | [EDBP.md](PROJECT_MODULES/EDBP.md) | [MAHA_AGRI.md](PROJECT_MODULES/MAHA_AGRI.md) | [SHARED_SERVICES.md](PROJECT_MODULES/SHARED_SERVICES.md)
- **Governance:** [QUALITY_GATE_POLICY.md](QUALITY_GOVERNANCE/QUALITY_GATE_POLICY.md) | [SECURITY_GATE_POLICY.md](QUALITY_GOVERNANCE/SECURITY_GATE_POLICY.md) | [DEVELOPER_SCORECARD.md](QUALITY_GOVERNANCE/DEVELOPER_SCORECARD.md) | [DEFINITION_OF_DONE.md](QUALITY_GOVERNANCE/DEFINITION_OF_DONE.md)
- **Reports:** [QUALITY_REPORTS/](QUALITY_REPORTS/SECURITY_AUDITS/README.md)
- **Specialist Skills:** [SKILLS/](SKILLS/frontend-development/SKILL.md)

## Protected Assets

- `main` branch (PR-only merges with human approval).
- DR checkpoint branch `feat/abf-v5-dr-final-checkpoint-20261231` and tag `abf-v5-dr-checkpoint-20261231`.
- `.github/workflows/prod-daily-backup.yml` and existing encrypted backups.
- Existing documentation under `documentation/` (preserved; do not overwrite without inspection).
