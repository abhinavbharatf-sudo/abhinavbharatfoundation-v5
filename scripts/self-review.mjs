/**
 * ABF V5 Mandatory Self-Review Mechanism
 * 
 * Generates a self-review template that developers/agents must complete
 * before work is considered complete.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const TEMPLATE_PATH = path.join(__dirname, 'self-review-template.md');

export async function selfReview() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  ABF V5 MANDATORY SELF-REVIEW TEMPLATE');
  console.log('═══════════════════════════════════════════════════════════\n');
  
  const template = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  console.log(template);
  
  // Also write to a file for easy access
  const outputPath = path.join(PROJECT_ROOT, 'SELF_REVIEW_TEMPLATE.md');
  fs.writeFileSync(outputPath, template, 'utf8');
  console.log(`\n📄 Template written to: ${outputPath}`);
  console.log('Complete this template before considering work done.\n');
}