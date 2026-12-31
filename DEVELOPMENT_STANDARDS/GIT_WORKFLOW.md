# Git Workflow

1. **Protected Branches:** Never commit or push directly to `main`. Never force-push or rewrite shared history.
2. **Branch Naming:** `feat/<scope>`, `fix/<scope>`, `chore/<scope>`, `docs/<scope>`, `ci/<scope>`.
3. **Commit Format:** Conventional commits (`feat(edbp): ...`, `fix(dr): ...`, `docs(governance): ...`).
4. **Before Committing:** Inspect `git status` and `git diff`; verify zero `.env`, keys, dumps, backups, or unrelated edits are staged.
5. **Protected DR Refs:** Never modify `feat/abf-v5-dr-final-checkpoint-20261231` or tag `abf-v5-dr-checkpoint-20261231`.
6. **Pull Requests:** Include objective, impact analysis, test evidence, exit codes, and rollback note.
