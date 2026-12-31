/**
 * ABF V5 Release Gates Validation
 * 
 * Enforces the distinction between:
 * - Gate Definition Status (documented and complete)
 * - Gate Execution Status (executed with evidence for a release candidate)
 * - Human Approval Status (NOT GRANTED unless explicitly approved)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const TEMPLATE_PATH = path.join(__dirname, 'release-gates-template.md');

export async function releaseGatesValidate() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  ABF V5 RELEASE GATES VALIDATION');
  console.log('═══════════════════════════════════════════════════════════\n');
  
  // Validate the RELEASE_APPROVAL.md file
  const releaseApprovalPath = path.join(PROJECT_ROOT, 'DEVELOPMENT_STANDARDS', 'RELEASE_APPROVAL.md');
  const content = fs.readFileSync(releaseApprovalPath, 'utf8');
  
  let allPass = true;
  
  console.log('Validating RELEASE_APPROVAL.md...\n');
  
  // Check 11 gates
  for (let i = 1; i <= 11; i++) {
    const gatePattern = new RegExp(`\\|\\s*\\*\\*${i}\\*\\*\\s*\\|`);
    const passed = gatePattern.test(content);
    allPass = logCheck(`Gate ${i} defined`, passed) && allPass;
  }
  
  // Check columns
  allPass = logCheck('Definition Status column', content.includes('Definition Status')) && allPass;
  allPass = logCheck('Execution Status column', content.includes('Execution Status')) && allPass;
  
  // Check specific statuses across actual gate rows
  const gateRows = content.split('\n').filter(line => /^\|\s*\*\*\d+\*\*\s*\|/.test(line.trim()));
  const defCompleteCount = gateRows.filter(row => {
    const cols = row.split('|').map(c => c.trim()).filter(Boolean);
    return cols[cols.length - 2] === 'COMPLETE';
  }).length;
  allPass = logCheck('All 11 Definition Status = COMPLETE',
    gateRows.length === 11 && defCompleteCount === 11,
    `${defCompleteCount}/${gateRows.length} gate rows`) && allPass;
  
  allPass = logCheck('Human Release Approval = NOT GRANTED', content.includes('NOT GRANTED')) && allPass;
  allPass = logCheck('Governance Rebuild Clarification', content.includes('Governance Rebuild Clarification')) && allPass;
  
  const template = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  console.log('\n' + template);
  
  const outputPath = path.join(PROJECT_ROOT, 'RELEASE_GATES_VALIDATION.md');
  fs.writeFileSync(outputPath, template, 'utf8');
  console.log(`\n📄 Validation template written to: ${outputPath}`);
  
  console.log(`\nValidation Result: ${allPass ? '✅ PASS' : '❌ FAIL'}\n`);
  
  if (!allPass) {
    process.exit(1);
  }
}

function logCheck(name, passed, details = '') {
  const status = passed ? '✅' : '❌';
  console.log(`${status} ${name}${details ? `: ${details}` : ''}`);
  return passed;
}