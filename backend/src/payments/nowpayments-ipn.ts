import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export function canonicalNowPaymentsPayload(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalNowPaymentsPayload).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value as Record<string, unknown>).sort().map((key) => `${JSON.stringify(key)}:${canonicalNowPaymentsPayload((value as Record<string, unknown>)[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function verifyNowPaymentsSignature(payload: unknown, signature: string | undefined, secret: string | undefined): boolean {
  if (!signature || !secret) return false;
  const expected = createHmac('sha512', secret).update(canonicalNowPaymentsPayload(payload)).digest('hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  const actualBuffer = Buffer.from(signature, 'hex');
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
}

export function payloadHash(payload: unknown) { return createHash('sha256').update(canonicalNowPaymentsPayload(payload)).digest('hex'); }
