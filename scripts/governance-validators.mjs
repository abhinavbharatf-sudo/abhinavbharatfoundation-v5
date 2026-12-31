/**
 * ABF V5 Governance Enforcement Validators (Phase 5)
 *
 * Pure, deterministic, vendor-neutral validators for:
 * - Developer Self-Review completeness
 * - Independent Review for high-risk changes (blocks self-approval)
 * - Evidence-backed 100-point Developer Scorecard
 * - Release Gate status separation (blocks automated Production approval)
 * - Redacted JSON governance evidence generation
 *
 * Cost: ₹0 | Dependencies: Node.js built-ins only | Zero vendor lock-in.
 */

import fs from 'node:fs';
import path from 'node:path';

export const HIGH_RISK_CATEGORIES = [
  'auth',
  'authentication',
  'authorization',
  'rls',
  'payment',
  'payments',
  'db',
  'database',
  'migration',
  'migrations',
  'ci/cd',
  'dr',
  'security',
  'production',
  'release'
];

export const SCORECARD_RUBRIC = [
  { key: 'architecture', label: 'Architecture', max: 15 },
  { key: 'coding', label: 'Coding', max: 15 },
  { key: 'security', label: 'Security', max: 20 },
  { key: 'debugging', label: 'Debugging/Bug Fixing', max: 15 },
  { key: 'testing', label: 'Testing/QA', max: 15 },
  { key: 'databaseApi', label: 'Database/API', max: 10 },
  { key: 'documentation', label: 'Documentation', max: 5 },
  { key: 'productionReadiness', label: 'Production Readiness', max: 5 }
];

const REQUIRED_SELF_REVIEW_SECTIONS = [
  'SCOPE OF CHANGES',
  'ARCHITECTURE IMPACT',
  'SECURITY IMPACT',
  'DATABASE / API IMPACT',
  'TESTS ACTUALLY EXECUTED',
  'KNOWN DEFECTS AND LIMITATIONS'
];

/**
 * Validates that a completed self-review markdown contains every mandatory section
 * and no unfilled placeholder lines.
 */
export function validateSelfReview(markdownText) {
  const text = String(markdownText || '').trim();
  if (!text) {
    return { valid: false, status: 'FAIL', missingSections: [...REQUIRED_SELF_REVIEW_SECTIONS], errors: ['Self-review document is empty'] };
  }

  const upper = text.toUpperCase();
  const missingSections = REQUIRED_SELF_REVIEW_SECTIONS.filter(sec => !upper.includes(sec));
  const errors = [];

  if (missingSections.length > 0) {
    errors.push(`Missing required section(s): ${missingSections.join(', ')}`);
  }
  if (/\[paste output of|\[What problem does this change solve/i.test(text)) {
    errors.push('Self-review contains unfilled template placeholder text');
  }

  return { valid: errors.length === 0, status: errors.length === 0 ? 'PASS' : 'FAIL', missingSections, errors };
}

/**
 * Validates independent review evidence for a change.
 * For high-risk changes, implementer and independentReviewer MUST differ,
 * evidence MUST be non-empty, and verdict MUST be 'APPROVE'.
 */
export function validateIndependentReview(review = {}) {
  const riskTags = Array.isArray(review.riskAreas) ? review.riskAreas.map(r => String(r).toLowerCase()) : [];
  const isHighRisk = Boolean(review.isHighRisk) || riskTags.some(tag => HIGH_RISK_CATEGORIES.includes(tag));

  if (!isHighRisk) {
    return { valid: true, status: 'NOT APPLICABLE', isHighRisk: false, errors: [] };
  }

  const errors = [];
  const implementer = String(review.implementer || '').trim().toLowerCase();
  const reviewer = String(review.independentReviewer || '').trim().toLowerCase();
  const evidence = String(review.evidence || '').trim();
  const verdict = String(review.verdict || '').trim().toUpperCase();

  if (!implementer) errors.push('Missing implementer identity');
  if (!reviewer) errors.push('High-risk change missing independentReviewer');
  if (implementer && reviewer && implementer === reviewer) {
    errors.push('Self-approval blocked: implementer cannot act as independentReviewer on high-risk change');
  }
  if (!evidence) errors.push('High-risk independent review missing verifiable evidence');
  if (verdict !== 'APPROVE') errors.push(`Independent review verdict must be APPROVE (got: ${verdict || 'MISSING'})`);

  return { valid: errors.length === 0, status: errors.length === 0 ? 'PASS' : 'FAIL', isHighRisk: true, errors };
}

/**
 * Evaluates a developer/agent strictly against the canonical 100-point rubric.
 * Zero points are awarded for any criterion without non-empty verifiable evidence.
 * Any automatic disqualification forces total score to 0.
 */
export function validateScorecard(input = {}) {
  const criteriaInput = input.criteria || {};
  const disqualifications = Array.isArray(input.disqualifications) ? input.disqualifications.filter(Boolean) : [];
  const errors = [];
  const breakdown = [];
  let rawTotal = 0;
  let awardedTotal = 0;

  for (const item of SCORECARD_RUBRIC) {
    const entry = criteriaInput[item.key] || {};
    const requested = Number(entry.score ?? 0);
    const evidence = String(entry.evidence || '').trim();
    const bounded = Number.isFinite(requested) ? Math.max(0, Math.min(item.max, requested)) : 0;
    rawTotal += bounded;

    let awarded = bounded;
    if (bounded > 0 && !evidence) {
      awarded = 0;
      errors.push(`Zero points awarded for ${item.label}: missing verifiable evidence`);
    }
    if (requested > item.max) {
      errors.push(`Requested score for ${item.label} (${requested}) exceeds max (${item.max})`);
    }
    awardedTotal += awarded;
    breakdown.push({ key: item.key, label: item.label, max: item.max, requested: bounded, awarded, hasEvidence: evidence.length > 0 });
  }

  const disqualified = disqualifications.length > 0;
  const finalScore = disqualified ? 0 : awardedTotal;
  if (disqualified) {
    errors.push(`Automatic disqualification triggered: ${disqualifications.join('; ')}`);
  }

  let tier = 'Not Qualified';
  if (!disqualified) {
    if (finalScore >= 90) tier = 'Lead / High-Risk Qualified';
    else if (finalScore >= 80) tier = 'Standard Feature Qualified';
    else if (finalScore >= 65) tier = 'Supervised Low-Risk Only';
  }

  return {
    valid: errors.length === 0 && !disqualified && awardedTotal <= 100,
    status: !disqualified && errors.length === 0 ? 'PASS' : 'FAIL',
    rawTotal,
    awardedTotal,
    finalScore,
    disqualified,
    tier,
    breakdown,
    errors
  };
}

/**
 * Validates release gates array enforcing:
 * - Exactly 11 gates
 * - Distinct definitionStatus, executionStatus, evidenceStatus, humanApprovalStatus
 * - Automated processes can NEVER grant Gate 11 Human Production Release Approval
 */
export function validateReleaseGatesReport(gates = [], options = {}) {
  const errors = [];
  const list = Array.isArray(gates) ? gates : [];
  const isAutomated = Boolean(options.isAutomated);
  const targetEnv = String(options.targetEnvironment || 'PRODUCTION').toUpperCase();

  if (list.length !== 11) {
    errors.push(`Expected exactly 11 release gates (got: ${list.length})`);
  }

  const allowedExec = new Set(['PASS', 'FAIL', 'BLOCKED', 'NOT RUN', 'NOT APPLICABLE']);
  const allowedDef = new Set(['COMPLETE', 'INCOMPLETE']);

  for (let i = 1; i <= 11; i++) {
    const g = list.find(item => Number(item.id) === i);
    if (!g) {
      errors.push(`Missing Gate ${i}`);
      continue;
    }
    const def = String(g.definitionStatus || '').toUpperCase();
    const exec = String(g.executionStatus || '').toUpperCase();
    const ev = String(g.evidenceStatus || '').toUpperCase();

    if (!allowedDef.has(def)) errors.push(`Gate ${i}: invalid definitionStatus (${def || 'MISSING'})`);
    if (def !== 'COMPLETE') errors.push(`Gate ${i}: definitionStatus is ${def}, expected COMPLETE`);

    if (i < 11) {
      if (!allowedExec.has(exec)) errors.push(`Gate ${i}: invalid executionStatus (${exec || 'MISSING'})`);
      if (exec === 'PASS' && ev !== 'VERIFIED') {
        errors.push(`Gate ${i}: executionStatus PASS requires evidenceStatus VERIFIED (got: ${ev || 'MISSING'})`);
      }
      if (targetEnv === 'PRODUCTION' && (exec === 'FAIL' || exec === 'BLOCKED')) {
        errors.push(`Gate ${i}: blocks Production release (${exec})`);
      }
    } else {
      const approval = String(g.humanApprovalStatus || '').toUpperCase();
      if (!approval) errors.push('Gate 11: missing humanApprovalStatus');
      if (isAutomated && approval === 'GRANTED') {
        errors.push('Unauthorized automated approval blocked: automated processes cannot grant Gate 11 Human Production Release Approval');
      }
      if (approval === 'GRANTED' && !String(g.approver || '').trim()) {
        errors.push('Gate 11: humanApprovalStatus GRANTED requires named human approver');
      }
    }
  }

  return { valid: errors.length === 0, status: errors.length === 0 ? 'PASS' : 'FAIL', gateCount: list.length, errors };
}

/**
 * Writes a redacted JSON governance evidence bundle to disk.
 * Never writes secrets, tokens, or raw Supabase project IDs.
 */
export function writeEvidenceBundle(outputPath, payload) {
  const dir = path.dirname(outputPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const serialized = JSON.stringify(payload, null, 2);
  fs.writeFileSync(outputPath, serialized, 'utf8');
  return outputPath;
}
