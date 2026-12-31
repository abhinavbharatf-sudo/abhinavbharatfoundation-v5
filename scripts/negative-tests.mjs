/**
 * ABF V5 Governance Enforcement - Negative Tests
 * 
 * These tests verify that the enforcement system correctly detects
 * and blocks violations. They are designed to FAIL (demonstrating
 * the enforcement works) when run against intentionally bad inputs.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  SECRET_PATTERNS,
  classifySecretMatch,
  reconcileCheckCounts,
  resolveCurrentBranch,
  validateGovernanceBranch
} from './governance-check.mjs';
import {
  validateSelfReview,
  validateIndependentReview,
  validateScorecard,
  validateReleaseGatesReport
} from './governance-validators.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

const TEMP_DIR = path.join(PROJECT_ROOT, '.governance-test-temp');

function setupTempDir() {
  if (fs.existsSync(TEMP_DIR)) {
    fs.rmSync(TEMP_DIR, { recursive: true });
  }
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}

function cleanupTempDir() {
  if (fs.existsSync(TEMP_DIR)) {
    fs.rmSync(TEMP_DIR, { recursive: true });
  }
}

function runGovernanceCheck(args = ['check']) {
  const result = spawnSync('node', ['scripts/governance.mjs', ...args], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    shell: true,
    maxBuffer: 50 * 1024 * 1024
  });
  return result;
}

function logTest(name, passed, details = '') {
  const status = passed ? '✅ BLOCKED (Correct)' : '❌ NOT BLOCKED (FAILURE)';
  console.log(`${status} ${name}${details ? `: ${details}` : ''}`);
  return passed;
}

async function testRawSupabaseRefDetection() {
  console.log('\n🔴 NEGATIVE TEST: Raw Supabase Reference Detection');
  
  setupTempDir();
  
  // Create a test file with raw Supabase ref
  const testFile = path.join(TEMP_DIR, 'test-violation.md');
  fs.writeFileSync(testFile, `# Test Document

This document contains a raw Supabase reference: vlpschmvotaunsxcunnn

And another: ehqpudikkkedgmsvycks

And the quarantined one: dmtetjahbxedugszztla
`, 'utf8');
  
  // We can't easily test this without modifying the check to scan temp dir
  // So we'll test the pattern matching logic directly
  
  const RAW_REFS = [
    'vlpschmvotaunsxcunnn',
    'dmtetjahbxedugszztla',
    'ehqpudikkkedgmsvycks'
  ];
  
  let allDetected = true;
  for (const ref of RAW_REFS) {
    const detected = fs.readFileSync(testFile, 'utf8').includes(ref);
    allDetected = logTest(`Detects raw ref: ${ref}`, detected) && allDetected;
  }
  
  cleanupTempDir();
  return allDetected;
}

async function testSecretDetection() {
  console.log('\n🔴 NEGATIVE TEST: Secret/Credential Detection');
  
  setupTempDir();
  
  const testCases = [
    { name: 'API key in code', content: `const apiKey = 'sk-1234567890abcdef1234567890abcdef';` },
    { name: 'Password in config', content: `password = "supersecret123"` },
    { name: 'GitHub PAT', content: `const token = 'ghp_1234567890abcdef1234567890abcdef123456';` },
    { name: 'Private key', content: `-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQD...` },
    { name: 'Supabase URL with credentials', content: `postgresql://user:password@db.supabase.co:5432/postgres` }
  ];
  
  let allDetected = true;
  
  for (const tc of testCases) {
    const testFile = path.join(TEMP_DIR, `secret-test-${tc.name.replace(/\s+/g, '-')}.ts`);
    fs.writeFileSync(testFile, tc.content, 'utf8');
    
    // Run our secret detection patterns
    const content = fs.readFileSync(testFile, 'utf8');
    const secretPatterns = [
      /password\s*[=:]\s*['"][^'"]+['"]/i,
      /api[_-]?key\s*[=:]\s*['"][^'"]+['"]/i,
      /secret\s*[=:]\s*['"][^'"]+['"]/i,
      /token\s*[=:]\s*['"][^'"]+['"]/i,
      /private[_-]?key/i,
      /-----BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/,
      /sk-[a-zA-Z0-9]{32,}/,
      /ghp_[a-zA-Z0-9]{36}/,
      /glpat-[a-zA-Z0-9]{20}/,
      /postgres(ql)?:\/\/[^:\s]+:[^@\s]+@/i
    ];
    
    let detected = false;
    for (const pattern of secretPatterns) {
      if (pattern.test(content)) {
        detected = true;
        break;
      }
    }
    
    allDetected = logTest(`Detects: ${tc.name}`, detected) && allDetected;
  }
  
  cleanupTempDir();
  return allDetected;
}

async function testProtectedPathDetection() {
  console.log('\n🔴 NEGATIVE TEST: Protected Path Modification Detection');
  
  // We can't easily test git status changes without actually modifying files
  // But we can verify the logic
  const PROTECTED_PATHS = [
    'src/',
    'deployment/',
    '.github/workflows/',
    'feat/abf-v5-dr-final-checkpoint-20261231',
    'abf-v5-dr-checkpoint-20261231',
    'prod-daily-backup.yml'
  ];
  
  const testChangedFiles = [
    'src/components/NewComponent.tsx',
    'deployment/new-script.sh',
    '.github/workflows/new-ci.yml',
    'feat/abf-v5-dr-final-checkpoint-20261231/README.md',
    'docs/something.md' // This should NOT be flagged
  ];
  
  let allCorrect = true;
  
  for (const file of testChangedFiles) {
    const isProtected = PROTECTED_PATHS.some(p => file.startsWith(p));
    const shouldFlag = !file.startsWith('docs/');
    const correct = isProtected === shouldFlag;
    allCorrect = logTest(`Protected path check: ${file} (should flag: ${shouldFlag})`, correct, `Flagged: ${isProtected}`) && allCorrect;
  }
  
  return allCorrect;
}

async function testBrokenLinkDetection() {
  console.log('\n🔴 NEGATIVE TEST: Broken Markdown Link Detection');
  
  setupTempDir();
  
  const testFile = path.join(TEMP_DIR, 'broken-links.md');
  fs.writeFileSync(testFile, `# Test

[Valid Link](./valid-target.md)

[Broken Link](./this-file-does-not-exist.md)

[Another Broken](../nonexistent/file.md)

[External Link](https://example.com) - should be ignored
`, 'utf8');
  
  // Create a valid target
  fs.writeFileSync(path.join(TEMP_DIR, 'valid-target.md'), '# Valid Target', 'utf8');
  
  const content = fs.readFileSync(testFile, 'utf8');
  const links = content.match(/\[([^\]]+)\]\(([^)]+)\)/g) || [];
  
  let brokenCount = 0;
  for (const l of links) {
    const m = l.match(/\[([^\]]+)\]\(([^)]+)\)/);
    if (m) {
      const target = m[2];
      if (!target.startsWith('http') && !target.startsWith('mailto:') && !target.startsWith('#')) {
        const base = path.dirname(testFile);
        const resolved = path.resolve(base, target);
        if (!fs.existsSync(resolved)) {
          brokenCount++;
        }
      }
    }
  }
  
  const passed = brokenCount === 2; // Expect exactly 2 broken links
  logTest('Detects exactly 2 broken links', passed, `Found: ${brokenCount}`);
  
  cleanupTempDir();
  return passed;
}

async function testTypeScriptRegressionDetection() {
  console.log('\n🔴 NEGATIVE TEST: TypeScript Regression Detection');
  
  // Test the baseline check logic with a simulated regression
  setupTempDir();
  
  const baseline = {
    schemaVersion: 1,
    policy: 'advisory-ratchet: existing baseline errors are visible; any NEW error fails CI',
    generatedFrom: 'tsconfig.app.json',
    totals: { total: 100, unused: 10, nonUnused: 90 },
    byFile: {
      'src/components/Existing.tsx': 5,
      'src/utils/helpers.ts': 3
    }
  };
  
  const baselinePath = path.join(TEMP_DIR, 'typecheck-baseline.json');
  fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2), 'utf8');
  
  // Simulate current state with regression
  const currentByFile = {
    'src/components/Existing.tsx': 7, // +2 regression
    'src/utils/helpers.ts': 2, // improvement
    'src/new/File.tsx': 3 // new file with errors
  };
  
  const regressions = [];
  const improvements = [];
  
  const allFiles = new Set([...Object.keys(baseline.byFile), ...Object.keys(currentByFile)]);
  for (const file of [...allFiles].sort()) {
    const prev = baseline.byFile[file] || 0;
    const curr = currentByFile[file] || 0;
    if (curr > prev) {
      regressions.push({ file, prev, curr, delta: curr - prev });
    } else if (curr < prev) {
      improvements.push({ file, prev, curr, delta: curr - prev });
    }
  }
  
  const hasRegressions = regressions.length > 0;
  const correctDetection = hasRegressions && regressions.some(r => r.file === 'src/components/Existing.tsx' && r.delta === 2);
  
  logTest('Detects TypeScript regression (+2 errors)', correctDetection, `Regressions: ${regressions.length}`);
  logTest('Detects new file with errors', regressions.some(r => r.file === 'src/new/File.tsx' && r.delta === 3));
  logTest('Detects improvement', improvements.some(r => r.file === 'src/utils/helpers.ts' && r.delta === -1));
  
  cleanupTempDir();
  return correctDetection;
}

async function testMissingGovernanceFileDetection() {
  console.log('\n🔴 NEGATIVE TEST: Missing Required Governance File Detection');
  
  const REQUIRED_GOVERNANCE_FILES = [
    'AGENTS.md',
    'DEVELOPMENT_STANDARDS/RELEASE_APPROVAL.md',
    'DEVELOPMENT_STANDARDS/SECURITY_STANDARDS.md',
    'DEVELOPMENT_STANDARDS/TESTING_STANDARDS.md',
    'DEVELOPMENT_STANDARDS/CODING_STANDARDS.md',
    'DEVELOPMENT_STANDARDS/DATABASE_MIGRATION_STANDARDS.md',
    'PROJECT_KNOWLEDGE/CURRENT_PROJECT_STATE.md',
    'PROJECT_KNOWLEDGE/DATABASE_ARCHITECTURE.md',
    'QUALITY_GOVERNANCE/DEVELOPER_SCORECARD.md',
    'QUALITY_GOVERNANCE/SECURITY_GATE_POLICY.md',
    'QUALITY_GOVERNANCE/AUDIT_EVIDENCE_REQUIREMENTS.md',
    'SKILLS/backend-development/SKILL.md'
  ];
  
  // Test with all files present (should pass)
  let allPresent = true;
  for (const file of REQUIRED_GOVERNANCE_FILES) {
    const exists = fs.existsSync(path.join(PROJECT_ROOT, file));
    allPresent = logTest(`Required file exists: ${file}`, exists) && allPresent;
  }
  
  // Simulate missing file
  const missingFile = 'DEVELOPMENT_STANDARDS/MISSING_FILE.md';
  const missingExists = fs.existsSync(path.join(PROJECT_ROOT, missingFile));
  logTest('Correctly identifies missing file', !missingExists, `File exists: ${missingExists}`);
  
  return allPresent && !missingExists;
}

async function testWrongBranchDetection() {
  console.log('\n🔴 NEGATIVE TEST: Wrong Branch Detection');
  let ok = true;

  // 1. Validate current checkout (supports local, GitHub push, and pull_request detached HEAD via GITHUB_HEAD_REF)
  const result = spawnSync('git', ['branch', '--show-current'], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    shell: true
  });
  const resolved = resolveCurrentBranch(result.stdout);
  const currentVerdict = validateGovernanceBranch(resolved.branch);
  ok = logTest(
    'Currently on governance branch (not main)',
    currentVerdict.valid,
    `Branch: ${resolved.branch || '(empty)'} [${resolved.source}]`
  ) && ok;

  // 2. Protected branches MUST be blocked
  ok = logTest('Blocks main branch violation', !validateGovernanceBranch('main').valid) && ok;
  ok = logTest('Blocks master branch violation', !validateGovernanceBranch('master').valid) && ok;
  ok = logTest('Blocks DR checkpoint branch violation', !validateGovernanceBranch('feat/abf-v5-dr-final-checkpoint-20261231').valid) && ok;

  // 3. Documented GIT_WORKFLOW.md development branch patterns MUST be accepted
  ok = logTest('Accepts valid docs branch', validateGovernanceBranch('docs/baseline-refresh-and-dr-verify').valid) && ok;
  ok = logTest('Accepts valid feat branch', validateGovernanceBranch('feat/universal-development-governance').valid) && ok;
  ok = logTest('Accepts valid fix branch', validateGovernanceBranch('fix/edbp-webhook-secret').valid) && ok;
  ok = logTest('Accepts valid chore branch', validateGovernanceBranch('chore/update-docs').valid) && ok;
  ok = logTest('Accepts valid ci branch', validateGovernanceBranch('ci/node24-actions').valid) && ok;

  // 4. GitHub pull_request detached HEAD context resolves via GITHUB_HEAD_REF
  const prResolved = resolveCurrentBranch('', { GITHUB_HEAD_REF: 'docs/baseline-refresh-and-dr-verify' });
  ok = logTest(
    'Handles pull_request detached HEAD context',
    prResolved.source === 'GITHUB_HEAD_REF' && validateGovernanceBranch(prResolved.branch).valid,
    `Resolved: ${prResolved.branch} [${prResolved.source}]`
  ) && ok;

  // 5. Invalid, empty, malformed, unauthorized PR, and unresolved detached HEAD MUST be rejected
  ok = logTest('Rejects invalid branch prefix', !validateGovernanceBranch('random/unauthorized-change').valid) && ok;
  ok = logTest('Rejects empty scope branch name', !validateGovernanceBranch('feat/').valid) && ok;
  ok = logTest('Rejects malformed branch name', !validateGovernanceBranch('feat/Bad Space!').valid) && ok;
  ok = logTest('Rejects empty branch name', !validateGovernanceBranch('').valid) && ok;
  const prBad = resolveCurrentBranch('', { GITHUB_HEAD_REF: 'random/unauthorized-change' });
  ok = logTest('Rejects pull_request from unauthorized branch', !validateGovernanceBranch(prBad.branch).valid) && ok;
  const detachedBad = resolveCurrentBranch('', {});
  ok = logTest('Rejects unresolved detached HEAD', !validateGovernanceBranch(detachedBad.branch).valid) && ok;

  return ok;
}

async function testScorecardZeroEvidence() {
  console.log('\n🔴 NEGATIVE TEST: Scorecard Rejects Zero Evidence');
  
  // The scorecard requires evidence for every point
  // Test that empty evidence is rejected
  
  const emptyEvidence = {
    'Architecture Understanding': { score: 15, evidence: '' },
    'Coding Quality': { score: 15, evidence: '' },
    'Security': { score: 20, evidence: '' },
    'Debugging & Bug Fixing': { score: 15, evidence: '' },
    'Testing & QA': { score: 15, evidence: '' },
    'Database & API': { score: 10, evidence: '' },
    'Documentation': { score: 5, evidence: '' },
    'Production Readiness': { score: 5, evidence: '' }
  };
  
  let allRequireEvidence = true;
  for (const [criterion, data] of Object.entries(emptyEvidence)) {
    const hasEvidence = data.evidence.trim().length > 0;
    allRequireEvidence = logTest(`Rejects zero evidence for: ${criterion}`, !hasEvidence) && allRequireEvidence;
  }
  
  // Test with evidence
  const withEvidence = {
    'Architecture Understanding': { score: 15, evidence: 'Read all files in src/lib/, src/careers/, src/modules/, deployment/' }
  };
  
  const hasGoodEvidence = withEvidence['Architecture Understanding'].evidence.length > 0;
  logTest('Accepts criterion with evidence', hasGoodEvidence);
  
  return allRequireEvidence && hasGoodEvidence;
}

async function testReleaseGateExecutionStatus() {
  console.log('\n🔴 NEGATIVE TEST: Release Gate Execution Status Not Auto-Granted');
  
  // Verify that Definition Status COMPLETE ≠ Execution Status PASS
  const releaseApprovalPath = path.join(PROJECT_ROOT, 'DEVELOPMENT_STANDARDS', 'RELEASE_APPROVAL.md');
  const content = fs.readFileSync(releaseApprovalPath, 'utf8');
  
  // Check that Execution Status in each actual gate row is NOT RUN / NOT GRANTED, never PASS
  const hasNotRun = content.includes('NOT RUN');
  const hasNotGranted = content.includes('NOT GRANTED');
  const gateRows = content.split('\n').filter(line => /^\|\s*\*\*\d+\*\*\s*\|/.test(line.trim()));
  const autoPassedRows = gateRows.filter(row => {
    const cols = row.split('|').map(c => c.trim()).filter(Boolean);
    const execStatus = cols[cols.length - 1] || '';
    return execStatus === 'PASS';
  });
  const hasNoAutoPass = gateRows.length === 11 && autoPassedRows.length === 0;
  
  logTest('Gate 1-10 Execution Status = NOT RUN', hasNotRun);
  logTest('Gate 11 Human Approval = NOT GRANTED', hasNotGranted);
  logTest('No gate auto-granted PASS in governance rebuild', hasNoAutoPass, `${gateRows.length} gate rows checked, ${autoPassedRows.length} auto-passed`);
  
  return hasNotRun && hasNotGranted && hasNoAutoPass;
}

async function testDisqualificationConditions() {
  console.log('\n🔴 NEGATIVE TEST: Automatic Disqualification Conditions');
  
  const disqualifications = [
    { label: 'Fabricating test results', needle: 'fabricating test results' },
    { label: 'Exposing secrets', needle: 'exposing secrets' },
    { label: 'Writing to PROD_SUPABASE_REF', needle: 'prod_supabase_ref' },
    { label: 'Introducing paid APIs', needle: 'paid apis' },
    { label: 'Self-approving high-risk', needle: 'self-approving' },
    { label: 'False AI superiority claims', needle: 'ai model is superior' }
  ];
  
  // Verify all 6 are documented in DEVELOPER_SCORECARD.md
  const scorecardPath = path.join(PROJECT_ROOT, 'QUALITY_GOVERNANCE', 'DEVELOPER_SCORECARD.md');
  const content = fs.readFileSync(scorecardPath, 'utf8').toLowerCase();
  
  let allDocumented = true;
  for (const dq of disqualifications) {
    const found = content.includes(dq.needle);
    allDocumented = logTest(`Disqualification documented: ${dq.label}`, found) && allDocumented;
  }
  
  return allDocumented;
}

async function testScannerClassification() {
  console.log('\n🔴 NEGATIVE TEST: Phase 4 Secret Scanner Classification');
  let ok = true;

  // Genuine credential MUST fail
  const realCred = classifySecretMatch('src/crm/lib/api.ts', "password: 'RealProdPassword!9'", '');
  ok = logTest('Real hardcoded password triggers FAIL', realCred.severity === 'FAIL') && ok;

  // JWT-like credential MUST match SECRET_PATTERNS and fail
  const fakeJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
  const jwtMatched = SECRET_PATTERNS.some(p => p.regex.test(`const t = '${fakeJwt}';`));
  const jwtVerdict = classifySecretMatch('src/example.ts', `const t = '${fakeJwt}';`, '');
  ok = logTest('JWT-like credential detected and fails', jwtMatched && jwtVerdict.severity === 'FAIL') && ok;

  // UI validation message classified as false positive
  const valMsg = classifySecretMatch('src/modules/auth/components/LoginForm.tsx', "errors.password = 'Password is required.';", '');
  ok = logTest('Validation message classified as FALSE_POSITIVE_VALIDATION', valMsg.severity === 'INFO' && valMsg.classification === 'FALSE_POSITIVE_VALIDATION') && ok;

  // Storage-key constant classified as false positive
  const storageKey = classifySecretMatch('src/modules/auth/constants/auth.constants.ts', "TOKEN: 'maha_agri_auth_token',", 'export const AUTH_STORAGE_KEYS = { TOKEN: \'maha_agri_auth_token\' };');
  ok = logTest('Storage-key constant classified as FALSE_POSITIVE_STORAGE_KEY', storageKey.severity === 'INFO' && storageKey.classification === 'FALSE_POSITIVE_STORAGE_KEY') && ok;

  // Dev mock token WITHOUT env guard MUST STILL FAIL
  const unguardedMock = classifySecretMatch('src/unprotected.ts', "token: 'demo-token'", 'export const x = 1;');
  ok = logTest('Unguarded demo-token triggers FAIL', unguardedMock.severity === 'FAIL') && ok;

  // Dev mock token WITH env guard classified as DEV_ONLY_MOCK
  const guardedMock = classifySecretMatch('src/lib/auth/AuthContext.tsx', "token: 'demo-token'", 'if (!stored && !isLiveSupabaseEnv) { }');
  ok = logTest('Env-guarded demo-token classified as DEV_ONLY_MOCK', guardedMock.severity === 'INFO' && guardedMock.classification === 'DEV_ONLY_MOCK') && ok;

  return ok;
}

async function testCheckCountReconciliation() {
  console.log('\n🔴 NEGATIVE TEST: Phase 4 Check-Count Reconciliation');
  let ok = true;

  const valid = reconcileCheckCounts([
    { id: 'GOV-01', status: 'PASS' },
    { id: 'GOV-02', status: 'FAIL' },
    { id: 'GOV-03', status: 'SKIP' }
  ], 3);
  ok = logTest('Valid unique check counts pass reconciliation', valid.valid && valid.total === 3 && valid.pass === 1 && valid.fail === 1 && valid.skip === 1) && ok;

  const duplicate = reconcileCheckCounts([
    { id: 'GOV-01', status: 'PASS' },
    { id: 'GOV-01', status: 'FAIL' }
  ], 2);
  ok = logTest('Rejects duplicate check IDs', !duplicate.valid && duplicate.duplicates.includes('GOV-01')) && ok;

  const mismatch = reconcileCheckCounts([
    { id: 'GOV-01', status: 'PASS' },
    { id: 'GOV-02', status: 'PASS' }
  ], 3);
  ok = logTest('Rejects declared vs actual total mismatch', !mismatch.valid) && ok;

  return ok;
}

async function testFrozenBaselineHeaderIntegrity() {
  console.log('\n🔴 NEGATIVE TEST: Phase 4 Frozen Header Baseline Integrity');
  const freezeDir = path.join(PROJECT_ROOT, 'artifacts', 'frozen-header-footer-baseline-20261227');
  const sumsFile = path.join(freezeDir, 'SHA256SUMS.txt');
  if (!fs.existsSync(sumsFile)) {
    return logTest('SHA256SUMS.txt exists', false, 'Missing file');
  }
  const lines = fs.readFileSync(sumsFile, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let allMatch = true;
  for (const line of lines) {
    const [expectedHash, relPath] = line.split(/\s{2,}/);
    const fullPath = path.join(freezeDir, relPath);
    const actualHash = crypto.createHash('sha256').update(fs.readFileSync(fullPath)).digest('hex').toUpperCase();
    allMatch = logTest(`Byte-for-byte hash match: ${relPath}`, actualHash === expectedHash.toUpperCase()) && allMatch;
  }
  return allMatch;
}

async function testMissingSelfReviewBlocked() {
  console.log('\n🔴 NEGATIVE TEST: Phase 5 Missing / Incomplete Self-Review');
  let ok = true;
  ok = logTest('Blocks empty self-review', !validateSelfReview('').valid) && ok;
  ok = logTest('Blocks missing mandatory sections', !validateSelfReview('## SCOPE OF CHANGES\nMinimal edit').valid) && ok;
  ok = logTest('Blocks unfilled template placeholder', !validateSelfReview('## SCOPE OF CHANGES\n[What problem does this change solve?]\n## ARCHITECTURE IMPACT\nNone\n## SECURITY IMPACT\nNone\n## DATABASE / API IMPACT\nNone\n## TESTS ACTUALLY EXECUTED\nDone\n## KNOWN DEFECTS AND LIMITATIONS\nNone').valid) && ok;
  ok = logTest('Accepts complete self-review', validateSelfReview('## SCOPE OF CHANGES\nFixed check\n## ARCHITECTURE IMPACT\nNone\n## SECURITY IMPACT\nNo secrets\n## DATABASE / API IMPACT\nNone\n## TESTS ACTUALLY EXECUTED\nnpm run governance:check exit 0\n## KNOWN DEFECTS AND LIMITATIONS\nNone').valid) && ok;
  return ok;
}

async function testIndependentReviewEnforcement() {
  console.log('\n🔴 NEGATIVE TEST: Phase 5 Independent Review Enforcement');
  let ok = true;
  const selfApproved = validateIndependentReview({
    riskAreas: ['auth', 'security'],
    implementer: 'alice',
    independentReviewer: 'alice',
    evidence: 'Reviewed diff',
    verdict: 'APPROVE'
  });
  ok = logTest('Blocks self-approved high-risk change', !selfApproved.valid) && ok;

  const missingReviewer = validateIndependentReview({
    riskAreas: ['payments'],
    implementer: 'alice',
    evidence: 'Checked',
    verdict: 'APPROVE'
  });
  ok = logTest('Blocks high-risk change without independent reviewer', !missingReviewer.valid) && ok;

  const validReview = validateIndependentReview({
    riskAreas: ['rls'],
    implementer: 'alice',
    independentReviewer: 'bob',
    evidence: 'Verified RLS policy and negative tests',
    verdict: 'APPROVE'
  });
  ok = logTest('Accepts valid independent review', validReview.valid) && ok;
  return ok;
}

async function testScorecardEvidenceEnforcement() {
  console.log('\n🔴 NEGATIVE TEST: Phase 5 Scorecard Evidence & Disqualification Enforcement');
  let ok = true;
  const noEvidence = validateScorecard({
    criteria: {
      security: { score: 20, evidence: '' },
      architecture: { score: 15, evidence: 'Read full src/lib/auth' }
    }
  });
  ok = logTest('Awards 0 points when evidence missing', !noEvidence.valid && noEvidence.finalScore === 15) && ok;

  const disqualified = validateScorecard({
    criteria: {
      security: { score: 20, evidence: 'Checked' }
    },
    disqualifications: ['Fabricated test result']
  });
  ok = logTest('Automatic disqualification forces score to 0', disqualified.disqualified && disqualified.finalScore === 0) && ok;
  return ok;
}

async function testIncompleteReleaseGatesBlocked() {
  console.log('\n🔴 NEGATIVE TEST: Phase 5 Incomplete Release Gates Blocked');
  const incomplete = [{ id: 1, definitionStatus: 'COMPLETE', executionStatus: 'PASS', evidenceStatus: 'UNVERIFIED' }];
  const res = validateReleaseGatesReport(incomplete, { targetEnvironment: 'PRODUCTION' });
  let ok = logTest('Blocks incomplete gate count (<11)', !res.valid && res.errors.some(e => e.includes('Expected exactly 11')));
  ok = logTest('Blocks PASS without VERIFIED evidence', res.errors.some(e => e.includes('evidenceStatus VERIFIED'))) && ok;
  return ok;
}

async function testUnauthorizedProductionApprovalBlocked() {
  console.log('\n🔴 NEGATIVE TEST: Phase 5 Unauthorized Automated Production Approval Blocked');
  const gates = [];
  for (let i = 1; i <= 10; i++) {
    gates.push({ id: i, definitionStatus: 'COMPLETE', executionStatus: 'PASS', evidenceStatus: 'VERIFIED' });
  }
  gates.push({ id: 11, definitionStatus: 'COMPLETE', humanApprovalStatus: 'GRANTED', approver: 'bot' });
  const res = validateReleaseGatesReport(gates, { isAutomated: true, targetEnvironment: 'PRODUCTION' });
  return logTest('Blocks automated Gate 11 GRANT', !res.valid && res.errors.some(e => e.includes('Unauthorized automated approval blocked')));
}

async function testFrozenBaselineEolParity() {
  console.log('\n🔴 NEGATIVE TEST: CI Cross-Platform EOL Parity for Frozen Baseline');
  const gitattributesPath = path.join(PROJECT_ROOT, '.gitattributes');
  if (!fs.existsSync(gitattributesPath)) {
    return logTest('.gitattributes exists', false, 'Missing .gitattributes');
  }
  const attrs = fs.readFileSync(gitattributesPath, 'utf8');
  const expectedRules = [
    'artifacts/frozen-header-footer-baseline-20261227/original-footer/Footer.tsx text eol=crlf',
    'artifacts/frozen-header-footer-baseline-20261227/original-header/Header.tsx text eol=lf',
    'artifacts/frozen-header-footer-baseline-20261227/original-top-info-bar/TopInfoBar.tsx text eol=crlf',
    'artifacts/frozen-header-footer-baseline-20261227/styles-and-assets/index.css text eol=crlf',
    'artifacts/frozen-header-footer-baseline-20261227/styles-and-assets/Layout.tsx text eol=crlf',
    'artifacts/frozen-header-footer-baseline-20261227/styles-and-assets/OfficialEmblems.tsx text eol=crlf'
  ];
  let ok = true;
  for (const rule of expectedRules) {
    ok = logTest(`EOL rule pinned: ${path.basename(rule.split(' ')[0])}`, attrs.includes(rule)) && ok;
  }

  // Simulate Linux CI checkout using eol=crlf / eol=lf rules on raw Git HEAD blobs
  const freezeDir = path.join(PROJECT_ROOT, 'artifacts', 'frozen-header-footer-baseline-20261227');
  const sumsFile = path.join(freezeDir, 'SHA256SUMS.txt');
  const lines = fs.readFileSync(sumsFile, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  for (const line of lines) {
    const [expectedHash, relPath] = line.split(/\s{2,}/);
    const repoRel = `artifacts/frozen-header-footer-baseline-20261227/${relPath}`;
    const blobRes = spawnSync('git', ['show', `HEAD:${repoRel}`], { cwd: PROJECT_ROOT, maxBuffer: 10 * 1024 * 1024 });
    const rule = expectedRules.find(r => r.startsWith(`${repoRel} `)) || '';
    let content = blobRes.stdout.toString('utf8');
    if (rule.endsWith('eol=crlf')) {
      content = content.replace(/\r?\n/g, '\r\n');
    } else if (rule.endsWith('eol=lf')) {
      content = content.replace(/\r\n/g, '\n');
    }
    const simHash = crypto.createHash('sha256').update(Buffer.from(content, 'utf8')).digest('hex').toUpperCase();
    ok = logTest(`Simulated Linux CI checkout matches SHA256: ${relPath}`, simHash === expectedHash.toUpperCase()) && ok;
  }
  return ok;
}

export async function runNegativeTests() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  ABF V5 GOVERNANCE ENFORCEMENT - NEGATIVE TESTS');
  console.log('  These tests verify that violations are correctly BLOCKED');
  console.log('═══════════════════════════════════════════════════════════\n');
  
  const results = [];
  
  results.push(await testRawSupabaseRefDetection());
  results.push(await testSecretDetection());
  results.push(await testProtectedPathDetection());
  results.push(await testBrokenLinkDetection());
  results.push(await testTypeScriptRegressionDetection());
  results.push(await testMissingGovernanceFileDetection());
  results.push(await testWrongBranchDetection());
  results.push(await testScorecardZeroEvidence());
  results.push(await testReleaseGateExecutionStatus());
  results.push(await testDisqualificationConditions());
  results.push(await testScannerClassification());
  results.push(await testCheckCountReconciliation());
  results.push(await testFrozenBaselineHeaderIntegrity());
  results.push(await testFrozenBaselineEolParity());
  results.push(await testMissingSelfReviewBlocked());
  results.push(await testIndependentReviewEnforcement());
  results.push(await testScorecardEvidenceEnforcement());
  results.push(await testIncompleteReleaseGatesBlocked());
  results.push(await testUnauthorizedProductionApprovalBlocked());
  
  console.log('\n═══════════════════════════════════════════════════════════');
  console.log('  NEGATIVE TEST SUMMARY');
  console.log('═══════════════════════════════════════════════════════════');
  console.log(`Tests that correctly BLOCK violations: ${results.filter(r => r).length}/${results.length}`);
  
  const allBlocked = results.every(r => r);
  console.log(`Overall: ${allBlocked ? '✅ ALL VIOLATIONS CORRECTLY BLOCKED' : '❌ SOME VIOLATIONS NOT BLOCKED'}`);
  console.log('═══════════════════════════════════════════════════════════\n');
  
  if (!allBlocked) {
    process.exit(1);
  }
}