/**
 * ABF V5 Independent Review Checklist
 * 
 * For high-risk changes (auth, RLS, payments, DB migrations, CI/CD, DR, main release).
 * The implementer CANNOT be the sole final approver.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const TEMPLATE_PATH = path.join(__dirname, 'independent-review-template.md');

export async function independentReview() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  ABF V5 INDEPENDENT REVIEW CHECKLIST');
  console.log('  Mandatory for High-Risk Changes');
  console.log('═══════════════════════════════════════════════════════════\n');
  
  const template = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  console.log(template);
  
  const outputPath = path.join(PROJECT_ROOT, 'INDEPENDENT_REVIEW_CHECKLIST.md');
  fs.writeFileSync(outputPath, template, 'utf8');
  console.log(`\n📄 Checklist written to: ${outputPath}`);
  console.log('Complete this checklist for all high-risk changes.\n');
  console.log('IMPLEMENTER CANNOT BE THE SOLE FINAL APPROVER.\n');
}