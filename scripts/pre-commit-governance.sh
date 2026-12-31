#!/usr/bin/env sh
# Optional vendor-neutral local pre-commit governance hook (Phase 5).
# To enable manually: cp scripts/pre-commit-governance.sh .git/hooks/pre-commit && chmod +x .git/hooks/pre-commit
# Does NOT modify Production or protected workflows. Cost: ₹0.

set -e

echo "[ABF V5 Governance] Running negative tests..."
node scripts/governance.mjs negative-tests

echo "[ABF V5 Governance] Running release gate validation..."
node scripts/governance.mjs release-gates
