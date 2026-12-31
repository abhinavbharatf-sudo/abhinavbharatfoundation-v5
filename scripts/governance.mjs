#!/usr/bin/env node
/**
 * ABF V5 Governance Enforcement - Main Entry Point
 * 
 * This script runs all automated governance checks.
 * It uses only existing project dependencies (Node.js built-ins).
 * Cost: ₹0, Zero vendor lock-in.
 */

import { governanceCheck } from './governance-check.mjs';
import { selfReview } from './self-review.mjs';
import { independentReview } from './independent-review.mjs';
import { scorecardEval } from './scorecard.mjs';
import { releaseGatesValidate } from './release-gates.mjs';
import { runNegativeTests } from './negative-tests.mjs';

const COMMAND = process.argv[2];

async function main() {
  switch (COMMAND) {
    case 'check':
      await governanceCheck();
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
  check              Run all automated governance checks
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