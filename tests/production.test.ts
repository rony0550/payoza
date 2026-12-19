import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../server.ts';
import {
  canAccessProofFile,
  detectSafeExtension,
  saveProofFileForOwner,
} from '../src/server/routes/uploads.ts';
import {
  createCheckoutRequest,
  generateOneTimeOtpForRequest,
  verifyOtpForCheckoutRequest,
} from '../src/server/store/checkoutRequestStore.ts';
import {
  deleteConnectedWebsite,
  findConnectedWebsite,
  isPrivateOrReservedIp,
  registerExternalWebsite,
  validatePublicWebhookUrl,
} from '../src/server/store/connectedWebsiteStore.ts';
import { signWebhookPayload } from '../src/server/services/webhookDispatcher.ts';

const tempProofDirs: string[] = [];

afterAll(async () => {
  await Promise.all(
    tempProofDirs.map((dir) => fs.rm(dir, { recursive: true, force: true }))
  );
});

describe('Payoza Production Readiness & Security Verification', () => {
  it('allows >64KB JSON payloads on upload endpoints while enforcing 64KB limit and clean JSON errors elsewhere', async () => {
    const { app } = await createApp();
    const server = app.listen(0);
    const address = server.address();
    if (!address || typeof address === 'string') {
      server.close();
      throw new Error('Failed to bind test port');
    }
    const baseUrl = `http://127.0.0.1:${address.port}`;

    try {
      // > 64KB upload request should bypass the global 64KB JSON parser and reach requireAuth (401, NOT 413)
      const largeBase64Payload = JSON.stringify({
        dataBase64: 'A'.repeat(120 * 1024),
      });
      const uploadLargeRes = await fetch(`${baseUrl}/api/v1/uploads/proof`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: largeBase64Payload,
      });
      expect(uploadLargeRes.status).toBe(401);

      // > 64KB on non-upload route must cleanly return JSON 413
      const checkoutLargeRes = await fetch(`${baseUrl}/api/v1/checkout/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          websiteId: 'site_ai_workspace',
          customerEmail: 'user@example.com',
          amountUsd: '10.00',
          serviceName: 'X'.repeat(90 * 1024),
        }),
      });
      expect(checkoutLargeRes.status).toBe(413);
      const largeJson = await checkoutLargeRes.json();
      expect(largeJson.error).toBeTypeOf('string');

      // Malformed JSON must cleanly return 400 JSON without leaking stack traces
      const badJsonRes = await fetch(`${baseUrl}/api/v1/checkout/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"websiteId":',
      });
      expect(badJsonRes.status).toBe(400);
      const badJson = await badJsonRes.json();
      expect(badJson.error).toMatch(/Malformed JSON/i);

      // Unknown API route returns clean JSON 404
      const unknownApi = await fetch(`${baseUrl}/api/v1/nonexistent`);
      expect(unknownApi.status).toBe(404);
    } finally {
      server.close();
    }
  });

  it('enforces proof upload magic bytes, path traversal guards, and strict owner/admin authorization', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'payoza-proof-test-'));
    tempProofDirs.push(tmpDir);

    // Reject disguised HTML/script content with invalid magic bytes
    const fakeScriptBuf = Buffer.from('<script>alert(1)</script>not-an-image');
    expect(detectSafeExtension(fakeScriptBuf)).toBeNull();
    await expect(
      saveProofFileForOwner('uid_owner_1', fakeScriptBuf, tmpDir)
    ).rejects.toThrow(/Unsupported file format/);

    // Accept valid PNG magic header + store owner sidecar metadata
    const validPngBuf = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(32, 0),
    ]);
    const saved = await saveProofFileForOwner('uid_owner_1', validPngBuf, tmpDir);
    expect(saved.format).toBe('png');

    // Owner can access
    const ownerAccess = await canAccessProofFile(
      saved.fileId,
      { uid: 'uid_owner_1', isAdmin: false },
      tmpDir
    );
    expect(ownerAccess.allowed).toBe(true);

    // Unrelated user cannot access (IDOR protection)
    const otherUserAccess = await canAccessProofFile(
      saved.fileId,
      { uid: 'uid_attacker_2', isAdmin: false },
      tmpDir
    );
    expect(otherUserAccess.allowed).toBe(false);

    // Admin can access for verification review
    const adminAccess = await canAccessProofFile(
      saved.fileId,
      { uid: 'uid_admin_0', isAdmin: true },
      tmpDir
    );
    expect(adminAccess.allowed).toBe(true);

    // Path traversal or metadata file access is denied
    const traversalAccess = await canAccessProofFile(
      '../package.json',
      { uid: 'uid_admin_0', isAdmin: true },
      tmpDir
    );
    expect(traversalAccess.allowed).toBe(false);
  });

  it('locks One-Time OTP checkout request after 5 failed attempts and blocks unsafe website domains', async () => {
    const req = await createCheckoutRequest({
      websiteId: 'site_hosting_saas',
      customerEmail: 'locktest@gmail.com',
      amountMinor: 1200,
      serviceName: 'VPS Starter',
    });

    const { otpCode } = await generateOneTimeOtpForRequest({
      requestId: req.requestId,
      customerEmail: 'locktest@gmail.com',
      uid: 'uid_lock_test',
    });
    const wrongOtp = otpCode === '123456' ? '654321' : '123456';

    for (let i = 0; i < 4; i += 1) {
      await expect(
        verifyOtpForCheckoutRequest({ requestId: req.requestId, otp: wrongOtp })
      ).rejects.toThrow(/Invalid One-Time OTP/);
    }

    await expect(
      verifyOtpForCheckoutRequest({ requestId: req.requestId, otp: wrongOtp })
    ).rejects.toThrow(/Maximum OTP attempts exceeded/);

    await expect(
      generateOneTimeOtpForRequest({
        requestId: req.requestId,
        customerEmail: 'locktest@gmail.com',
        uid: 'uid_lock_test',
      })
    ).rejects.toThrow(/locked/);

    await expect(
      registerExternalWebsite({
        websiteId: 'site_xss_test',
        name: 'Bad Domain',
        domain: 'javascript:alert(1)',
        createdByUid: 'admin_uid',
      })
    ).rejects.toThrow(/valid website domain/i);
  });

  it('rejects private/loopback/metadata webhook URLs, computes standard HMAC signatures, and enforces auth on fulfillment dispatch', async () => {
    expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedIp('10.0.0.5')).toBe(true);
    expect(isPrivateOrReservedIp('192.168.1.10')).toBe(true);
    expect(isPrivateOrReservedIp('::1')).toBe(true);
    expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('8.8.8.8')).toBe(false);

    expect(() => validatePublicWebhookUrl('http://127.0.0.1/hook')).toThrow(/private or loopback/i);
    expect(() => validatePublicWebhookUrl('https://localhost/hook')).toThrow(/localhost or internal/i);
    expect(() => validatePublicWebhookUrl('http://169.254.169.254/latest')).toThrow(/private or loopback/i);
    expect(() => validatePublicWebhookUrl('https://192.168.1.5/hook')).toThrow(/private or loopback/i);
    expect(() => validatePublicWebhookUrl('https://user:pass@saas.example.com/hook')).toThrow(/embedded credentials/i);
    expect(validatePublicWebhookUrl('https://saas.example.com/api/payoza/webhook')).toBe(
      'https://saas.example.com/api/payoza/webhook'
    );

    const secret = 'whsec_payoza_test_secret_123';
    const ts = 1700000000;
    const rawBody = JSON.stringify({ event: 'payment.succeeded', paymentId: 'pay_123' });
    const sigHeader = signWebhookPayload(secret, ts, rawBody);
    const expectedDigest = crypto
      .createHmac('sha256', secret)
      .update(`${ts}.${rawBody}`)
      .digest('hex');
    expect(sigHeader).toBe(`t=${ts},v1=${expectedDigest}`);

    const { app } = await createApp();
    const server = app.listen(0);
    const address = server.address();
    if (!address || typeof address === 'string') {
      server.close();
      throw new Error('Failed to bind test port');
    }
    const baseUrl = `http://127.0.0.1:${address.port}`;
    try {
      const unauthDispatch = await fetch(`${baseUrl}/api/v1/checkout/dispatch-fulfillment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentId: 'pay_123' }),
      });
      expect(unauthDispatch.status).toBe(401);

      const unauthDelete = await fetch(`${baseUrl}/api/v1/checkout/websites/site_del_test`, {
        method: 'DELETE',
      });
      expect(unauthDelete.status).toBe(401);
    } finally {
      server.close();
    }

    await registerExternalWebsite({
      websiteId: 'site_delete_me',
      name: 'Temp Site',
      domain: 'temp.example.com',
      createdByUid: 'admin_uid',
    });
    expect(await findConnectedWebsite('site_delete_me')).not.toBeNull();
    expect(await deleteConnectedWebsite('site_delete_me')).toBe(true);
    expect(await findConnectedWebsite('site_delete_me')).toBeNull();
    expect(await deleteConnectedWebsite('site_delete_me')).toBe(false);
  });
});
