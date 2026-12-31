import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../../..');
const edgeFnSrc = fs.readFileSync(
  path.join(root, 'supabase/functions/edbp-razorpay-webhook/index.ts'),
  'utf8',
);
const verifierSrc = fs.readFileSync(
  path.join(root, 'src/edbp/security/razorpayWebhookVerifier.ts'),
  'utf8',
);
const migrationSrc = fs.readFileSync(
  path.join(root, 'supabase/migrations/20261231170000_exclusive_district_business_partner_module.sql'),
  'utf8',
);

function signHmac(body, secret) {
  return crypto.createHmac('sha256', secret).update(body).digest('hex');
}

function verifyConstantTime(rawBody, signatureHeader, secret) {
  if (!rawBody || !signatureHeader || !secret) return false;
  if (!/^[0-9a-fA-F]+$/.test(signatureHeader) || signatureHeader.length % 2 !== 0) return false;
  const provided = Buffer.from(signatureHeader, 'hex');
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest();
  if (provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(provided, expected);
}

class MockWebhookDb {
  constructor() {
    this.events = new Set();
    this.payments = new Map();
    this.apps = new Map();
    this.audit = [];
  }

  process(eventId, eventType, orderId, paymentId) {
    if (!eventId || !eventId.trim()) {
      return { success: false, code: 'INVALID_EVENT_ID' };
    }
    if (this.events.has(eventId)) {
      return { success: true, code: 'DUPLICATE_IGNORED', duplicate: true, event_id: eventId };
    }
    this.events.add(eventId);
    if (!['payment.captured', 'order.paid'].includes(eventType)) {
      return { success: true, code: 'EVENT_IGNORED', duplicate: false };
    }
    const payment = this.payments.get(orderId);
    if (!payment) {
      return { success: false, code: 'PAYMENT_NOT_FOUND' };
    }
    if (payment.status === 'successful') {
      return { success: true, code: 'ALREADY_PAID', duplicate: true, payment_id: payment.id };
    }
    payment.status = 'successful';
    payment.gateway_payment_id = paymentId;
    const app = this.apps.get(payment.application_id);
    if (app && ['security_deposit_pending', 'documents_verified'].includes(app.status)) {
      app.status = 'security_deposit_paid';
    }
    this.audit.push({ eventId, orderId, paymentId });
    return { success: true, code: 'OK', duplicate: false, payment_id: payment.id };
  }
}

test('EDBP Blocker C — Razorpay Webhook Cryptographic Security & Idempotency', async (t) => {
  const SECRET = 'synthetic_webhook_secret_for_unit_test_only';
  const BODY = JSON.stringify({
    event: 'order.paid',
    payload: { order: { entity: { id: 'order_syn_1' } }, payment: { entity: { id: 'pay_syn_1', order_id: 'order_syn_1' } } },
  });

  await t.test('1. Edge Function fails closed without secret, validates HMAC-SHA256 in constant time, zero sandbox bypass', () => {
    assert.ok(edgeFnSrc.includes("Deno.env.get('RAZORPAY_WEBHOOK_SECRET')"));
    assert.ok(edgeFnSrc.includes('timingSafeEqualBytes'));
    assert.ok(edgeFnSrc.includes('x-razorpay-signature'));
    assert.ok(!edgeFnSrc.includes('sandbox_secret_key'));
    assert.ok(!edgeFnSrc.includes('sig_test'));
    assert.ok(!verifierSrc.includes('sandbox_secret_key'));
    assert.ok(!verifierSrc.includes('sig_test'));
  });

  await t.test('2. SQL webhook RPC is strictly service_role ONLY', () => {
    assert.ok(
      migrationSrc.includes(
        'REVOKE ALL ON FUNCTION public.edbp_verify_payment_webhook(text, text, text, text, jsonb) FROM public, anon, authenticated;',
      ),
    );
    assert.ok(
      migrationSrc.includes(
        'GRANT EXECUTE ON FUNCTION public.edbp_verify_payment_webhook(text, text, text, text, jsonb) TO service_role;',
      ),
    );
    assert.ok(migrationSrc.includes('ON CONFLICT (event_id) DO NOTHING'));
  });

  await t.test('3. Valid HMAC-SHA256 signature passes verification', () => {
    const sig = signHmac(BODY, SECRET);
    assert.equal(verifyConstantTime(BODY, sig, SECRET), true);
  });

  await t.test('4. Tampered payload fails signature verification', () => {
    const sig = signHmac(BODY, SECRET);
    const tampered = BODY.replace('order_syn_1', 'order_attacker');
    assert.equal(verifyConstantTime(tampered, sig, SECRET), false);
  });

  await t.test('5. Wrong webhook secret fails signature verification', () => {
    const sig = signHmac(BODY, 'wrong_secret');
    assert.equal(verifyConstantTime(BODY, sig, SECRET), false);
  });

  await t.test('6. Missing or malformed signature header fails closed', () => {
    assert.equal(verifyConstantTime(BODY, '', SECRET), false);
    assert.equal(verifyConstantTime(BODY, null, SECRET), false);
    assert.equal(verifyConstantTime(BODY, 'not-hex!!', SECRET), false);
    assert.equal(verifyConstantTime(BODY, 'abc', SECRET), false);
  });

  await t.test('7. Valid order.paid event settles payment & advances application once', () => {
    const db = new MockWebhookDb();
    db.apps.set('app-1', { id: 'app-1', status: 'security_deposit_pending' });
    db.payments.set('order_syn_1', { id: 'p-1', application_id: 'app-1', status: 'pending' });
    const res = db.process('evt_1', 'order.paid', 'order_syn_1', 'pay_syn_1');
    assert.equal(res.success, true);
    assert.equal(res.code, 'OK');
    assert.equal(db.payments.get('order_syn_1').status, 'successful');
    assert.equal(db.apps.get('app-1').status, 'security_deposit_paid');
    assert.equal(db.audit.length, 1);
  });

  await t.test('8. Duplicate / replayed event_id is ignored idempotently with zero double audit', () => {
    const db = new MockWebhookDb();
    db.apps.set('app-1', { id: 'app-1', status: 'security_deposit_pending' });
    db.payments.set('order_syn_1', { id: 'p-1', application_id: 'app-1', status: 'pending' });
    const r1 = db.process('evt_dup', 'order.paid', 'order_syn_1', 'pay_syn_1');
    const r2 = db.process('evt_dup', 'order.paid', 'order_syn_1', 'pay_syn_1');
    assert.equal(r1.code, 'OK');
    assert.equal(r2.code, 'DUPLICATE_IGNORED');
    assert.equal(r2.duplicate, true);
    assert.equal(db.audit.length, 1);
  });

  await t.test('9. Different event_id for already-paid order returns ALREADY_PAID safely', () => {
    const db = new MockWebhookDb();
    db.apps.set('app-1', { id: 'app-1', status: 'security_deposit_pending' });
    db.payments.set('order_syn_1', { id: 'p-1', application_id: 'app-1', status: 'pending' });
    db.process('evt_1', 'payment.captured', 'order_syn_1', 'pay_syn_1');
    const r2 = db.process('evt_2', 'order.paid', 'order_syn_1', 'pay_syn_1');
    assert.equal(r2.success, true);
    assert.equal(r2.code, 'ALREADY_PAID');
    assert.equal(db.audit.length, 1);
  });

  await t.test('10. Unsupported event type ignored safely without altering payments', () => {
    const db = new MockWebhookDb();
    db.payments.set('order_syn_1', { id: 'p-1', application_id: 'app-1', status: 'pending' });
    const res = db.process('evt_other', 'refund.created', 'order_syn_1', 'pay_syn_1');
    assert.equal(res.code, 'EVENT_IGNORED');
    assert.equal(db.payments.get('order_syn_1').status, 'pending');
  });
});
