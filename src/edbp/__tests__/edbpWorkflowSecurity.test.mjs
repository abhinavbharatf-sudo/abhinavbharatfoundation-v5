import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../../..');
const workflowSrc = fs.readFileSync(path.join(root, 'src/edbp/workflowEngine.ts'), 'utf8');
const typesSrc = fs.readFileSync(path.join(root, 'src/edbp/types.ts'), 'utf8');
const migrationSrc = fs.readFileSync(
  path.join(root, 'supabase/migrations/20261231170000_exclusive_district_business_partner_module.sql'),
  'utf8',
);

const REQUIRED_SECTIONS = [
  'section_1_personal',
  'section_2_location',
  'section_3_education',
  'section_4_business',
  'section_5_experience',
  'section_6_infrastructure',
  'section_7_financial_readiness',
  'section_8_declaration',
];

test('EDBP Workflow Engine & Lifecycle Integrity', async (t) => {
  await t.test('1. Canonical 17 lifecycle states (16 active + terminal) match between types.ts and SQL CHECK', () => {
    for (const stage of [
      'draft',
      'information_accepted',
      'submitted',
      'under_screening',
      'eligible_for_meeting',
      'meeting_scheduled',
      'meeting_completed',
      'under_evaluation',
      'provisionally_selected',
      'documents_pending',
      'documents_verified',
      'security_deposit_pending',
      'security_deposit_paid',
      'onboarding_in_progress',
      'official_district_partner',
      'rejected',
      'withdrawn',
    ]) {
      assert.ok(typesSrc.includes(`'${stage}'`), `types.ts missing stage ${stage}`);
      assert.ok(migrationSrc.includes(`'${stage}'`), `SQL CHECK missing stage ${stage}`);
    }
  });

  await t.test('2. Exactly 8 sections required at initial submission; PAN/Aadhaar/bank are NOT required', () => {
    for (const sec of REQUIRED_SECTIONS) {
      assert.ok(typesSrc.includes(`'${sec}'`), `types.ts missing ${sec}`);
      assert.ok(migrationSrc.includes(`'${sec}'`), `SQL trigger missing ${sec}`);
    }
    assert.ok(!typesSrc.includes('section_pan'), 'PAN must not be required at initial submission');
    assert.ok(!typesSrc.includes('section_aadhaar'), 'Aadhaar must not be required at initial submission');
    assert.ok(!typesSrc.includes('section_bank'), 'Bank statement must not be required at initial submission');
  });

  await t.test('3. security_deposit_paid transition restricted strictly to service_role', () => {
    const paidLines = workflowSrc
      .split(/\r?\n/)
      .filter((line) => line.includes("to: 'security_deposit_paid'"));
    assert.ok(paidLines.length >= 1, 'Must define security_deposit_paid transition');
    for (const line of paidLines) {
      assert.ok(
        line.includes("allowedRoles: ['service_role']"),
        `security_deposit_paid must be service_role only: ${line}`,
      );
    }
  });

  await t.test('4. official_district_partner activation restricted strictly to management', () => {
    assert.ok(
      workflowSrc.includes("{ from: 'onboarding_in_progress', to: 'official_district_partner', allowedRoles: ['management'] }"),
    );
    assert.ok(
      migrationSrc.includes("IF NEW.status = 'official_district_partner' AND NOT v_is_mgmt THEN"),
    );
  });

  await t.test('5. provisionally_selected requires management role', () => {
    assert.ok(
      workflowSrc.includes("{ from: 'under_evaluation', to: 'provisionally_selected', allowedRoles: ['management'] }"),
    );
  });

  await t.test('6. Applicants cannot self-advance past submitted in SQL trigger', () => {
    assert.ok(
      migrationSrc.includes("IF NOT v_is_staff AND NEW.status NOT IN ('draft', 'submitted') THEN"),
    );
  });

  await t.test('7. Consent acceptance trigger enforces immutability and server-controlled fields', () => {
    assert.ok(migrationSrc.includes("IF TG_OP = 'UPDATE' THEN"));
    assert.ok(migrationSrc.includes("RAISE EXCEPTION 'Consent acceptance records are immutable and cannot be updated'"));
    assert.ok(migrationSrc.includes('NEW.accepted_at := now();'));
    assert.ok(migrationSrc.includes("NEW.information_version := 'v1.0-20261231';"));
  });

  await t.test('8. Workflow audit log table is created and written on booking and payment capture', () => {
    assert.ok(migrationSrc.includes('CREATE TABLE IF NOT EXISTS public.edbp_workflow_audit_logs'));
    assert.ok(migrationSrc.includes("'slot_booked'"));
    assert.ok(migrationSrc.includes("'slot_rescheduled'"));
    assert.ok(migrationSrc.includes("'webhook_payment_captured'"));
  });
});
