// ============================================================================
// MAHA-AGRI / ABF V5 — EDBP Razorpay Webhook Edge Function (Deno)
// Security Controls:
//   - Fails closed if RAZORPAY_WEBHOOK_SECRET or service role env is absent
//   - Validates HMAC-SHA256 x-razorpay-signature over exact raw request body
//   - Constant-time byte comparison (no === timing leak)
//   - Rejects non-POST (405), missing headers/body (400), bad signatures (401)
//   - Delegates idempotent DB processing to service_role-only RPC
//     public.edbp_verify_payment_webhook()
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function verifyRazorpaySignature(
  rawBody: string,
  signatureHeader: string,
  secret: string,
): Promise<boolean> {
  const provided = hexToBytes(signatureHeader.trim());
  if (!provided || !secret) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sigBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody));
  const expected = new Uint8Array(sigBuffer);
  return timingSafeEqualBytes(provided, expected);
}

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return jsonResponse(405, { success: false, error: 'Method not allowed' });
  }

  const webhookSecret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!webhookSecret || !supabaseUrl || !serviceRoleKey) {
    return jsonResponse(500, { success: false, error: 'Webhook server configuration incomplete' });
  }

  const signature = req.headers.get('x-razorpay-signature');
  if (!signature) {
    return jsonResponse(401, { success: false, error: 'Missing x-razorpay-signature header' });
  }

  const rawBody = await req.text();
  if (!rawBody) {
    return jsonResponse(400, { success: false, error: 'Empty webhook payload' });
  }

  const isValid = await verifyRazorpaySignature(rawBody, signature, webhookSecret);
  if (!isValid) {
    return jsonResponse(401, { success: false, error: 'Invalid webhook signature' });
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return jsonResponse(400, { success: false, error: 'Malformed JSON payload' });
  }

  const eventId =
    req.headers.get('x-razorpay-event-id') ||
    (typeof parsed.event_id === 'string' ? parsed.event_id : '');
  const eventType = typeof parsed.event === 'string' ? parsed.event : '';
  const payload = (parsed.payload ?? {}) as Record<string, { entity?: Record<string, unknown> }>;
  const paymentEntity = payload.payment?.entity ?? {};
  const orderEntity = payload.order?.entity ?? {};

  const gatewayOrderId =
    (typeof paymentEntity.order_id === 'string' ? paymentEntity.order_id : '') ||
    (typeof orderEntity.id === 'string' ? orderEntity.id : '');
  const gatewayPaymentId =
    typeof paymentEntity.id === 'string' ? paymentEntity.id : '';

  if (!eventId || !eventType) {
    return jsonResponse(400, { success: false, error: 'Missing event_id or event type' });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await adminClient.rpc('edbp_verify_payment_webhook', {
    p_event_id: eventId,
    p_event_type: eventType,
    p_gateway_order_id: gatewayOrderId || null,
    p_gateway_payment_id: gatewayPaymentId || null,
    p_payload: parsed,
  });

  if (error) {
    return jsonResponse(500, { success: false, error: 'Webhook processing failed' });
  }

  const result = (data ?? {}) as Record<string, unknown>;
  return jsonResponse(result.success === false ? 422 : 200, result);
});
