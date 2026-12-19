import {
  isSupabaseAdminConfigured,
  supabaseAdmin,
} from '../../lib/supabase-admin.ts';
import {
  getCheckoutRequestRecord,
  markCheckoutRequestSettled,
} from '../store/checkoutRequestStore.ts';
import { dispatchFulfillmentWebhook } from './webhookDispatcher.ts';
import type { WebhookDispatchResult } from '../../types/paynova.ts';

export interface InstantSettlementOutcome {
  /** True when settlement was actually attempted (backend + account available). */
  attempted: boolean;
  settled: boolean;
  paymentId?: string;
  transactionId?: string;
  receiptNumber?: string;
  webhookStatus?: WebhookDispatchResult['status'];
  webhookMessage?: string;
  error?: string;
}

function deriveOrderKind(serviceName: string): 'plan' | 'credits' {
  return /credit/i.test(serviceName) ? 'credits' : 'plan';
}

function readStr(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  return typeof value === 'string' ? value : String(value ?? '');
}

/**
 * Settle a verified One-Time OTP checkout immediately, entirely server-side.
 *
 * Flow (matches the customer's intent — deduct here, activate there):
 *   1. Atomically debit the customer's wallet + create the payment record,
 *      via the service-role RPC `settle_checkout_payment_for_user`.
 *   2. Mark the local checkout request as settled.
 *   3. Fire the signed `payment.succeeded` webhook so the merchant site
 *      activates the order without the customer returning to Payoza.
 *
 * The whole operation is idempotent (keyed on the request) so a client-side
 * fallback settlement cannot double-charge.
 */
export async function settleCheckoutRequestInstant(
  requestId: string
): Promise<InstantSettlementOutcome> {
  const record = await getCheckoutRequestRecord(requestId);
  if (!record) {
    return { attempted: false, settled: false, error: 'Checkout request not found.' };
  }

  if (record.status === 'settled') {
    return {
      attempted: true,
      settled: true,
      paymentId: record.paymentId,
      transactionId: record.transactionId,
      receiptNumber: record.receiptNumber,
    };
  }

  if (record.status !== 'otp_verified') {
    return {
      attempted: false,
      settled: false,
      error: 'Checkout request is not awaiting settlement.',
    };
  }

  const uid = record.authorizedUid;
  if (!uid) {
    return {
      attempted: false,
      settled: false,
      error: 'Checkout request is not bound to a Payoza account.',
    };
  }

  if (!isSupabaseAdminConfigured) {
    return {
      attempted: false,
      settled: false,
      error: 'Settlement backend is not configured.',
    };
  }

  const { data, error } = await supabaseAdmin.rpc(
    'settle_checkout_payment_for_user',
    {
      p_user_id: uid,
      p_website_id: record.websiteId,
      p_order_id: record.orderId,
      p_service_name: record.serviceName,
      p_subscription_plan: null,
      p_amount_minor: record.amountMinor,
      p_idempotency_key: `otpchk_${record.requestId}`,
    }
  );

  if (error) {
    return { attempted: true, settled: false, error: error.message };
  }

  const paymentRow = (Array.isArray(data) ? data[0] : data) as
    | Record<string, unknown>
    | null
    | undefined;
  const paymentId = paymentRow ? readStr(paymentRow, 'payment_id') : '';
  const transactionId = paymentRow ? readStr(paymentRow, 'transaction_id') : '';
  const receiptNumber = paymentRow ? readStr(paymentRow, 'receipt_number') : '';
  if (!paymentId) {
    return {
      attempted: true,
      settled: false,
      error: 'Payment could not be created.',
    };
  }

  await markCheckoutRequestSettled({
    requestId: record.requestId,
    uid,
    customerEmail: record.customerEmail,
    paymentId,
    transactionId,
    receiptNumber,
  });

  const webhook = await dispatchFulfillmentWebhook({
    websiteId: record.websiteId,
    eventType: 'payment.succeeded',
    paymentId,
    transactionId,
    receiptNumber,
    orderId: record.orderId,
    orderKind: deriveOrderKind(record.serviceName),
    serviceName: record.serviceName,
    amountMinor: record.amountMinor,
    currency: record.currency,
    customerEmail: record.customerEmail,
    customerAccount: record.customerEmail,
  });

  return {
    attempted: true,
    settled: true,
    paymentId,
    transactionId,
    receiptNumber,
    webhookStatus: webhook.status,
    webhookMessage: webhook.message,
  };
}
