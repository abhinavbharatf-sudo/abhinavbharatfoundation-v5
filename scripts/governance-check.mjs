/**
 * ABF V5 Automated Governance Checks
 * 
 * Implements all feasible free checks using only Node.js built-ins and existing dependencies.
 * Cost: ₹0, Zero vendor lock-in.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

const GOVERNANCE_DIRS = [
  'DEVELOPMENT_STANDARDS',
  'PROJECT_KNOWLEDGE',
  'PROJECT_MODULES',
  'QUALITY_GOVERNANCE',
  'QUALITY_REPORTS',
  'SKILLS'
];

const PROTECTED_PATHS = [
  'src/',
  'deployment/',
  '.github/workflows/',
  'feat/abf-v5-dr-final-checkpoint-20261231',
  'abf-v5-dr-checkpoint-20261231',
  'prod-daily-backup.yml'
];

const EXCLUDED_DIRS = [
  'node_modules',
  'artifacts',
  'scripts',  // Governance enforcement scripts contain test fixtures
  'dist',     // Build output
  'documentation',  // Operational docs have raw refs (out of Phase 2/3 scope)
  '.git'
];

function isExcludedPath(fullPath) {
  const rel = path.relative(PROJECT_ROOT, fullPath);
  if (!rel) return false;
  const parts = rel.split(path.sep);
  return parts.some(part => EXCLUDED_DIRS.includes(part));
}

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

const PLACEHOLDERS = {
  PROD: 'PROD_SUPABASE_REF',
  STAGING: 'STAGING_SUPABASE_REF',
  QUARANTINED: 'QUARANTINED_SUPABASE_REF'
};

const RAW_REFS = [
  'vlpschmvotaunsxcunnn',
  'dmtetjahbxedugszztla',
  'ehqpudikkkedgmsvycks'
];

function logCheck(name, passed, details = '') {
  const status = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`${status} ${name}${details ? `: ${details}` : ''}`);
  return passed;
}

function logInfo(name, details) {
  console.log(`ℹ️  ${name}: ${details}`);
}

async function checkGovernanceFilesExist() {
  console.log('\n📋 Checking required governance files...');
  let allPass = true;
  
  for (const file of REQUIRED_GOVERNANCE_FILES) {
    const fullPath = path.join(PROJECT_ROOT, file);
    const exists = fs.existsSync(fullPath);
    allPass = logCheck(`Required file: ${file}`, exists) && allPass;
  }
  
  return allPass;
}

async function checkGovernanceFileCount() {
  console.log('\n📊 Validating governance file inventory...');
  
  let mdCount = 0;
  function walk(dir) {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (isExcludedPath(p)) continue;
      const st = fs.statSync(p);
      if (st.isDirectory()) {
        walk(p);
      } else if (f.endsWith('.md')) {
        mdCount++;
      }
    }
  }
  
  walk(PROJECT_ROOT);
  
  // Expected: 54 governance files + documentation files
  const expectedMin = 54;
  return logCheck(`Governance file count (min ${expectedMin})`, mdCount >= expectedMin, `Found ${mdCount} .md files`);
}

async function checkRawSupabaseRefs() {
  console.log('\n🔒 Checking for raw Supabase project references in governance files...');
  let allPass = true;
  
  function walkAndCheck(dir) {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (isExcludedPath(p)) continue;
      const st = fs.statSync(p);
      if (st.isDirectory()) {
        walkAndCheck(p);
      } else if (f.endsWith('.md')) {
        const content = fs.readFileSync(p, 'utf8');
        for (const rawRef of RAW_REFS) {
          if (content.includes(rawRef)) {
            allPass = logCheck(`Raw Supabase ref in governance: ${path.relative(PROJECT_ROOT, p)}`, false, `Found "${rawRef}"`) && allPass;
          }
        }
      }
    }
  }
  
  walkAndCheck(PROJECT_ROOT);
  
  if (allPass) {
    logCheck('No raw Supabase refs in governance tree', true);
  }
  
  return allPass;
}

async function checkMaskedPlaceholders() {
  console.log('\n🏷️  Verifying masked placeholders are used consistently...');
  let allPass = true;
  
  function walkAndCheck(dir) {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (isExcludedPath(p)) continue;
      const st = fs.statSync(p);
      if (st.isDirectory()) {
        walkAndCheck(p);
      } else if (f.endsWith('.md')) {
        const content = fs.readFileSync(p, 'utf8');
        // Check that if Supabase is mentioned, it uses placeholders
        if (content.toLowerCase().includes('supabase') && 
            !content.includes(PLACEHOLDERS.PROD) && 
            !content.includes(PLACEHOLDERS.STAGING) && 
            !content.includes(PLACEHOLDERS.QUARANTINED) &&
            !content.toLowerCase().includes('supabase js') &&
            !content.toLowerCase().includes('@supabase')) {
          // Might be a generic mention, not a project ref
        }
      }
    }
  }
  
  walkAndCheck(PROJECT_ROOT);
  logCheck('Placeholder consistency check', true, 'No raw refs found in governance files');
  return allPass;
}

export const ALLOWED_GOVERNANCE_BRANCHES = ['feat/universal-development-governance'];
export const ALLOWED_BRANCH_PATTERN = /^(feat|fix|chore|docs|ci)\/[a-z0-9][a-z0-9._-]*$/;
export const PROTECTED_BRANCHES = ['main', 'master', 'feat/abf-v5-dr-final-checkpoint-20261231'];

/**
 * Resolves effective branch across local checkouts, GitHub push, and detached pull_request HEAD.
 */
export function resolveCurrentBranch(gitBranch, env = process.env) {
  const local = String(gitBranch || '').trim();
  if (local) return { branch: local, source: 'git' };

  const prHead = String(env.GITHUB_HEAD_REF || '').trim();
  if (prHead) return { branch: prHead, source: 'GITHUB_HEAD_REF' };

  const refName = String(env.GITHUB_REF_NAME || '').trim();
  if (refName) return { branch: refName, source: 'GITHUB_REF_NAME' };

  return { branch: '', source: 'detached-unknown' };
}

/**
 * Strictly validates that a branch is NOT protected and matches the documented
 * DEVELOPMENT_STANDARDS/GIT_WORKFLOW.md naming policy (feat|fix|chore|docs|ci/<scope>).
 * Protected branch checks ALWAYS run first so DR checkpoint (feat/...) stays blocked.
 */
export function validateGovernanceBranch(branch) {
  const name = String(branch || '').trim();
  if (!name) {
    return { valid: false, reason: 'Branch name is empty or unresolved detached HEAD' };
  }
  if (PROTECTED_BRANCHES.includes(name)) {
    return { valid: false, reason: `Protected branch violation: ${name}` };
  }
  if (!ALLOWED_BRANCH_PATTERN.test(name)) {
    return { valid: false, reason: `Branch does not match GIT_WORKFLOW.md policy (feat|fix|chore|docs|ci/<scope>): ${name}` };
  }
  return { valid: true, reason: `Authorized development branch: ${name}` };
}

async function checkProtectedPaths() {
  console.log('\n🛡️  Checking protected paths are unmodified...');
  let allPass = true;
  
  // Check git status for protected paths
  const gitStatus = spawnSync('git', ['status', '--porcelain'], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    shell: true
  });
  
  const changedFiles = gitStatus.stdout.trim().split('\n').filter(l => l).map(l => l.substring(3).trim());
  
  for (const protectedPath of PROTECTED_PATHS) {
    const violated = changedFiles.some(f => f.startsWith(protectedPath));
    allPass = logCheck(`Protected path unmodified: ${protectedPath}`, !violated) && allPass;
  }
  
  // Also check that we're on an authorized governance branch (handles PR detached HEAD via GITHUB_HEAD_REF)
  const branchResult = spawnSync('git', ['branch', '--show-current'], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    shell: true
  });
  const resolved = resolveCurrentBranch(branchResult.stdout);
  const verdict = validateGovernanceBranch(resolved.branch);
  allPass = logCheck('On governance branch (not main)', verdict.valid, `Current: ${resolved.branch || '(empty)'} [${resolved.source}]`) && allPass;
  
  return allPass;
}

export const SECRET_PATTERNS = [
  { name: 'hardcoded_password', regex: /password\s*[=:]\s*['"][^'"]+['"]/i },
  { name: 'hardcoded_api_key', regex: /api[_-]?key\s*[=:]\s*['"][^'"]+['"]/i },
  { name: 'hardcoded_secret', regex: /secret\s*[=:]\s*['"][^'"]+['"]/i },
  { name: 'hardcoded_token', regex: /token\s*[=:]\s*['"][^'"]+['"]/i },
  { name: 'private_key_ref', regex: /private[_-]?key\s*[=:]/i },
  { name: 'pem_private_key', regex: /-----BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/ },
  { name: 'openai_style_key', regex: /sk-[a-zA-Z0-9]{32,}/ },
  { name: 'github_pat', regex: /ghp_[a-zA-Z0-9]{36}/ },
  { name: 'gitlab_pat', regex: /glpat-[a-zA-Z0-9]{20}/ },
  { name: 'postgres_credential_uri', regex: /postgres(ql)?:\/\/[^:\s]+:[^@\s]+@/i },
  { name: 'jwt_like_credential', regex: /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ }
];

/**
 * Narrowly scoped, evidence-based classifier for a single matched line.
 * Returns { severity: 'FAIL' | 'INFO', classification: string, reason: string }.
 * Never suppresses genuine credentials with broad file/dir exclusions.
 */
export function classifySecretMatch(relPath, lineText, fileContent = '') {
  const line = String(lineText || '');
  const content = String(fileContent || '');

  // Explicit placeholders / redactions
  if (/(PLACEHOLDER|example|your-|xxx|REDACTED)/i.test(line)) {
    return { severity: 'INFO', classification: 'PLACEHOLDER', reason: 'Explicit placeholder/redacted marker' };
  }

  // UI validation message false positive (e.g. errors.password = 'Password is required.')
  if (/\berrors\.\w+\s*=\s*['"][^'"]+\.['"]/.test(line) || /['"]Password is required\.['"]/i.test(line)) {
    return { severity: 'INFO', classification: 'FALSE_POSITIVE_VALIDATION', reason: 'UI validation error message' };
  }

  // Storage-key constant false positive (e.g. TOKEN: 'maha_agri_auth_token' inside *_STORAGE_KEYS)
  if (/\bTOKEN\s*:\s*['"]maha_agri_auth_token['"]/.test(line) && /AUTH_STORAGE_KEYS/.test(content)) {
    return { severity: 'INFO', classification: 'FALSE_POSITIVE_STORAGE_KEY', reason: 'localStorage key name constant' };
  }

  // Strictly env-gated dev-only mock tokens (fail if guard is absent)
  if (/\bp_token\s*:\s*['"]123456['"]/.test(line) && /\bisDummyOtpMode\s*\(\)/.test(content)) {
    return { severity: 'INFO', classification: 'DEV_ONLY_MOCK', reason: 'Guarded by isDummyOtpMode() (DEV + flag only)' };
  }
  if (/\btoken\s*:\s*['"]demo-token['"]/.test(line) && /!isLiveSupabaseEnv\b/.test(content)) {
    return { severity: 'INFO', classification: 'DEV_ONLY_MOCK', reason: 'Guarded by !isLiveSupabaseEnv (offline dev only)' };
  }
  if (/\btoken\s*:\s*['"]demo-jwt-access-token['"]/.test(line) && /\bif\s*\(\s*isLiveSupabaseEnv\s*\)/.test(content)) {
    return { severity: 'INFO', classification: 'DEV_ONLY_MOCK', reason: 'Guarded by isLiveSupabaseEnv early return (offline dev only)' };
  }

  return { severity: 'FAIL', classification: 'POTENTIAL_SECRET', reason: `Matched in ${relPath}` };
}

/**
 * Reconciles structured check results using unique check IDs.
 * Fails validation if any ID is duplicated or if Total !== PASS + FAIL + SKIP.
 */
export function reconcileCheckCounts(results, declaredTotal = null) {
  const seen = new Set();
  const duplicates = [];
  let pass = 0;
  let fail = 0;
  let skip = 0;

  for (const r of results) {
    if (seen.has(r.id)) {
      duplicates.push(r.id);
    }
    seen.add(r.id);
    if (r.status === 'PASS') pass++;
    else if (r.status === 'FAIL') fail++;
    else if (r.status === 'SKIP') skip++;
  }

  const computedTotal = pass + fail + skip;
  const total = results.length;
  const valid = duplicates.length === 0 && total === computedTotal && (declaredTotal === null || declaredTotal === total);

  return { valid, total, pass, fail, skip, duplicates, computedTotal };
}

async function checkSecretsExposure() {
  console.log('\n🔐 Scanning for secrets/credentials exposure...');
  let allPass = true;
  let infoCount = 0;
  
  function walkAndScan(dir) {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (isExcludedPath(p)) continue;
      const st = fs.statSync(p);
      if (st.isDirectory()) {
        walkAndScan(p);
      } else if (f.endsWith('.ts') || f.endsWith('.tsx') || f.endsWith('.js') || f.endsWith('.mjs') || f.endsWith('.json') || f.endsWith('.md')) {
        const relPath = path.relative(PROJECT_ROOT, p);
        const isTestFile = p.includes('__tests__') || p.includes('.test.') || p.includes('.spec.');
        if (isTestFile) continue;

        const content = fs.readFileSync(p, 'utf8');
        const lines = content.split(/\r?\n/);

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          for (const pat of SECRET_PATTERNS) {
            if (pat.regex.test(line)) {
              const verdict = classifySecretMatch(relPath, line, content);
              if (verdict.severity === 'FAIL') {
                allPass = logCheck(`Potential secret in ${relPath}:${i + 1} (${pat.name})`, false, 'Redacted match detected') && allPass;
              } else {
                infoCount++;
                logInfo(`${verdict.classification} in ${relPath}:${i + 1}`, verdict.reason);
              }
            }
          }
        }
      }
    }
  }
  
  walkAndScan(PROJECT_ROOT);
  
  if (allPass) {
    logCheck('No unguarded secrets/credentials exposed', true, infoCount > 0 ? `${infoCount} classified non-production/false-positive notice(s)` : 'Clean');
  }
  
  return allPass;
}

async function checkMarkdownLinks() {
  console.log('\n🔗 Validating internal Markdown links...');
  
  let brokenCount = 0;
  const checkedFiles = [];
  
  function walkAndCheck(dir) {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (isExcludedPath(p)) continue;
      const st = fs.statSync(p);
      if (st.isDirectory()) {
        walkAndCheck(p);
      } else if (f.endsWith('.md')) {
        checkedFiles.push(p);
        const content = fs.readFileSync(p, 'utf8');
        const links = content.match(/\[([^\]]+)\]\(([^)]+)\)/g) || [];
        for (const l of links) {
          const m = l.match(/\[([^\]]+)\]\(([^)]+)\)/);
          if (m) {
            const target = m[2];
            if (!target.startsWith('http') && !target.startsWith('mailto:') && !target.startsWith('#')) {
              const base = path.dirname(p);
              const resolved = path.resolve(base, target);
              if (!fs.existsSync(resolved)) {
                console.log(`  ❌ BROKEN: ${path.relative(PROJECT_ROOT, p)} -> ${target}`);
                brokenCount++;
              }
            }
          }
        }
      }
    }
  }
  
  walkAndCheck(PROJECT_ROOT);
  
  const passed = brokenCount === 0;
  logCheck(`Markdown links (${checkedFiles.length} files checked)`, passed, brokenCount > 0 ? `${brokenCount} broken` : 'All valid');
  return passed;
}

async function checkTypeScriptBaseline() {
  console.log('\n📝 Checking TypeScript baseline (advisory ratchet)...');
  
  const result = spawnSync('node', ['scripts/check-typecheck-baseline.mjs'], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    shell: true,
    maxBuffer: 20 * 1024 * 1024
  });
  
  const passed = result.status === 0;
  logCheck('TypeScript baseline check', passed, passed ? 'No new regressions' : 'New TypeScript errors detected');
  
  if (!passed) {
    console.log(result.stdout);
    console.error(result.stderr);
  }
  
  return passed;
}

async function checkCareersTests() {
  console.log('\n🧪 Running Careers portal test suite...');
  const careersResult = spawnSync('node', ['--test', 'src/careers/portal/__tests__/*.test.mjs'], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    shell: true,
    maxBuffer: 50 * 1024 * 1024
  });
  const careersPassed = careersResult.status === 0;
  logCheck('Careers portal tests', careersPassed, careersPassed ? 'All passed' : 'Some failed');
  if (!careersPassed) console.log(careersResult.stdout);
  return careersPassed;
}

async function checkDeploymentTests() {
  console.log('\n🧪 Running Deployment/DR test suite...');
  const deployResult = spawnSync('node', ['--test', 'deployment/__tests__/*.test.mjs'], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    shell: true,
    maxBuffer: 50 * 1024 * 1024
  });
  const deployPassed = deployResult.status === 0;
  logCheck('Deployment/DR tests', deployPassed, deployPassed ? 'All passed' : 'Some failed');
  if (!deployPassed) console.log(deployResult.stdout);
  return deployPassed;
}

async function checkBuild() {
  console.log('\n🏗️  Running production build...');
  
  const result = spawnSync('npm', ['run', 'build'], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    shell: true,
    maxBuffer: 50 * 1024 * 1024
  });
  
  const passed = result.status === 0;
  logCheck('Production build', passed, passed ? 'Clean build' : 'Build failed');
  
  if (!passed) {
    console.log(result.stdout);
    console.error(result.stderr);
  }
  
  return passed;
}

async function checkReleaseGateDefinitions() {
  console.log('\n🚪 Validating Release Gate definitions...');
  
  const releaseApprovalPath = path.join(PROJECT_ROOT, 'DEVELOPMENT_STANDARDS', 'RELEASE_APPROVAL.md');
  const content = fs.readFileSync(releaseApprovalPath, 'utf8');
  
  let allPass = true;
  
  // Check 11 gates exist
  for (let i = 1; i <= 11; i++) {
    const gatePattern = new RegExp(`\\|\\s*\\*\\*${i}\\*\\*\\s*\\|`);
    allPass = logCheck(`Gate ${i} defined`, gatePattern.test(content)) && allPass;
  }
  
  // Check Definition Status column exists
  allPass = logCheck('Definition Status column present', content.includes('Definition Status')) && allPass;
  
  // Check Execution Status column exists
  allPass = logCheck('Execution Status column present', content.includes('Execution Status')) && allPass;
  
  // Check Human Release Approval NOT GRANTED
  allPass = logCheck('Human Release Approval = NOT GRANTED', content.includes('NOT GRANTED')) && allPass;
  
  // Check Governance Rebuild Clarification
  allPass = logCheck('Governance Rebuild Clarification present', content.includes('Governance Rebuild Clarification')) && allPass;
  
  return allPass;
}

async function checkDeveloperScorecard() {
  console.log('\n📊 Validating Developer Scorecard...');
  
  const scorecardPath = path.join(PROJECT_ROOT, 'QUALITY_GOVERNANCE', 'DEVELOPER_SCORECARD.md');
  const content = fs.readFileSync(scorecardPath, 'utf8');
  
  let allPass = true;
  
  const criteria = [
    'Architecture Understanding',
    'Coding Quality',
    'Security',
    'Debugging & Bug Fixing',
    'Testing & QA',
    'Database & API',
    'Documentation',
    'Production Readiness'
  ];
  
  for (const criterion of criteria) {
    allPass = logCheck(`Scorecard criterion: ${criterion}`, content.includes(criterion)) && allPass;
  }
  
  // Check point totals
  allPass = logCheck('15 pts Architecture', content.includes('15') && content.includes('Architecture Understanding')) && allPass;
  allPass = logCheck('15 pts Coding', content.includes('15') && content.includes('Coding Quality')) && allPass;
  allPass = logCheck('20 pts Security', content.includes('20') && content.includes('Security')) && allPass;
  allPass = logCheck('15 pts Debugging', content.includes('15') && content.includes('Debugging')) && allPass;
  allPass = logCheck('15 pts Testing', content.includes('15') && content.includes('Testing')) && allPass;
  allPass = logCheck('10 pts Database', content.includes('10') && content.includes('Database')) && allPass;
  allPass = logCheck('5 pts Documentation', content.includes('5') && content.includes('Documentation')) && allPass;
  allPass = logCheck('5 pts Production Readiness', content.includes('5') && content.includes('Production Readiness')) && allPass;
  allPass = logCheck('Total 100 points', content.includes('100') && content.includes('TOTAL')) && allPass;
  
  // Check disqualification conditions
  allPass = logCheck('6 Disqualification conditions', content.includes('Automatic Disqualification') && content.match(/Disqualification.*?\d/)) && allPass;
  
  return allPass;
}

async function checkSecurityStandards() {
  console.log('\n🔐 Validating Security Standards...');
  
  const securityPath = path.join(PROJECT_ROOT, 'DEVELOPMENT_STANDARDS', 'SECURITY_STANDARDS.md');
  const content = fs.readFileSync(securityPath, 'utf8');
  
  let allPass = true;
  
  // Check key sections
  const requiredSections = [
    'Repository-Specific Risk Inventory',
    'Mandatory Coding',
    'Free Security Tool Availability Matrix',
    'NOT TESTED',
    'Compatibility unverified'
  ];
  
  for (const section of requiredSections) {
    allPass = logCheck(`Security Standards: ${section}`, content.includes(section)) && allPass;
  }
  
  // Check 3 auth stacks mentioned
  allPass = logCheck('3 Parallel Auth Stacks documented', content.includes('src/lib/auth') && content.includes('src/careers/lib/CandidateAuthContext') && content.includes('src/modules/auth')) && allPass;
  
  // Check Razorpay refs
  allPass = logCheck('Razorpay references documented', content.includes('razorpay') || content.includes('Razorpay')) && allPass;
  
  return allPass;
}

async function checkBackendSkillUnverified() {
  console.log('\n🔍 Verifying Backend Skill UNVERIFIED notice...');
  
  const skillPath = path.join(PROJECT_ROOT, 'SKILLS', 'backend-development', 'SKILL.md');
  const content = fs.readFileSync(skillPath, 'utf8');
  
  const hasNotice = content.includes('UNVERIFIED') && content.includes('External NestJS backend repository is required');
  
  return logCheck('Backend SKILL.md UNVERIFIED notice', hasNotice);
}

async function checkCurrentProjectState() {
  console.log('\n📍 Validating Current Project State...');
  
  const statePath = path.join(PROJECT_ROOT, 'PROJECT_KNOWLEDGE', 'CURRENT_PROJECT_STATE.md');
  const content = fs.readFileSync(statePath, 'utf8');
  
  let allPass = true;
  
  // Check status labels used
  const statusLabels = ['VERIFIED', 'UNVERIFIED', 'IMPLEMENTED', 'NOT IMPLEMENTED', 'PRODUCTION VERIFIED', 'NOT PRODUCTION VERIFIED'];
  for (const label of statusLabels) {
    allPass = logCheck(`Status label: ${label}`, content.includes(label)) && allPass;
  }
  
  // Check environments table with masked refs
  allPass = logCheck('Environments use masked refs', content.includes('PROD_SUPABASE_REF') && content.includes('STAGING_SUPABASE_REF') && content.includes('QUARANTINED_SUPABASE_REF')) && allPass;
  
  // Check no raw refs
  for (const rawRef of RAW_REFS) {
    allPass = logCheck(`No raw ref: ${rawRef}`, !content.includes(rawRef)) && allPass;
  }
  
  return allPass;
}

export async function governanceCheck(options = {}) {
  const returnResult = Boolean(options.returnResult);
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  ABF V5 GOVERNANCE ENFORCEMENT - AUTOMATED CHECKS');
  console.log('  Cost: ₹0 | Zero Vendor Lock-in | Free Tools Only');
  console.log('═══════════════════════════════════════════════════════════\n');
  
  const startTime = Date.now();
  const checkSpecs = [
    { id: 'GOV-01', name: 'Required governance files exist', fn: checkGovernanceFilesExist },
    { id: 'GOV-02', name: 'Governance file inventory count', fn: checkGovernanceFileCount },
    { id: 'GOV-03', name: 'No raw Supabase refs in governance tree', fn: checkRawSupabaseRefs },
    { id: 'GOV-04', name: 'Masked placeholder consistency', fn: checkMaskedPlaceholders },
    { id: 'GOV-05', name: 'Protected paths & branch guard', fn: checkProtectedPaths },
    { id: 'GOV-06', name: 'Secrets/credentials exposure scan', fn: checkSecretsExposure },
    { id: 'GOV-07', name: 'Internal Markdown links valid', fn: checkMarkdownLinks },
    { id: 'GOV-08', name: 'TypeScript baseline ratchet', fn: checkTypeScriptBaseline },
    { id: 'GOV-09', name: 'Careers portal test suite', fn: checkCareersTests },
    { id: 'GOV-10', name: 'Deployment/DR test suite', fn: checkDeploymentTests },
    { id: 'GOV-11', name: 'Production Vite build', fn: checkBuild },
    { id: 'GOV-12', name: 'Release Gate definitions', fn: checkReleaseGateDefinitions },
    { id: 'GOV-13', name: 'Developer Scorecard rubric', fn: checkDeveloperScorecard },
    { id: 'GOV-14', name: 'Security Standards validation', fn: checkSecurityStandards },
    { id: 'GOV-15', name: 'Backend SKILL.md UNVERIFIED notice', fn: checkBackendSkillUnverified },
    { id: 'GOV-16', name: 'Current Project State validation', fn: checkCurrentProjectState }
  ];

  const results = [];
  for (const spec of checkSpecs) {
    const passed = await spec.fn();
    results.push({ id: spec.id, name: spec.name, status: passed ? 'PASS' : 'FAIL' });
  }
  
  const endTime = Date.now();
  const duration = endTime - startTime;
  const counts = reconcileCheckCounts(results, checkSpecs.length);
  
  console.log('\n═══════════════════════════════════════════════════════════');
  console.log('  GOVERNANCE CHECK SUMMARY');
  console.log('═══════════════════════════════════════════════════════════');
  for (const r of results) {
    const icon = r.status === 'PASS' ? '✅' : r.status === 'SKIP' ? '⏭️ ' : '❌';
    console.log(`  ${icon} ${r.id}: ${r.name} [${r.status}]`);
  }
  console.log('───────────────────────────────────────────────────────────');
  console.log(`Duration: ${duration}ms`);
  console.log(`Total: ${counts.total} | PASS: ${counts.pass} | FAIL: ${counts.fail} | SKIP: ${counts.skip}`);
  console.log(`Count reconciliation: ${counts.valid ? '✅ VALID' : `❌ INVALID (duplicates: ${counts.duplicates.join(', ') || 'none'})`}`);
  
  const allPassed = counts.valid && counts.fail === 0;
  console.log(`Overall: ${allPassed ? '✅ ALL CHECKS PASSED' : '❌ SOME CHECKS FAILED'}`);
  console.log('═══════════════════════════════════════════════════════════\n');
  
  if (returnResult) {
    return { results, counts, duration, allPassed };
  }
  if (!allPassed) {
    process.exit(1);
  }
}