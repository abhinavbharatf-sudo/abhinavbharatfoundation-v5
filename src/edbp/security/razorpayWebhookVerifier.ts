/**
 * MAHA-AGRI / ABF V5 — Razorpay Webhook Cryptographic Verification Helper
 * Uses Web Crypto HMAC-SHA256 + constant-time byte comparison (zero timing leak,
 * zero sandbox bypass, fail-closed on missing secret or malformed signature).
 */

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    out[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return out;
}

export function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function verifyRazorpayWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null | undefined;
  webhookSecret: string | null | undefined;
}): Promise<boolean> {
  if (!params.rawBody || !params.signatureHeader || !params.webhookSecret) {
    return false;
  }
  const provided = hexToBytes(params.signatureHeader.trim());
  if (!provided) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(params.webhookSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(params.rawBody));
  return timingSafeEqualBytes(provided, new Uint8Array(sigBuf));
}
