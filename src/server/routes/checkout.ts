import { Router, type Response } from 'express';
import {
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from '../middleware/auth.ts';
import { otpVerifyRateLimiter } from '../middleware/rateLimit.ts';
import { lookupUidByEmail } from '../../lib/supabase-admin.ts';
import { parseUSDStringToCents } from '../../lib/format.ts';
import {
  otpVerifySchema,
  websiteCheckoutRequestSchema,
} from '../../lib/validation.ts';
import {
  connectDemoWebsitesInStore,
  deleteConnectedWebsite,
  getConnectedWebsitePlansUrl,
  listAllConnectedWebsites,
  registerExternalWebsite,
  rotateWebsiteWebhookSecret,
  setConnectedWebsiteLogo,
  setConnectedWebsitePlansUrl,
  setConnectedWebsiteStatus,
  setConnectedWebsiteWebhook,
} from '../store/connectedWebsiteStore.ts';
import {
  dispatchFulfillmentWebhook,
  verifyPaymentViaSupabase,
} from '../services/webhookDispatcher.ts';
import { fetchWebsitePlans } from '../services/websitePlansFetcher.ts';
import {
  createCheckoutRequest,
  generateOneTimeOtpForRequest,
  getPublicCheckoutRequest,
  listCustomerCheckoutRequests,
  markCheckoutRequestSettled,
  revertCheckoutRequestToAwaitingOtp,
  verifyOtpForCheckoutRequest,
} from '../store/checkoutRequestStore.ts';
import { settleCheckoutRequestInstant } from '../services/checkoutSettlement.ts';

export const checkoutRouter = Router();

const SAFE_REQ_ID_RE = /^chk_[a-zA-Z0-9_]{6,64}$/;
const SAFE_PAYMENT_ID_RE = /^[a-zA-Z0-9_-]{4,128}$/;

checkoutRouter.get('/websites', async (_req, res) => {
  // Public, unauthenticated listing: safe fields only. Webhook targets, plans
  // API URLs and secret/key prefixes are deliberately excluded — see the
  // admin-only endpoint below.
  const websites = await listAllConnectedWebsites();
  res.json({ websites });
});

checkoutRouter.get(
  '/websites/admin',
  requireAuth,
  requireAdmin,
  async (_req: AuthRequest, res) => {
    const websites = await listAllConnectedWebsites(false, true);
    res.json({ websites });
  }
);

checkoutRouter.post(
  '/websites',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    const body = req.body as {
      websiteId?: unknown;
      name?: unknown;
      domain?: unknown;
      description?: unknown;
      logoUrl?: unknown;
      webhookUrl?: unknown;
      plansUrl?: unknown;
      defaultServiceName?: unknown;
      requireApiKey?: unknown;
    };

    if (
      typeof body?.websiteId !== 'string' ||
      typeof body?.name !== 'string' ||
      typeof body?.domain !== 'string'
    ) {
      res.status(400).json({
        error: 'websiteId, name, and domain are required.',
      });
      return;
    }

    try {
      const result = await registerExternalWebsite({
        websiteId: body.websiteId,
        name: body.name,
        domain: body.domain,
        description:
          typeof body.description === 'string' ? body.description : undefined,
        logoUrl: typeof body.logoUrl === 'string' ? body.logoUrl : undefined,
        webhookUrl:
          typeof body.webhookUrl === 'string' ? body.webhookUrl : undefined,
        plansUrl:
          typeof body.plansUrl === 'string' ? body.plansUrl : undefined,
        defaultServiceName:
          typeof body.defaultServiceName === 'string'
            ? body.defaultServiceName
            : undefined,
        requireApiKey: Boolean(body.requireApiKey),
        createdByUid: req.authUser!.uid,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to register external website.',
      });
    }
  }
);

checkoutRouter.post(
  '/websites/demo',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    try {
      const websites = await connectDemoWebsitesInStore(req.authUser!.uid);
      res.status(200).json({ websites });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to connect demo websites.',
      });
    }
  }
);

checkoutRouter.patch(
  '/websites/:websiteId/status',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    const websiteId = req.params['websiteId'] ?? '';
    const status = (req.body as { status?: unknown })?.status;
    if (status !== 'active' && status !== 'disabled') {
      res.status(400).json({ error: 'Status must be "active" or "disabled".' });
      return;
    }
    const updated = await setConnectedWebsiteStatus(websiteId, status);
    if (!updated) {
      res.status(404).json({ error: 'Connected website not found.' });
      return;
    }
    res.json({ website: updated });
  }
);

checkoutRouter.delete(
  '/websites/:websiteId',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    const websiteId = (req.params['websiteId'] ?? '').trim();
    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(websiteId)) {
      res.status(400).json({ error: 'Invalid websiteId format.' });
      return;
    }
    const removedFromRegistry = await deleteConnectedWebsite(websiteId);
    res.json({ deleted: true, websiteId, removedFromRegistry });
  }
);

checkoutRouter.patch(
  '/websites/:websiteId/logo',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    const websiteId = req.params['websiteId'] ?? '';
    const logoUrl = (req.body as { logoUrl?: unknown })?.logoUrl;
    const updated = await setConnectedWebsiteLogo(
      websiteId,
      typeof logoUrl === 'string' ? logoUrl : undefined
    );
    if (!updated) {
      res.status(404).json({ error: 'Connected website not found.' });
      return;
    }
    res.json({ website: updated });
  }
);

checkoutRouter.patch(
  '/websites/:websiteId/webhook',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    const websiteId = req.params['websiteId'] ?? '';
    const webhookUrl = (req.body as { webhookUrl?: unknown })?.webhookUrl;
    try {
      const updated = await setConnectedWebsiteWebhook(
        websiteId,
        typeof webhookUrl === 'string' ? webhookUrl : undefined
      );
      if (!updated) {
        res.status(404).json({ error: 'Connected website not found.' });
        return;
      }
      res.json({ website: updated });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid webhook URL.',
      });
    }
  }
);

checkoutRouter.patch(
  '/websites/:websiteId/plans-url',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    const websiteId = req.params['websiteId'] ?? '';
    const plansUrl = (req.body as { plansUrl?: unknown })?.plansUrl;
    try {
      const updated = await setConnectedWebsitePlansUrl(
        websiteId,
        typeof plansUrl === 'string' ? plansUrl : undefined
      );
      if (!updated) {
        res.status(404).json({ error: 'Connected website not found.' });
        return;
      }
      res.json({ website: updated });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid Plans API URL.',
      });
    }
  }
);

checkoutRouter.get(
  '/websites/:websiteId/plans',
  requireAuth,
  async (req: AuthRequest, res) => {
    const websiteId = (req.params['websiteId'] ?? '').trim();
    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(websiteId)) {
      res.status(400).json({ error: 'Invalid websiteId format.' });
      return;
    }
    const plansUrl = await getConnectedWebsitePlansUrl(websiteId);
    if (!plansUrl) {
      res.json({ plans: [], source: 'none' });
      return;
    }
    try {
      const plans = await fetchWebsitePlans(plansUrl);
      res.json({ plans, source: 'api' });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to fetch plans from the website.',
        plans: [],
        source: 'api',
      });
    }
  }
);

checkoutRouter.post(
  '/websites/:websiteId/rotate-webhook-secret',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    const websiteId = req.params['websiteId'] ?? '';
    const result = await rotateWebsiteWebhookSecret(websiteId);
    if (!result) {
      res.status(404).json({ error: 'Connected website not found.' });
      return;
    }
    res.json(result);
  }
);

checkoutRouter.post(
  '/websites/:websiteId/test-webhook',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    const websiteId = (req.params['websiteId'] ?? '').trim();
    const result = await dispatchFulfillmentWebhook({
      websiteId,
      eventType: 'payment.test',
      paymentId: `pay_test_${Date.now()}`,
      transactionId: `TXN-TEST-${Date.now().toString().slice(-6)}`,
      receiptNumber: `PNV-TEST-${Date.now().toString().slice(-6)}`,
      orderId: `ORD-TEST-${Date.now().toString().slice(-6)}`,
      orderKind: 'plan',
      serviceName: 'Test Webhook Activation',
      subscriptionPlan: 'Pro Plan (Test Ping)',
      amountMinor: 1500,
      currency: 'USD',
      customerEmail: req.authUser?.email || 'test@payoza.internal',
      customerAccount: req.authUser?.email || 'test@payoza.internal',
      workspaceLabel: 'Payoza Admin Test',
    });
    res.status(result.status === 'failed' ? 502 : 200).json(result);
  }
);

checkoutRouter.post(
  '/dispatch-fulfillment',
  requireAuth,
  async (req: AuthRequest, res) => {
    const body = req.body as {
      paymentId?: unknown;
      customerAccount?: unknown;
      workspaceLabel?: unknown;
      orderKind?: unknown;
    };

    const paymentId =
      typeof body?.paymentId === 'string' ? body.paymentId.trim() : '';
    if (!SAFE_PAYMENT_ID_RE.test(paymentId)) {
      res.status(400).json({ error: 'Invalid paymentId format.' });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : '';
    if (!idToken) {
      res.status(401).json({ error: 'Bearer token is required.' });
      return;
    }

    try {
      const paymentDoc = await verifyPaymentViaSupabase(idToken, paymentId);
      if (
        paymentDoc.userId !== req.authUser!.uid &&
        !req.authUser!.isAdmin
      ) {
        res.status(403).json({ error: 'Forbidden: Payment ownership mismatch.' });
        return;
      }
      if (paymentDoc.status !== 'successful' || paymentDoc.amountMinor <= 0) {
        res.status(400).json({
          error: 'Payment must be completed before dispatching fulfillment.',
        });
        return;
      }

      const orderKind =
        body?.orderKind === 'credits' ||
        (paymentDoc.subscriptionPlan &&
          /^Credits:/i.test(paymentDoc.subscriptionPlan))
          ? 'credits'
          : 'plan';

      const cleanCustomerAccount =
        typeof body?.customerAccount === 'string' &&
        body.customerAccount.trim().length >= 2
          ? body.customerAccount.trim().slice(0, 160)
          : req.authUser!.email || req.authUser!.uid;

      const cleanWorkspaceLabel =
        typeof body?.workspaceLabel === 'string' &&
        body.workspaceLabel.trim().length > 0
          ? body.workspaceLabel.trim().slice(0, 120)
          : undefined;

      const result = await dispatchFulfillmentWebhook({
        websiteId: paymentDoc.websiteId,
        eventType: 'payment.succeeded',
        paymentId: paymentDoc.paymentId,
        transactionId: paymentDoc.transactionId,
        receiptNumber: paymentDoc.receiptNumber,
        orderId: paymentDoc.orderId,
        orderKind,
        serviceName: paymentDoc.serviceName,
        subscriptionPlan: paymentDoc.subscriptionPlan,
        amountMinor: paymentDoc.amountMinor,
        currency: paymentDoc.currency,
        customerEmail: req.authUser!.email || cleanCustomerAccount,
        customerAccount: cleanCustomerAccount,
        workspaceLabel: cleanWorkspaceLabel,
      });

      res.json(result);
    } catch (err) {
      res.status(400).json({
        dispatched: false,
        status: 'failed',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to verify payment for webhook dispatch.',
      });
    }
  }
);

checkoutRouter.post('/requests', async (req, res) => {
  const parsed = websiteCheckoutRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? 'Invalid checkout request.',
    });
    return;
  }

  const amountMinor = parseUSDStringToCents(parsed.data.amountUsd);
  if (!amountMinor || amountMinor < 50 || amountMinor > 1_000_000) {
    res.status(400).json({
      error: 'Amount must be between $0.50 USD and $10,000.00 USD.',
    });
    return;
  }

  try {
    const apiKeyHeader = req.header('x-payoza-key');
    // Bind the request to the registered Payoza account (looked up server-side
    // from the email) so ownership never depends on an unverified email alone.
    const authorizedUid = await lookupUidByEmail(parsed.data.customerEmail);
    const request = await createCheckoutRequest({
      websiteId: parsed.data.websiteId,
      customerEmail: parsed.data.customerEmail,
      amountMinor,
      serviceName: parsed.data.serviceName,
      orderId: parsed.data.orderId,
      apiKey: typeof apiKeyHeader === 'string' ? apiKeyHeader : undefined,
      ...(authorizedUid ? { authorizedUid } : {}),
    });
    res.status(201).json({ success: true, request });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Unable to create checkout request.';
    const status = msg.includes('X-Payoza-Key') ? 401 : 400;
    res.status(status).json({ success: false, error: msg });
  }
});

checkoutRouter.get('/my-requests', requireAuth, async (req: AuthRequest, res) => {
  const authUser = req.authUser;
  if (!authUser?.email) {
    res.status(401).json({ error: 'Verified email required.' });
    return;
  }
  const requests = await listCustomerCheckoutRequests({
    uid: authUser.uid,
    customerEmail: authUser.email,
  });
  res.json({ requests });
});

checkoutRouter.get('/requests/:requestId', async (req, res) => {
  const requestId = req.params['requestId'] ?? '';
  if (!SAFE_REQ_ID_RE.test(requestId)) {
    res.status(400).json({ error: 'Invalid request ID format.' });
    return;
  }

  const request = await getPublicCheckoutRequest(requestId);
  if (!request) {
    res.status(404).json({ error: 'Checkout request not found.' });
    return;
  }
  res.json({ success: true, request });
});

async function handleGenerateOrResendOtp(req: AuthRequest, res: Response) {
  const requestId = req.params['requestId'] ?? '';
  if (!SAFE_REQ_ID_RE.test(requestId)) {
    res.status(400).json({ error: 'Invalid request ID format.' });
    return;
  }
  const authUser = req.authUser;
  if (!authUser?.email) {
    res.status(401).json({ error: 'Verified email required.' });
    return;
  }

  try {
    const result = await generateOneTimeOtpForRequest({
      requestId,
      customerEmail: authUser.email,
      uid: authUser.uid,
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate OTP.';
    const status = message.startsWith('Forbidden') ? 403 : 400;
    res.status(status).json({ error: message });
  }
}

checkoutRouter.post(
  '/requests/:requestId/generate-otp',
  requireAuth,
  handleGenerateOrResendOtp
);

checkoutRouter.post(
  '/requests/:requestId/resend-otp',
  requireAuth,
  handleGenerateOrResendOtp
);

checkoutRouter.post(
  '/requests/:requestId/verify-otp',
  otpVerifyRateLimiter,
  async (req, res) => {
    const requestId = req.params['requestId'] ?? '';
    if (!SAFE_REQ_ID_RE.test(requestId)) {
      res.status(400).json({ error: 'Invalid request ID format.' });
      return;
    }
    const parsed = otpVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid 6-digit OTP format.',
      });
      return;
    }

    try {
      await verifyOtpForCheckoutRequest({
        requestId,
        otp: parsed.data.otp,
      });

      // Instant settlement: debit the wallet and activate the merchant order
      // right here, so the customer never has to return to Payoza and the
      // payment does not stay pending until the OTP expires.
      const settlement = await settleCheckoutRequestInstant(requestId);
      if (settlement.attempted && !settlement.settled) {
        // Charging failed (e.g. insufficient balance). Roll the request back so
        // the customer can top up and generate a fresh OTP instead of being
        // stranded in a non-retryable verified state.
        await revertCheckoutRequestToAwaitingOtp(requestId);
      }
      const request = (await getPublicCheckoutRequest(requestId)) ?? {
        requestId,
      };

      res.json({
        success: true,
        verified: true,
        settled: settlement.settled,
        settlement,
        request,
      });
    } catch (err) {
      res.status(400).json({
        success: false,
        error: err instanceof Error ? err.message : 'OTP verification failed.',
      });
    }
  }
);

checkoutRouter.post(
  '/requests/:requestId/confirm-settled',
  requireAuth,
  async (req: AuthRequest, res) => {
    const requestId = req.params['requestId'] ?? '';
    if (!SAFE_REQ_ID_RE.test(requestId)) {
      res.status(400).json({ error: 'Invalid request ID format.' });
      return;
    }
    const authUser = req.authUser;
    if (!authUser?.email) {
      res.status(401).json({ error: 'Verified email required.' });
      return;
    }

    const body = req.body as {
      paymentId?: unknown;
      transactionId?: unknown;
      receiptNumber?: unknown;
    };
    if (
      typeof body?.paymentId !== 'string' ||
      typeof body?.transactionId !== 'string' ||
      typeof body?.receiptNumber !== 'string' ||
      body.paymentId.length < 4 ||
      body.transactionId.length < 4 ||
      body.receiptNumber.length < 4
    ) {
      res.status(400).json({ error: 'Invalid settlement receipt payload.' });
      return;
    }

    try {
      const request = await markCheckoutRequestSettled({
        requestId,
        uid: authUser.uid,
        customerEmail: authUser.email,
        paymentId: body.paymentId.slice(0, 128),
        transactionId: body.transactionId.slice(0, 64),
        receiptNumber: body.receiptNumber.slice(0, 64),
      });
      res.json({ request });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to confirm settlement.';
      const status = message.startsWith('Forbidden') ? 403 : 400;
      res.status(status).json({ error: message });
    }
  }
);

