import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { canonicalNowPaymentsPayload, verifyNowPaymentsSignature } from './nowpayments-ipn.js';

describe('NOWPayments IPN signature', () => {
  it('recursively orders object keys before calculating HMAC-SHA512', () => {
    const payload = { z: 1, nested: { b: 'two', a: [3, { y: true, x: null }] } };
    expect(canonicalNowPaymentsPayload(payload)).toBe('{"nested":{"a":[3,{"x":null,"y":true}],"b":"two"},"z":1}');
    const signature = createHmac('sha512', 'secret').update(canonicalNowPaymentsPayload(payload)).digest('hex');
    expect(verifyNowPaymentsSignature({ nested: { a: [3, { x: null, y: true }], b: 'two' }, z: 1 }, signature, 'secret')).toBe(true);
  });

  it('rejects absent, altered, and wrong-length signatures safely', () => {
    expect(verifyNowPaymentsSignature({ payment_id: 1 }, undefined, 'secret')).toBe(false);
    expect(verifyNowPaymentsSignature({ payment_id: 1 }, 'abcd', 'secret')).toBe(false);
  });
});
