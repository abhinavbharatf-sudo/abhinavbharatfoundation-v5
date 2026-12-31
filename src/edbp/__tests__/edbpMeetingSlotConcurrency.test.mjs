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
const apiSrc = fs.readFileSync(path.join(root, 'src/edbp/api.ts'), 'utf8');

class MockEdbpSlotEngine {
  constructor() {
    this.apps = new Map();
    this.slots = new Map();
    this.bookings = new Map(); // keyed by application_id (UNIQUE)
    this.locks = new Map();
  }

  async lockSlot(slotId) {
    while (this.locks.has(slotId)) {
      await this.locks.get(slotId);
    }
    let unlock;
    const p = new Promise((r) => { unlock = r; });
    this.locks.set(slotId, p);
    return () => {
      this.locks.delete(slotId);
      unlock();
    };
  }

  async edbp_book_meeting_slot(applicationId, slotId, actor) {
    const authUid = actor?.uid ?? null;
    const isStaff = Boolean(actor?.isStaff);

    if (authUid === null && !isStaff) {
      return { success: false, code: 'UNAUTHORIZED', error: 'Unauthorized: Authentication required' };
    }

    const app = this.apps.get(applicationId);
    if (!app) {
      return { success: false, code: 'APP_NOT_FOUND', error: 'Application not found' };
    }

    if (!isStaff && (app.user_id === null || app.user_id !== authUid)) {
      return { success: false, code: 'FORBIDDEN', error: 'Unauthorized: You do not own this application' };
    }

    if (!['eligible_for_meeting', 'meeting_scheduled'].includes(app.status)) {
      return { success: false, code: 'INVALID_STAGE', error: 'Application is not eligible for meeting slot booking' };
    }

    const unlock = await this.lockSlot(slotId);
    try {
      const slot = this.slots.get(slotId);
      if (!slot) {
        return { success: false, code: 'SLOT_NOT_FOUND', error: 'Selected meeting slot does not exist' };
      }

      const existing = this.bookings.get(applicationId);
      const liveCount = Array.from(this.bookings.values()).filter(
        (b) => b.slot_id === slotId && !['cancelled', 'rescheduled'].includes(b.attendance_status),
      ).length;

      if (existing && existing.slot_id === slotId) {
        return { success: true, code: 'OK', idempotent: true, booking_id: existing.id, slot_id: slotId, booked_count: liveCount };
      }

      if (slot.status !== 'open') {
        return { success: false, code: slot.status === 'booked' ? 'SLOT_FULL' : 'SLOT_CLOSED' };
      }

      if (liveCount >= slot.max_capacity) {
        slot.status = 'booked';
        slot.booked_count = liveCount;
        return { success: false, code: 'SLOT_FULL' };
      }

      // Yield briefly to verify mutex prevents race conditions
      await new Promise((r) => setTimeout(r, 5));

      const booking = {
        id: existing?.id || `bk-${applicationId}`,
        application_id: applicationId,
        slot_id: slotId,
        booked_by_user_id: authUid,
        attendance_status: 'booked',
      };
      this.bookings.set(applicationId, booking);

      const newCount = Array.from(this.bookings.values()).filter((b) => b.slot_id === slotId).length;
      slot.booked_count = newCount;
      slot.status = newCount >= slot.max_capacity ? 'booked' : 'open';

      if (existing && existing.slot_id !== slotId) {
        const oldSlot = this.slots.get(existing.slot_id);
        if (oldSlot) {
          const oldCount = Array.from(this.bookings.values()).filter((b) => b.slot_id === oldSlot.id).length;
          oldSlot.booked_count = oldCount;
          oldSlot.status = oldCount >= oldSlot.max_capacity ? 'booked' : 'open';
        }
      }

      app.status = 'meeting_scheduled';
      return { success: true, code: 'OK', idempotent: false, booking_id: booking.id, slot_id: slotId, booked_count: newCount, status: slot.status };
    } finally {
      unlock();
    }
  }
}

test('EDBP Blocker B — Atomic Concurrency-Safe Meeting Slot Booking', async (t) => {
  await t.test('1. SQL uses SELECT ... FOR UPDATE, NULL-safe auth checks, and least-privilege grants', () => {
    assert.match(migrationSrc, /FROM public\.edbp_meeting_slots[\s\S]*?WHERE id = p_slot_id[\s\S]*?FOR UPDATE;/);
    assert.ok(migrationSrc.includes('IF v_user_id IS NULL AND NOT v_is_staff THEN'));
    assert.ok(migrationSrc.includes('IF v_app.user_id IS NULL OR v_app.user_id IS DISTINCT FROM v_user_id THEN'));
    assert.ok(migrationSrc.includes('REVOKE ALL ON FUNCTION public.edbp_book_meeting_slot(uuid, uuid, text) FROM public, anon;'));
    assert.ok(migrationSrc.includes('GRANT EXECUTE ON FUNCTION public.edbp_book_meeting_slot(uuid, uuid, text) TO authenticated;'));
  });

  await t.test('2. Client api.ts delegates exclusively to RPC with zero non-atomic upsert fallback', () => {
    assert.ok(apiSrc.includes("client.rpc('edbp_book_meeting_slot'"));
    assert.ok(!/edbp_meeting_bookings['"]\)\s*\.upsert/.test(apiSrc));
  });

  await t.test('3. 5 simultaneous applicants racing for capacity=1: EXACTLY 1 succeeds, 4 get SLOT_FULL', async () => {
    const db = new MockEdbpSlotEngine();
    db.slots.set('slot-1', { id: 'slot-1', max_capacity: 1, booked_count: 0, status: 'open' });
    for (let i = 1; i <= 5; i++) {
      db.apps.set(`app-${i}`, { id: `app-${i}`, user_id: `u-${i}`, status: 'eligible_for_meeting' });
    }

    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((i) => db.edbp_book_meeting_slot(`app-${i}`, 'slot-1', { uid: `u-${i}`, isStaff: false })),
    );

    const winners = results.filter((r) => r.success);
    const losers = results.filter((r) => !r.success);
    assert.equal(winners.length, 1, 'Exactly one booking must win');
    assert.equal(losers.length, 4, 'Exactly four must fail');
    assert.ok(losers.every((r) => r.code === 'SLOT_FULL'));
    assert.equal(db.slots.get('slot-1').booked_count, 1);
    assert.equal(db.slots.get('slot-1').status, 'booked');
    assert.equal(db.bookings.size, 1);
  });

  await t.test('4. Anonymous caller rejected (UNAUTHORIZED)', async () => {
    const db = new MockEdbpSlotEngine();
    db.slots.set('slot-1', { id: 'slot-1', max_capacity: 1, booked_count: 0, status: 'open' });
    db.apps.set('app-1', { id: 'app-1', user_id: null, status: 'eligible_for_meeting' });
    const res = await db.edbp_book_meeting_slot('app-1', 'slot-1', { uid: null, isStaff: false });
    assert.equal(res.success, false);
    assert.equal(res.code, 'UNAUTHORIZED');
  });

  await t.test('5. Orphan application (user_id IS NULL) cannot be claimed by applicant', async () => {
    const db = new MockEdbpSlotEngine();
    db.slots.set('slot-1', { id: 'slot-1', max_capacity: 1, booked_count: 0, status: 'open' });
    db.apps.set('app-1', { id: 'app-1', user_id: null, status: 'eligible_for_meeting' });
    const res = await db.edbp_book_meeting_slot('app-1', 'slot-1', { uid: 'u-1', isStaff: false });
    assert.equal(res.success, false);
    assert.equal(res.code, 'FORBIDDEN');
  });

  await t.test('6. Cross-applicant booking rejected (FORBIDDEN)', async () => {
    const db = new MockEdbpSlotEngine();
    db.slots.set('slot-1', { id: 'slot-1', max_capacity: 1, booked_count: 0, status: 'open' });
    db.apps.set('app-1', { id: 'app-1', user_id: 'u-1', status: 'eligible_for_meeting' });
    const res = await db.edbp_book_meeting_slot('app-1', 'slot-1', { uid: 'u-2', isStaff: false });
    assert.equal(res.success, false);
    assert.equal(res.code, 'FORBIDDEN');
  });

  await t.test('7. Authorized staff can book on behalf of applicant', async () => {
    const db = new MockEdbpSlotEngine();
    db.slots.set('slot-1', { id: 'slot-1', max_capacity: 1, booked_count: 0, status: 'open' });
    db.apps.set('app-1', { id: 'app-1', user_id: 'u-1', status: 'eligible_for_meeting' });
    const res = await db.edbp_book_meeting_slot('app-1', 'slot-1', { uid: 'staff-1', isStaff: true });
    assert.equal(res.success, true);
    assert.equal(res.code, 'OK');
  });

  await t.test('8. Same application re-booking same slot is idempotent', async () => {
    const db = new MockEdbpSlotEngine();
    db.slots.set('slot-1', { id: 'slot-1', max_capacity: 1, booked_count: 0, status: 'open' });
    db.apps.set('app-1', { id: 'app-1', user_id: 'u-1', status: 'eligible_for_meeting' });
    const r1 = await db.edbp_book_meeting_slot('app-1', 'slot-1', { uid: 'u-1', isStaff: false });
    const r2 = await db.edbp_book_meeting_slot('app-1', 'slot-1', { uid: 'u-1', isStaff: false });
    assert.equal(r1.success, true);
    assert.equal(r2.success, true);
    assert.equal(r2.idempotent, true);
    assert.equal(db.bookings.size, 1);
  });

  await t.test('9. Rescheduling releases previous slot back to open', async () => {
    const db = new MockEdbpSlotEngine();
    db.slots.set('slot-A', { id: 'slot-A', max_capacity: 1, booked_count: 0, status: 'open' });
    db.slots.set('slot-B', { id: 'slot-B', max_capacity: 1, booked_count: 0, status: 'open' });
    db.apps.set('app-1', { id: 'app-1', user_id: 'u-1', status: 'eligible_for_meeting' });
    await db.edbp_book_meeting_slot('app-1', 'slot-A', { uid: 'u-1', isStaff: false });
    assert.equal(db.slots.get('slot-A').status, 'booked');
    const r2 = await db.edbp_book_meeting_slot('app-1', 'slot-B', { uid: 'u-1', isStaff: false });
    assert.equal(r2.success, true);
    assert.equal(db.slots.get('slot-B').status, 'booked');
    assert.equal(db.slots.get('slot-A').status, 'open');
    assert.equal(db.slots.get('slot-A').booked_count, 0);
  });

  await t.test('10. Ineligible stage rejected (INVALID_STAGE)', async () => {
    const db = new MockEdbpSlotEngine();
    db.slots.set('slot-1', { id: 'slot-1', max_capacity: 1, booked_count: 0, status: 'open' });
    db.apps.set('app-1', { id: 'app-1', user_id: 'u-1', status: 'draft' });
    const res = await db.edbp_book_meeting_slot('app-1', 'slot-1', { uid: 'u-1', isStaff: false });
    assert.equal(res.success, false);
    assert.equal(res.code, 'INVALID_STAGE');
  });
});
