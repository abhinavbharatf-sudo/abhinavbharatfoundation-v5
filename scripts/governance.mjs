#!/usr/bin/env node
/**
 * ABF V5 Governance Enforcement - Main Entry Point
 * 
 * This script runs all automated governance checks.
 * It uses only existing project dependencies (Node.js built-ins).
 * Cost: ₹0, Zero vendor lock-in.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { governanceCheck } from './governance-check.mjs';
import { selfReview } from './self-review.mjs';
import { independentReview } from './independent-review.mjs';
import { scorecardEval } from './scorecard.mjs';
import { releaseGatesValidate } from './release-gates.mjs';
import { runNegativeTests } from './negative-tests.mjs';
import { writeEvidenceBundle } from './governance-validators.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const COMMAND = process.argv[2];

function printWorkflow() {
  console.log(`
ABF V5 Unified Development Workflow (12 Stages)
===============================================
1.  REQUIREMENT                  -> Confirm explicit scope and target environment
2.  TASK CLASSIFICATION          -> Low / Medium / High-Risk (auth, RLS, payments, DB, CI/CD, DR)
3.  ARCHITECTURE / IMPACT REVIEW -> Read AGENTS.md, CURRENT_PROJECT_STATE.md, CHANGE_IMPACT_ANALYSIS.md
4.  SPECIALIST AGENT ROUTING     -> Load relevant SKILLS/*/SKILL.md
5.  IMPLEMENTATION               -> Minimal diff, no hardcoded secrets, no vendor lock-in
6.  DEVELOPER SELF-REVIEW        -> node scripts/governance.mjs self-review
7.  AUTOMATED GOVERNANCE CHECKS  -> npm run governance:check (GOV-01..GOV-16)
8.  TESTING                      -> Unit, Careers (429), Deployment/DR, TS baseline, Vite build
9.  INDEPENDENT REVIEW           -> Mandatory for high-risk (node scripts/governance.mjs independent-review)
10. QUALITY SCORECARD            -> Evidence-backed 100-point rubric (node scripts/governance.mjs scorecard)
11. RELEASE GATE VALIDATION      -> node scripts/governance.mjs release-gates (11 gates)
12. HUMAN APPROVAL               -> Gate 11 Human Owner ONLY (never automated)
`);
}

async function generateEvidence() {
  const result = await governanceCheck({ returnResult: true });
  const branch = spawnSync('git', ['branch', '--show-current'], { cwd: PROJECT_ROOT, encoding: 'utf8' }).stdout.trim();
  const commit = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: PROJECT_ROOT, encoding: 'utf8' }).stdout.trim();
  const outPath = path.join(PROJECT_ROOT, 'artifacts', 'governance-evidence', 'latest.json');
  writeEvidenceBundle(outPath, {
    generatedAt: new Date().toISOString(),
    branch,
    commit,
    costInr: 0,
    vendorLockIn: false,
    humanReleaseApproval: 'NOT GRANTED',
    counts: result.counts,
    checks: result.results
  });
  console.log(`📄 Redacted governance evidence written to: ${outPath}`);
  if (!result.counts.valid || result.counts.fail > 0) {
    process.exit(1);
  }
}

async function main() {
  switch (COMMAND) {
    case 'check':
      await governanceCheck();
      break;
    case 'workflow':
      printWorkflow();
      break;
    case 'evidence':
      await generateEvidence();
      break;
    case 'self-review':
      await selfReview();
      break;
    case 'independent-review':
      await independentReview();
      break;
    case 'scorecard':
      await scorecardEval();
      break;
    case 'release-gates':
      await releaseGatesValidate();
      break;
    case 'negative-tests':
      await runNegativeTests();
      break;
    case 'help':
    default:
      console.log(`
ABF V5 Governance Enforcement Tool
==================================

Usage: node scripts/governance.mjs <command>

Commands:
  check              Run all 16 automated governance checks (GOV-01..GOV-16)
  workflow           Display the unified 12-stage development workflow
  evidence           Run checks and write redacted JSON evidence bundle
  self-review        Generate mandatory self-review template
  independent-review Generate independent review checklist for high-risk changes
  scorecard          Evaluate developer/agent against 100-point scorecard
  release-gates      Validate release gate definition vs execution status
  negative-tests     Run negative tests to verify violations are blocked
  help               Show this help

All checks use only existing project dependencies. No paid tools.
      `);
      break;
  }
}

main().catch(err => {
  console.error('Governance enforcement error:', err);
  process.exit(1);
});