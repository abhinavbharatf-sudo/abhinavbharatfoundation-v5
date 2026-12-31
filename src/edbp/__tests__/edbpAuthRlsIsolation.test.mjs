import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../../..');
const migrationSrc = fs.readFileSync(
  path.join(root, 'supabase/migrations/20261231170000_exclusive_district_business_partner_module.sql'),
  'utf8',
);
const rollbackSrc = fs.readFileSync(
  path.join(root, 'supabase/migrations/rollback_20261231170000_exclusive_district_business_partner_module.sql'),
  'utf8',
);
const apiSrc = fs.readFileSync(path.join(root, 'src/edbp/api.ts'), 'utf8');

const ALL_EDBP_TABLES = [
  'edbp_district_capacities',
  'edbp_information_acceptances',
  'edbp_applications',
  'edbp_meeting_slots',
  'edbp_meeting_bookings',
  'edbp_evaluations',
  'edbp_documents',
  'edbp_payments',
  'edbp_payment_webhook_events',
  'edbp_onboarding_tasks',
  'edbp_workflow_audit_logs',
];

test('EDBP Blocker A — RLS Policies, Tenant Isolation & Rollback Safety', async (t) => {
  await t.test('1. All 11 EDBP tables exist and have ENABLE ROW LEVEL SECURITY', () => {
    for (const tbl of ALL_EDBP_TABLES) {
      assert.ok(
        migrationSrc.includes(`CREATE TABLE IF NOT EXISTS public.${tbl}`),
        `Missing CREATE TABLE for ${tbl}`,
      );
      assert.ok(
        migrationSrc.includes(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`),
        `Missing ENABLE ROW LEVEL SECURITY for ${tbl}`,
      );
    }
  });

  await t.test('2. Zero insecure phone-based OR bypasses in any RLS policy', () => {
    assert.ok(!/OR\s+mobile\s*=/i.test(migrationSrc), 'Phone-based OR bypass is forbidden');
    assert.ok(!/auth\.jwt\(\)\s*->>\s*'phone'/i.test(migrationSrc), 'JWT phone claim RLS bypass is forbidden');
  });

  await t.test('3. edbp_applications UPDATE policy has strict USING and WITH CHECK', () => {
    assert.match(
      migrationSrc,
      /CREATE POLICY edbp_applications_applicant_update ON public\.edbp_applications[\s\S]*?USING\s*\(user_id = auth\.uid\(\) AND status IN \('draft', 'submitted'\)\)[\s\S]*?WITH CHECK\s*\(user_id = auth\.uid\(\) AND status IN \('draft', 'submitted'\)\);/,
    );
  });

  await t.test('4. DELETE on applications/evaluations/documents restricted to is_edbp_management()', () => {
    assert.ok(migrationSrc.includes('CREATE POLICY edbp_applications_delete ON public.edbp_applications'));
    assert.match(
      migrationSrc,
      /CREATE POLICY edbp_applications_delete[\s\S]*?FOR DELETE TO authenticated USING \(public\.is_edbp_management\(\)\);/,
    );
    assert.match(
      migrationSrc,
      /CREATE POLICY edbp_evaluations_mgmt_delete[\s\S]*?FOR DELETE TO authenticated USING \(public\.is_edbp_management\(\)\);/,
    );
    assert.match(
      migrationSrc,
      /CREATE POLICY edbp_documents_mgmt_delete[\s\S]*?FOR DELETE TO authenticated USING \(public\.is_edbp_management\(\)\);/,
    );
  });

  await t.test('5. Direct writes to payments, webhook events, and audit logs revoked from anon & authenticated', () => {
    assert.ok(
      migrationSrc.includes('REVOKE INSERT, UPDATE, DELETE ON public.edbp_payments FROM anon, authenticated;'),
    );
    assert.ok(
      migrationSrc.includes('REVOKE ALL ON public.edbp_payment_webhook_events FROM anon, authenticated;'),
    );
    assert.ok(
      migrationSrc.includes('REVOKE INSERT, UPDATE, DELETE ON public.edbp_workflow_audit_logs FROM anon, authenticated;'),
    );
  });

  await t.test('6. SECURITY DEFINER helpers lock search_path and return false for NULL auth.uid()', () => {
    const sqlCode = migrationSrc.replace(/--.*$/gm, '');
    assert.ok(sqlCode.includes('WHEN auth.uid() IS NULL THEN false'));
    const defs = sqlCode.match(/SECURITY DEFINER/g) || [];
    const safePaths = sqlCode.match(/SET search_path = public, pg_temp/g) || [];
    assert.equal(defs.length, 6, 'Expected exactly 6 SECURITY DEFINER routines');
    assert.equal(safePaths.length, defs.length, 'Every SECURITY DEFINER routine must set safe search_path');
  });

  await t.test('7. Client API never falls back to localStorage identity spoofing', () => {
    const codeOnly = apiSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.ok(!codeOnly.includes('localStorage'), 'api.ts must NEVER use localStorage for identity');
    assert.ok(!codeOnly.includes('edbp_verified_mobile'), 'Legacy mock mobile key must be absent');
    assert.ok(codeOnly.includes('client.auth.getUser()'), 'api.ts must require active Supabase Auth session');
  });

  await t.test('8. Rollback migration touches ONLY edbp_*/trg_edbp_*/is_edbp_* objects', () => {
    const rollbackCode = rollbackSrc.replace(/--.*$/gm, '');
    for (const tbl of ALL_EDBP_TABLES) {
      assert.ok(
        rollbackCode.includes(`DROP TABLE IF EXISTS public.${tbl} CASCADE;`),
        `Rollback missing DROP TABLE for ${tbl}`,
      );
    }
    assert.ok(!/\brms_/i.test(rollbackCode), 'Rollback must NOT touch Careers rms_* tables');
    assert.ok(!/\bcrm_/i.test(rollbackCode), 'Rollback must NOT touch Citizen CRM tables');
    assert.ok(!/\bprofiles\b/i.test(rollbackCode), 'Rollback must NOT touch profiles');
  });

  await t.test('9. Simulated RLS matrix enforces tenant isolation across SELECT/INSERT/UPDATE/DELETE', () => {
    const canSelectApp = (row, user) => Boolean(user && (row.user_id === user.id || user.isStaff));
    const canUpdateApp = (row, nextStatus, user) => {
      if (!user) return false;
      if (user.isStaff) return true;
      return row.user_id === user.id && ['draft', 'submitted'].includes(row.status) && ['draft', 'submitted'].includes(nextStatus);
    };
    const canDeleteApp = (user) => Boolean(user && user.isManagement);

    const appA = { id: 'a1', user_id: 'u-A', status: 'draft' };
    const appNull = { id: 'a2', user_id: null, status: 'draft' };
    const anon = null;
    const userA = { id: 'u-A', isStaff: false, isManagement: false };
    const userB = { id: 'u-B', isStaff: false, isManagement: false };
    const staff = { id: 's-1', isStaff: true, isManagement: false };
    const mgmt = { id: 'm-1', isStaff: true, isManagement: true };

    assert.equal(canSelectApp(appA, anon), false);
    assert.equal(canSelectApp(appA, userB), false);
    assert.equal(canSelectApp(appNull, userA), false);
    assert.equal(canSelectApp(appA, userA), true);
    assert.equal(canSelectApp(appA, staff), true);

    assert.equal(canUpdateApp(appA, 'submitted', userA), true);
    assert.equal(canUpdateApp(appA, 'official_district_partner', userA), false);
    assert.equal(canUpdateApp(appA, 'submitted', userB), false);
    assert.equal(canUpdateApp(appNull, 'submitted', userA), false);

    assert.equal(canDeleteApp(userA), false);
    assert.equal(canDeleteApp(staff), false);
    assert.equal(canDeleteApp(mgmt), true);
  });
});
