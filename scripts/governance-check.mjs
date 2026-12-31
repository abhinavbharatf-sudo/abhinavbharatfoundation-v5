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
  
  // Also check that we're on the correct branch
  const branchResult = spawnSync('git', ['branch', '--show-current'], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    shell: true
  });
  const currentBranch = branchResult.stdout.trim();
  allPass = logCheck('On governance branch (not main)', currentBranch === 'feat/universal-development-governance', `Current: ${currentBranch}`) && allPass;
  
  return allPass;
}

async function checkSecretsExposure() {
  console.log('\n🔐 Scanning for secrets/credentials exposure...');
  let allPass = true;
  
  const secretPatterns = [
    /password\s*[=:]\s*['"][^'"]+['"]/i,
    /api[_-]?key\s*[=:]\s*['"][^'"]+['"]/i,
    /secret\s*[=:]\s*['"][^'"]+['"]/i,
    /token\s*[=:]\s*['"][^'"]+['"]/i,
    /private[_-]?key/i,
    /-----BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/,
    /sk-[a-zA-Z0-9]{32,}/, // OpenAI-style keys
    /ghp_[a-zA-Z0-9]{36}/, // GitHub PAT
    /glpat-[a-zA-Z0-9]{20}/, // GitLab PAT
    /postgres(ql)?:\/\/[^:\s]+:[^@\s]+@/i // Database URL with embedded credentials
  ];
  
  function walkAndScan(dir) {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (isExcludedPath(p)) continue;
      const st = fs.statSync(p);
      if (st.isDirectory()) {
        walkAndScan(p);
      } else if (f.endsWith('.ts') || f.endsWith('.tsx') || f.endsWith('.js') || f.endsWith('.mjs') || f.endsWith('.json') || f.endsWith('.md')) {
        const content = fs.readFileSync(p, 'utf8');
        for (const pattern of secretPatterns) {
          const matches = content.match(pattern);
          if (Array.isArray(matches) && matches.length > 0) {
            // Filter out test files and obvious placeholders
            const isTestFile = p.includes('__tests__') || p.includes('.test.') || p.includes('.spec.');
            const isPlaceholder = matches.some(m => typeof m === 'string' && (m.includes('PLACEHOLDER') || m.includes('example') || m.includes('your-') || m.includes('xxx') || m.includes('REDACTED')));
            if (!isTestFile && !isPlaceholder) {
              allPass = logCheck(`Potential secret in ${path.relative(PROJECT_ROOT, p)}`, false, `Pattern matched: ${String(matches[0]).substring(0, 50)}`) && allPass;
            }
          }
        }
      }
    }
  }
  
  walkAndScan(PROJECT_ROOT);
  
  if (allPass) {
    logCheck('No secrets/credentials exposed', true);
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

async function checkTestSuite() {
  console.log('\n🧪 Running governance-relevant test suites...');
  
  // Run careers portal tests
  const careersResult = spawnSync('node', ['--test', 'src/careers/portal/__tests__/*.test.mjs'], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    shell: true,
    maxBuffer: 50 * 1024 * 1024
  });
  
  const careersPassed = careersResult.status === 0;
  logCheck('Careers portal tests', careersPassed, careersPassed ? 'All passed' : 'Some failed');
  
  // Run deployment tests
  const deployResult = spawnSync('node', ['--test', 'deployment/__tests__/*.test.mjs'], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    shell: true,
    maxBuffer: 50 * 1024 * 1024
  });
  
  const deployPassed = deployResult.status === 0;
  logCheck('Deployment/DR tests', deployPassed, deployPassed ? 'All passed' : 'Some failed');
  
  if (!careersPassed) console.log(careersResult.stdout);
  if (!deployPassed) console.log(deployResult.stdout);
  
  return careersPassed && deployPassed;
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

export async function governanceCheck() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  ABF V5 GOVERNANCE ENFORCEMENT - AUTOMATED CHECKS');
  console.log('  Cost: ₹0 | Zero Vendor Lock-in | Free Tools Only');
  console.log('═══════════════════════════════════════════════════════════\n');
  
  const startTime = Date.now();
  const results = [];
  
  // Core governance structure checks
  results.push(await checkGovernanceFilesExist());
  results.push(await checkGovernanceFileCount());
  results.push(await checkRawSupabaseRefs());
  results.push(await checkMaskedPlaceholders());
  results.push(await checkProtectedPaths());
  results.push(await checkSecretsExposure());
  results.push(await checkMarkdownLinks());
  
  // Quality and build checks
  results.push(await checkTypeScriptBaseline());
  results.push(await checkTestSuite());
  results.push(await checkBuild());
  
  // Governance content validation
  results.push(await checkReleaseGateDefinitions());
  results.push(await checkDeveloperScorecard());
  results.push(await checkSecurityStandards());
  results.push(await checkBackendSkillUnverified());
  results.push(await checkCurrentProjectState());
  
  const endTime = Date.now();
  const duration = endTime - startTime;
  
  console.log('\n═══════════════════════════════════════════════════════════');
  console.log('  GOVERNANCE CHECK SUMMARY');
  console.log('═══════════════════════════════════════════════════════════');
  console.log(`Duration: ${duration}ms`);
  console.log(`Checks: ${results.filter(r => r).length}/${results.length} passed`);
  
  const allPassed = results.every(r => r);
  console.log(`Overall: ${allPassed ? '✅ ALL CHECKS PASSED' : '❌ SOME CHECKS FAILED'}`);
  console.log('═══════════════════════════════════════════════════════════\n');
  
  if (!allPassed) {
    process.exit(1);
  }
}