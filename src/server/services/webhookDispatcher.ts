import crypto from 'node:crypto';
import {
  assertWebhookTargetSafe,
  findConnectedWebsiteWithSecrets,
} from '../store/connectedWebsiteStore.ts';
import {
  isSupabaseAdminConfigured,
  supabaseAdmin,
} from '../../lib/supabase-admin.ts';
import type { WebhookDispatchResult } from '../../types/paynova.ts';

/**
 * De-duplication log for delivered fulfillment webhooks. Persisted in the
 * `webhook_deliveries` Supabase table so it survives restarts / redeploys
 * (the container filesystem is ephemeral on Render). Tests use an in-memory
 * set so they never touch the database.
 */
const TABLE = 'webhook_deliveries';
const testDeliveredPaymentIds = new Set<string>();

function isTestMode(): boolean {
  return process.env['VITEST'] === 'true' || process.env['NODE_ENV'] === 'test';
}

function ensureSupabaseConfigured(): void {
  if (!isSupabaseAdminConfigured) {
    throw new Error(
      'Supabase is not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY). Webhook delivery tracking requires durable Supabase storage.'
    );
  }
}

async function deliveryExists(paymentId: string): Promise<boolean> {
  if (isTestMode()) return testDeliveredPaymentIds.has(paymentId);
  ensureSupabaseConfigured();
  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .select('payment_id')
    .eq('payment_id', paymentId)
    .maybeSingle();
  if (error) {
    throw new Error('Unable to read webhook delivery log from Supabase.');
  }
  return Boolean(data);
}

async function markDeliverySucceeded(paymentId: string): Promise<void> {
  if (isTestMode()) {
    testDeliveredPaymentIds.add(paymentId);
    return;
  }
  ensureSupabaseConfigured();
  try {
    const { error } = await supabaseAdmin
      .from(TABLE)
      .upsert({ payment_id: paymentId }, { onConflict: 'payment_id' });
    if (error) throw new Error(error.message);
  } catch (err) {
    console.error('Failed to persist webhook delivery log:', err);
  }
}

export interface VerifiedPaymentDoc {
  paymentId: string;
  transactionId: string;
  receiptNumber: string;
  userId: string;
  websiteId: string;
  orderId: string;
  serviceName: string;
  subscriptionPlan?: string;
  amountMinor: number;
  currency: string;
  status: string;
}

/**
 * Verifies that a payment record exists (and belongs to the caller) by reading
 * the `payments` table through Supabase. The caller's bearer token is passed to
 * Supabase so Row Level Security enforces ownership.
 */
export async function verifyPaymentViaSupabase(
  accessToken: string,
  paymentId: string
): Promise<VerifiedPaymentDoc> {
  const { createClient } = await import('@supabase/supabase-js');
  const config = (await import('../config/env.ts')).getServerConfig();
  const scoped = createClient(
    config.supabaseUrl || 'http://localhost:54321',
    config.supabaseAnonKey || 'public-anon-key',
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    }
  );

  const { data, error } = await scoped
    .from('payments')
    .select('*')
    .eq('payment_id', paymentId)
    .maybeSingle();

  if (error) {
    throw new Error('Unable to verify payment record in Supabase.');
  }
  if (!data) {
    throw new Error('Payment record not found.');
  }

  const row = data as Record<string, unknown>;
  const str = (key: string): string =>
    typeof row[key] === 'string' ? (row[key] as string) : '';
  const num = (key: string): number => {
    const value = row[key];
    return typeof value === 'number' ? value : Number.parseInt(String(value ?? 0), 10) || 0;
  };

  return {
    paymentId: str('payment_id') || paymentId,
    transactionId: str('transaction_id'),
    receiptNumber: str('receipt_number'),
    userId: str('user_id'),
    websiteId: str('website_id'),
    orderId: str('order_id'),
    serviceName: str('service_name'),
    subscriptionPlan: str('subscription_plan') || undefined,
    amountMinor: num('amount_minor'),
    currency: str('currency') || 'USD',
    status: str('status'),
  };
}

export function signWebhookPayload(
  secret: string,
  timestampSec: number,
  rawBody: string
): string {
  const signedPayload = `${timestampSec}.${rawBody}`;
  const digest = crypto
    .createHmac('sha256', secret)
    .update(signedPayload)
    .digest('hex');
  return `t=${timestampSec},v1=${digest}`;
}

export async function dispatchFulfillmentWebhook(params: {
  websiteId: string;
  eventType: 'payment.succeeded' | 'payment.test';
  paymentId: string;
  transactionId: string;
  receiptNumber: string;
  orderId: string;
  orderKind: 'plan' | 'credits';
  serviceName: string;
  subscriptionPlan?: string;
  amountMinor: number;
  currency: string;
  customerEmail: string;
  customerAccount: string;
  workspaceLabel?: string;
}): Promise<WebhookDispatchResult> {
  if (params.eventType === 'payment.succeeded') {
    let alreadyDelivered = false;
    try {
      alreadyDelivered = await deliveryExists(params.paymentId);
    } catch (err) {
      console.error('Failed to read webhook delivery log:', err);
    }
    if (alreadyDelivered) {
      return {
        dispatched: false,
        status: 'already_delivered',
        message: 'Fulfillment webhook was already delivered for this payment.',
      };
    }
  }

  const website = await findConnectedWebsiteWithSecrets(params.websiteId);
  if (!website) {
    return {
      dispatched: false,
      status: 'no_webhook',
      message: 'Website not registered on Payoza webhook registry.',
    };
  }

  if (!website.webhookUrl) {
    return {
      dispatched: false,
      status: 'no_webhook',
      message: `No webhook URL configured for ${website.name}. Payment recorded in Payoza.`,
    };
  }

  let targetUrl: URL;
  try {
    targetUrl = await assertWebhookTargetSafe(website.webhookUrl);
  } catch (err) {
    return {
      dispatched: false,
      status: 'failed',
      message:
        err instanceof Error ? err.message : 'Invalid webhook target URL.',
    };
  }

  const deliveryId = `whdlv_${crypto.randomBytes(10).toString('hex')}`;
  const timestampSec = Math.floor(Date.now() / 1000);
  const amountUsd = (params.amountMinor / 100).toFixed(2);

  const payload = {
    event: params.eventType,
    deliveryId,
    timestampUtc: new Date(timestampSec * 1000).toISOString(),
    data: {
      paymentId: params.paymentId,
      transactionId: params.transactionId,
      receiptNumber: params.receiptNumber,
      websiteId: website.websiteId,
      websiteName: website.name,
      orderId: params.orderId,
      orderKind: params.orderKind,
      serviceName: params.serviceName,
      ...(params.subscriptionPlan
        ? { subscriptionPlan: params.subscriptionPlan }
        : {}),
      amountMinor: params.amountMinor,
      amountUsd,
      currency: params.currency,
      customerEmail: params.customerEmail,
      customerAccount: params.customerAccount,
      ...(params.workspaceLabel
        ? { workspaceLabel: params.workspaceLabel }
        : {}),
    },
  };

  const rawBody = JSON.stringify(payload);
  const signatureHeader = signWebhookPayload(
    website.webhookSecret || '',
    timestampSec,
    rawBody
  );

  try {
    const response = await fetch(targetUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Payoza-Webhook-Dispatcher/1.0',
        'X-Payoza-Event': params.eventType,
        'X-Payoza-Delivery': deliveryId,
        'X-Payoza-Timestamp': String(timestampSec),
        'X-Payoza-Signature': signatureHeader,
      },
      body: rawBody,
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    });

    if (response.status >= 200 && response.status < 300) {
      if (params.eventType === 'payment.succeeded') {
        await markDeliverySucceeded(params.paymentId);
      }
      return {
        dispatched: true,
        status: 'delivered',
        httpStatus: response.status,
        deliveryId,
        message: `Activated on ${website.name} (HTTP ${response.status}).`,
      };
    }

    return {
      dispatched: true,
      status: 'failed',
      httpStatus: response.status,
      deliveryId,
      message: `${website.name} webhook returned HTTP ${response.status}.`,
    };
  } catch (err) {
    return {
      dispatched: true,
      status: 'failed',
      deliveryId,
      message:
        err instanceof Error
          ? `Webhook delivery failed: ${err.message}`
          : 'Webhook delivery timed out or failed.',
    };
  }
}
