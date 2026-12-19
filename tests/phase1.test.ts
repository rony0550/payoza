import { describe, it, expect } from 'vitest';
import {
  calculatePayableMinor,
  DEFAULT_WALLET_BALANCE_MINOR,
  formatCentsToUSD,
  formatPayableAmount,
  formatRatePerUsd,
  getEffectiveMethodRate,
  parseUSDStringToCents,
} from '../src/lib/format.ts';
import {
  addMoneySchema,
  emailRegistrationSchema,
  paymentCheckoutSchema,
  registrationProfileSchema,
} from '../src/lib/validation.ts';
import { getServerConfig } from '../src/server/config/env.ts';
import {
  createCheckoutRequest,
  generateOneTimeOtpForRequest,
  listCustomerCheckoutRequests,
  markCheckoutRequestSettled,
  OTP_TTL_MS,
  purgeExpiredOtpsNow,
  verifyOtpForCheckoutRequest,
} from '../src/server/store/checkoutRequestStore.ts';
import { registerExternalWebsite } from '../src/server/store/connectedWebsiteStore.ts';
import { createApp } from '../server.ts';

describe('Payoza — USD Minor Units & Validation', () => {
  it('formats USD cents integer minor units accurately without float drift and defaults to $1,000.00 USD', () => {
    expect(DEFAULT_WALLET_BALANCE_MINOR).toBe(100000);
    expect(formatCentsToUSD(DEFAULT_WALLET_BALANCE_MINOR)).toBe('$1,000.00 USD');
    expect(formatCentsToUSD(0)).toBe('$0.00 USD');
    expect(formatCentsToUSD(15050)).toBe('$150.50 USD');
    expect(formatCentsToUSD(1000005)).toBe('$10,000.05 USD');
  });

  it('parses valid USD decimal strings strictly into integer cents', () => {
    expect(parseUSDStringToCents('19.99')).toBe(1999);
    expect(parseUSDStringToCents('0.1')).toBe(10);
    expect(parseUSDStringToCents('500')).toBe(50000);
    expect(parseUSDStringToCents('-10')).toBeNull();
    expect(parseUSDStringToCents('10.999')).toBeNull();
  });

  it('calculates fixed USD exchange rates and payable totals for bKash, Skrill, and Neteller', () => {
    const bkashDefault = getEffectiveMethodRate({ code: 'BKASH_PERSONAL' });
    expect(bkashDefault).toEqual({ payableCurrency: 'BDT', ratePerUsd: 122 });
    const bkashCustom = getEffectiveMethodRate({
      code: 'BKASH_PERSONAL',
      payableCurrency: 'BDT',
      ratePerUsd: 125.5,
    });
    expect(calculatePayableMinor(2500, bkashCustom.ratePerUsd)).toBe(313750);
    expect(formatPayableAmount(313750, 'BDT')).toBe('৳3,137.50 BDT');
    expect(formatRatePerUsd(125.5, 'BDT')).toBe('1 USD = 125.50 BDT');

    const skrillMarkup = getEffectiveMethodRate({
      code: 'SKRILL_USD',
      payableCurrency: 'USD',
      ratePerUsd: 1.05,
    });
    expect(calculatePayableMinor(10000, skrillMarkup.ratePerUsd)).toBe(10500);
    expect(formatPayableAmount(10500, 'USD')).toBe('$105.00 USD');

    const netellerDefault = getEffectiveMethodRate({ code: 'NETELLER_USD' });
    expect(netellerDefault).toEqual({ payableCurrency: 'USD', ratePerUsd: 1 });
    expect(formatRatePerUsd(1, 'USD')).toBe('1 USD = 1 USD');
  });

  it('validates Google and Email/Password registration schemas', () => {
    const invalidGoogle = registrationProfileSchema.safeParse({
      fullName: 'A',
      phone: 'invalid@phone',
      acceptTerms: false,
    });
    expect(invalidGoogle.success).toBe(false);

    const validEmailReg = emailRegistrationSchema.safeParse({
      fullName: 'Rony Hossain',
      email: 'rony@example.com',
      phone: '+1 555-010-0000',
      password: 'Password123',
      confirmPassword: 'Password123',
      acceptTerms: true,
    });
    expect(validEmailReg.success).toBe(true);
  });

  it('validates Add Money and Payment checkout inputs', () => {
    const validTopUp = addMoneySchema.safeParse({
      amountUsd: '50.00',
      paymentMethodCode: 'PAYONEER_USD',
      senderReference: 'sender@payoneer.com',
      externalTransactionId: 'TXN-88123',
      paymentDate: '2026-12-17',
    });
    expect(validTopUp.success).toBe(true);

    const validPay = paymentCheckoutSchema.safeParse({
      websiteId: 'site_hosting_saas',
      orderId: 'ORD-1001',
      serviceName: 'Managed VPS',
      amountUsd: '25.00',
    });
    expect(validPay.success).toBe(true);
  });
});

describe('Payoza — Email + USD Amount + One-Time OTP Engine', () => {
  it('creates an email+USD request, generates a 6-digit OTP for matching user, enforces single-use, and settles', async () => {
    const created = await createCheckoutRequest({
      websiteId: 'site_hosting_saas',
      customerEmail: 'Customer@Gmail.com',
      amountMinor: 1500,
      serviceName: 'Pro Cloud Plan',
    });

    expect(created.status).toBe('awaiting_otp');
    expect(created.amountMinor).toBe(1500);
    expect(created.customerEmail).toBe('c***@gmail.com');

    const myReqs = await listCustomerCheckoutRequests({
      uid: 'uid_customer',
      customerEmail: 'customer@gmail.com',
    });
    expect(myReqs.some((r) => r.requestId === created.requestId)).toBe(true);

    await expect(
      generateOneTimeOtpForRequest({
        requestId: created.requestId,
        customerEmail: 'attacker@gmail.com',
        uid: 'uid_attacker',
      })
    ).rejects.toThrow(/Forbidden/);

    const { otpCode } = await generateOneTimeOtpForRequest({
      requestId: created.requestId,
      customerEmail: 'customer@gmail.com',
      uid: 'uid_customer',
    });
    expect(otpCode).toMatch(/^\d{6}$/);

    const wrongOtp = otpCode === '000000' ? '111111' : '000000';
    await expect(
      verifyOtpForCheckoutRequest({
        requestId: created.requestId,
        otp: wrongOtp,
      })
    ).rejects.toThrow(/Invalid One-Time OTP/);

    const verified = await verifyOtpForCheckoutRequest({
      requestId: created.requestId,
      otp: otpCode,
    });
    expect(verified.status).toBe('otp_verified');

    // Replay of the exact same OTP must be rejected
    await expect(
      verifyOtpForCheckoutRequest({
        requestId: created.requestId,
        otp: otpCode,
      })
    ).rejects.toThrow(/already been verified/);

    const settled = await markCheckoutRequestSettled({
      requestId: created.requestId,
      uid: 'uid_customer',
      customerEmail: 'customer@gmail.com',
      paymentId: 'pay_12345',
      transactionId: 'TXN-12345',
      receiptNumber: 'PNV-12345678',
    });
    expect(settled.status).toBe('settled');
    expect(settled.receiptNumber).toBe('PNV-12345678');
  });

  it('honours a uid bound at creation time (email alone is not enough)', async () => {
    const created = await createCheckoutRequest({
      websiteId: 'site_hosting_saas',
      customerEmail: 'born@gmail.com',
      amountMinor: 700,
      serviceName: 'Birth Bound',
      authorizedUid: 'uid_born_owner',
    });

    await expect(
      generateOneTimeOtpForRequest({
        requestId: created.requestId,
        customerEmail: 'born@gmail.com',
        uid: 'uid_born_attacker',
      })
    ).rejects.toThrow(/Forbidden/);

    const attackerList = await listCustomerCheckoutRequests({
      uid: 'uid_born_attacker',
      customerEmail: 'born@gmail.com',
    });
    expect(attackerList.some((r) => r.requestId === created.requestId)).toBe(
      false
    );

    const ownerList = await listCustomerCheckoutRequests({
      uid: 'uid_born_owner',
      customerEmail: 'born@gmail.com',
    });
    expect(ownerList.some((r) => r.requestId === created.requestId)).toBe(true);
  });

  it('binds a checkout request to the first uid that authorizes it (blocks same-email hijack)', async () => {
    const created = await createCheckoutRequest({
      websiteId: 'site_hosting_saas',
      customerEmail: 'victim@gmail.com',
      amountMinor: 900,
      serviceName: 'Shared Plan',
    });

    // The legitimate owner claims the request first.
    await generateOneTimeOtpForRequest({
      requestId: created.requestId,
      customerEmail: 'victim@gmail.com',
      uid: 'uid_victim',
    });

    // An attacker who registered with the same (unverified) email but holds a
    // different uid can no longer take over the claimed request.
    await expect(
      generateOneTimeOtpForRequest({
        requestId: created.requestId,
        customerEmail: 'victim@gmail.com',
        uid: 'uid_attacker_same_email',
      })
    ).rejects.toThrow(/Forbidden/);

    await expect(
      markCheckoutRequestSettled({
        requestId: created.requestId,
        uid: 'uid_attacker_same_email',
        customerEmail: 'victim@gmail.com',
        paymentId: 'pay_hijack',
        transactionId: 'TXN-HIJACK',
        receiptNumber: 'PNV-HIJACK',
      })
    ).rejects.toThrow(/Forbidden/);

    const attackerList = await listCustomerCheckoutRequests({
      uid: 'uid_attacker_same_email',
      customerEmail: 'victim@gmail.com',
    });
    expect(attackerList.some((r) => r.requestId === created.requestId)).toBe(
      false
    );
  });

  it('expires OTP after 1 minute, deletes expired OTP from database, and allows Resend OTP', async () => {
    expect(OTP_TTL_MS).toBe(60_000);

    const req = await createCheckoutRequest({
      websiteId: 'site_ai_workspace',
      customerEmail: 'expirytest@gmail.com',
      amountMinor: 2000,
      serviceName: 'AI Pro',
    });

    const first = await generateOneTimeOtpForRequest({
      requestId: req.requestId,
      customerEmail: 'expirytest@gmail.com',
      uid: 'uid_expiry',
    });
    expect(first.request.status).toBe('otp_generated');
    expect(first.request.otpExpiresAtUtc).toBeDefined();

    // Advance past 1-minute TTL and run DB purge
    const purgedCount = await purgeExpiredOtpsNow(Date.now() + OTP_TTL_MS + 1000);
    expect(purgedCount).toBeGreaterThanOrEqual(1);

    const afterPurgeList = await listCustomerCheckoutRequests({
      uid: 'uid_expiry',
      customerEmail: 'expirytest@gmail.com',
    });
    const updatedReq = afterPurgeList.find((r) => r.requestId === req.requestId);
    expect(updatedReq).toBeDefined();
    expect(updatedReq?.status).toBe('awaiting_otp');
    expect(updatedReq?.otpExpiresAtUtc).toBeUndefined();

    // Old expired OTP must fail because it was deleted from the database
    await expect(
      verifyOtpForCheckoutRequest({
        requestId: req.requestId,
        otp: first.otpCode,
      })
    ).rejects.toThrow(/No active One-Time OTP found/);

    // Resend OTP generates a fresh 1-minute code that verifies cleanly
    const resent = await generateOneTimeOtpForRequest({
      requestId: req.requestId,
      customerEmail: 'expirytest@gmail.com',
      uid: 'uid_expiry',
    });
    expect(resent.otpCode).toMatch(/^\d{6}$/);
    expect(resent.request.status).toBe('otp_generated');

    const verified = await verifyOtpForCheckoutRequest({
      requestId: req.requestId,
      otp: resent.otpCode,
    });
    expect(verified.status).toBe('otp_verified');
  });
});

describe('Payoza — Backend Security, USD Health & Checkout Gate', () => {
  it('runs in live operational mode by default', () => {
    const cfg = getServerConfig();
    expect(cfg.mockPaymentMode).toBe(false);
  });

  it('serves /api/health, guards auth/upload/otp endpoints, and accepts website checkout request', async () => {
    const { app } = await createApp();
    const server = app.listen(0);
    const address = server.address();
    if (!address || typeof address === 'string') {
      server.close();
      throw new Error('Failed to bind test port');
    }
    const baseUrl = `http://127.0.0.1:${address.port}`;

    try {
      const healthRes = await fetch(`${baseUrl}/api/health`);
      expect(healthRes.status).toBe(200);
      const healthJson = await healthRes.json();
      expect(healthJson.ok).toBe(true);
      expect(healthJson.defaultCurrency).toBe('USD');
      expect(healthJson.developmentMode).toBe(false);
      expect(healthJson.realMoneyOperationsEnabled).toBe(true);

      const unauthVerify = await fetch(`${baseUrl}/api/v1/auth/verify`, {
        method: 'POST',
      });
      expect(unauthVerify.status).toBe(401);

      const unauthUpload = await fetch(`${baseUrl}/api/v1/uploads/proof`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataBase64: 'AAAA' }),
      });
      expect(unauthUpload.status).toBe(401);

      const unauthMyReqs = await fetch(`${baseUrl}/api/v1/checkout/my-requests`);
      expect(unauthMyReqs.status).toBe(401);

      const createReqRes = await fetch(`${baseUrl}/api/v1/checkout/requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://external-merchant-site.example.com',
        },
        body: JSON.stringify({
          websiteId: 'site_ai_workspace',
          customerEmail: 'testuser@gmail.com',
          amountUsd: '25.00',
        }),
      });
      expect(createReqRes.status).toBe(201);
      expect(createReqRes.headers.get('access-control-allow-origin')).toBe('*');
      const createJson = await createReqRes.json();
      expect(createJson.request.status).toBe('awaiting_otp');
      expect(createJson.request.amountMinor).toBe(2500);

      // Register external website with strict X-Payoza-Key requirement
      const reg = await registerExternalWebsite({
        websiteId: 'site_external_shop',
        name: 'External Shop',
        domain: 'https://shop.example.com',
        requireApiKey: true,
        createdByUid: 'admin_uid_1',
      });
      expect(reg.apiKey.startsWith('pk_payoza_')).toBe(true);

      const missingKeyRes = await fetch(`${baseUrl}/api/v1/checkout/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          websiteId: 'site_external_shop',
          customerEmail: 'buyer@gmail.com',
          amountUsd: '12.50',
        }),
      });
      expect(missingKeyRes.status).toBe(401);

      const validKeyRes = await fetch(`${baseUrl}/api/v1/checkout/requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Payoza-Key': reg.apiKey,
        },
        body: JSON.stringify({
          websiteId: 'site_external_shop',
          customerEmail: 'buyer@gmail.com',
          amountUsd: '12.50',
        }),
      });
      expect(validKeyRes.status).toBe(201);
      const validKeyJson = await validKeyRes.json();
      expect(validKeyJson.request.websiteId).toBe('site_external_shop');
      expect(validKeyJson.request.amountMinor).toBe(1250);
    } finally {
      server.close();
    }
  });
});

