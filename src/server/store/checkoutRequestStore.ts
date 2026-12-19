import crypto from 'node:crypto';
import { getServerConfig } from '../config/env.ts';
import {
  isSupabaseAdminConfigured,
  supabaseAdmin,
} from '../../lib/supabase-admin.ts';
import {
  findConnectedWebsite,
  verifyApiKeyHash,
} from './connectedWebsiteStore.ts';
import type {
  CheckoutRequestStatus,
  CheckoutRequestSummary,
} from '../../types/paynova.ts';

export interface StoredCheckoutRequest {
  requestId: string;
  websiteId: string;
  websiteName: string;
  websiteDomain: string;
  websiteLogoUrl?: string;
  customerEmail: string;
  amountMinor: number;
  currency: 'USD';
  serviceName: string;
  orderId: string;
  status: CheckoutRequestStatus;
  createdAtUtc: string;
  expiresAtMs: number;
  otpSalt?: string;
  otpHmac?: string;
  otpExpiresAtMs?: number;
  otpAttempts: number;
  authorizedUid?: string;
  paymentId?: string;
  transactionId?: string;
  receiptNumber?: string;
  settledAtUtc?: string;
}

const REQUEST_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const OTP_TTL_MS = 60 * 1000; // 1 minute
const MAX_OTP_ATTEMPTS = 5;
const TABLE = 'checkout_requests';

/**
 * Checkout requests (and their One-Time OTP material) are stored in Supabase so
 * they survive container restarts / redeploys, which is essential because the
 * customer creates a request on the Payoza checkout page and verifies the OTP
 * later. They used to live in an ephemeral JSON file under .paynova-data/.
 */
interface CheckoutRequestRow {
  request_id: string;
  website_id: string;
  website_name: string | null;
  website_domain: string | null;
  website_logo_url: string | null;
  customer_email: string;
  amount_minor: number | string | null;
  currency: string | null;
  service_name: string | null;
  order_id: string | null;
  status: string | null;
  created_at_utc: string | null;
  expires_at_ms: number | string | null;
  otp_salt: string | null;
  otp_hmac: string | null;
  otp_expires_at_ms: number | string | null;
  otp_attempts: number | string | null;
  authorized_uid: string | null;
  payment_id: string | null;
  transaction_id: string | null;
  receipt_number: string | null;
  settled_at_utc: string | null;
}

// In-memory backend used only by the automated test suite (VITEST=true).
const memoryStore = new Map<string, StoredCheckoutRequest>();
let cleanupTimerStarted = false;

function isTestMode(): boolean {
  return process.env['VITEST'] === 'true' || process.env['NODE_ENV'] === 'test';
}

function ensureSupabaseConfigured(): void {
  if (!isSupabaseAdminConfigured) {
    throw new Error(
      'Supabase is not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY). Checkout requests require durable Supabase storage.'
    );
  }
}

function ensureCleanupTimer(): void {
  if (cleanupTimerStarted || isTestMode()) return;
  cleanupTimerStarted = true;
  const timer = setInterval(() => {
    void purgeExpiredOtpsNow().catch(() => undefined);
  }, 15_000);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
}

function toNum(value: unknown): number {
  const n =
    typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''));
  return Number.isFinite(n) ? n : 0;
}

function rowToRecord(row: CheckoutRequestRow): StoredCheckoutRequest {
  return {
    requestId: row.request_id,
    websiteId: row.website_id,
    websiteName: row.website_name ?? '',
    websiteDomain: row.website_domain ?? '',
    ...(row.website_logo_url ? { websiteLogoUrl: row.website_logo_url } : {}),
    customerEmail: row.customer_email,
    amountMinor: toNum(row.amount_minor),
    currency: 'USD',
    serviceName: row.service_name ?? '',
    orderId: row.order_id ?? '',
    status: (row.status ?? 'awaiting_otp') as CheckoutRequestStatus,
    createdAtUtc: row.created_at_utc ?? new Date().toISOString(),
    expiresAtMs: toNum(row.expires_at_ms),
    ...(row.otp_salt ? { otpSalt: row.otp_salt } : {}),
    ...(row.otp_hmac ? { otpHmac: row.otp_hmac } : {}),
    ...(row.otp_expires_at_ms != null
      ? { otpExpiresAtMs: toNum(row.otp_expires_at_ms) }
      : {}),
    otpAttempts: toNum(row.otp_attempts),
    ...(row.authorized_uid ? { authorizedUid: row.authorized_uid } : {}),
    ...(row.payment_id ? { paymentId: row.payment_id } : {}),
    ...(row.transaction_id ? { transactionId: row.transaction_id } : {}),
    ...(row.receipt_number ? { receiptNumber: row.receipt_number } : {}),
    ...(row.settled_at_utc ? { settledAtUtc: row.settled_at_utc } : {}),
  };
}

function recordToRow(record: StoredCheckoutRequest) {
  return {
    request_id: record.requestId,
    website_id: record.websiteId,
    website_name: record.websiteName,
    website_domain: record.websiteDomain,
    website_logo_url: record.websiteLogoUrl ?? null,
    customer_email: record.customerEmail,
    amount_minor: record.amountMinor,
    currency: record.currency,
    service_name: record.serviceName,
    order_id: record.orderId,
    status: record.status,
    created_at_utc: record.createdAtUtc,
    expires_at_ms: record.expiresAtMs,
    otp_salt: record.otpSalt ?? null,
    otp_hmac: record.otpHmac ?? null,
    otp_expires_at_ms: record.otpExpiresAtMs ?? null,
    otp_attempts: record.otpAttempts,
    authorized_uid: record.authorizedUid ?? null,
    payment_id: record.paymentId ?? null,
    transaction_id: record.transactionId ?? null,
    receipt_number: record.receiptNumber ?? null,
    settled_at_utc: record.settledAtUtc ?? null,
  };
}

async function dbSelectOne(
  requestId: string
): Promise<StoredCheckoutRequest | null> {
  ensureSupabaseConfigured();
  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .select('*')
    .eq('request_id', requestId)
    .maybeSingle();
  if (error) {
    throw new Error(`Unable to load checkout request: ${error.message}`);
  }
  return data ? rowToRecord(data as CheckoutRequestRow) : null;
}

async function dbUpsert(record: StoredCheckoutRequest): Promise<void> {
  ensureSupabaseConfigured();
  const { error } = await supabaseAdmin
    .from(TABLE)
    .upsert(recordToRow(record), { onConflict: 'request_id' });
  if (error) {
    throw new Error(`Unable to save checkout request: ${error.message}`);
  }
}

async function dbDelete(requestId: string): Promise<boolean> {
  ensureSupabaseConfigured();
  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .delete()
    .eq('request_id', requestId)
    .select('request_id');
  if (error) {
    throw new Error(`Unable to delete checkout request: ${error.message}`);
  }
  return Array.isArray(data) && data.length > 0;
}

// Backend-agnostic accessors: Supabase in real deployments, in-memory in tests.
async function loadRecord(
  requestId: string
): Promise<StoredCheckoutRequest | null> {
  if (isTestMode()) return memoryStore.get(requestId) ?? null;
  return dbSelectOne(requestId);
}

async function saveRecord(record: StoredCheckoutRequest): Promise<void> {
  if (isTestMode()) {
    memoryStore.set(record.requestId, record);
    return;
  }
  await dbUpsert(record);
}

async function removeRecord(requestId: string): Promise<boolean> {
  if (isTestMode()) return memoryStore.delete(requestId);
  return dbDelete(requestId);
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, 1);
  return `${visible}***@${domain}`;
}

function computeOtpHmac(
  requestId: string,
  otpCode: string,
  salt: string
): string {
  const { authSecret } = getServerConfig();
  return crypto
    .createHmac('sha256', authSecret)
    .update(`${requestId}:${otpCode}:${salt}`)
    .digest('hex');
}

/** Wipe expired 1-minute OTP material from a record. Returns true if changed. */
function clearExpiredOtp(
  record: StoredCheckoutRequest,
  now = Date.now()
): boolean {
  if (
    record.status === 'otp_generated' &&
    typeof record.otpExpiresAtMs === 'number' &&
    now > record.otpExpiresAtMs
  ) {
    delete record.otpSalt;
    delete record.otpHmac;
    delete record.otpExpiresAtMs;
    record.status = 'awaiting_otp';
    return true;
  }
  return false;
}

/** Unsettled requests are removed once their overall 15-minute TTL expires. */
function isRequestExpired(
  record: StoredCheckoutRequest,
  now = Date.now()
): boolean {
  return record.status !== 'settled' && now > record.expiresAtMs;
}

export async function purgeExpiredOtpsNow(now = Date.now()): Promise<number> {
  if (isTestMode()) {
    let mutatedCount = 0;
    for (const record of Array.from(memoryStore.values())) {
      let changed = false;
      if (clearExpiredOtp(record, now)) changed = true;
      if (isRequestExpired(record, now)) {
        memoryStore.delete(record.requestId);
        changed = true;
      }
      if (changed) mutatedCount += 1;
    }
    return mutatedCount;
  }

  ensureSupabaseConfigured();
  let mutatedCount = 0;

  const cleared = await supabaseAdmin
    .from(TABLE)
    .update(
      {
        otp_salt: null,
        otp_hmac: null,
        otp_expires_at_ms: null,
        status: 'awaiting_otp',
      },
      { count: 'exact' }
    )
    .eq('status', 'otp_generated')
    .lt('otp_expires_at_ms', now);
  if (cleared.error) {
    throw new Error(`Unable to purge expired OTPs: ${cleared.error.message}`);
  }
  mutatedCount += cleared.count ?? 0;

  const deleted = await supabaseAdmin
    .from(TABLE)
    .delete({ count: 'exact' })
    .neq('status', 'settled')
    .lt('expires_at_ms', now);
  if (deleted.error) {
    throw new Error(
      `Unable to purge expired checkout requests: ${deleted.error.message}`
    );
  }
  mutatedCount += deleted.count ?? 0;

  return mutatedCount;
}

function toSummary(
  record: StoredCheckoutRequest,
  maskCustomerEmail = false
): CheckoutRequestSummary {
  return {
    requestId: record.requestId,
    websiteId: record.websiteId,
    websiteName: record.websiteName,
    websiteDomain: record.websiteDomain,
    ...(record.websiteLogoUrl ? { websiteLogoUrl: record.websiteLogoUrl } : {}),
    customerEmail: maskCustomerEmail
      ? maskEmail(record.customerEmail)
      : record.customerEmail,
    amountMinor: record.amountMinor,
    currency: 'USD',
    serviceName: record.serviceName,
    orderId: record.orderId,
    status: record.status,
    createdAtUtc: record.createdAtUtc,
    expiresAtUtc: new Date(record.expiresAtMs).toISOString(),
    ...(record.otpExpiresAtMs
      ? { otpExpiresAtUtc: new Date(record.otpExpiresAtMs).toISOString() }
      : {}),
    ...(record.paymentId ? { paymentId: record.paymentId } : {}),
    ...(record.transactionId ? { transactionId: record.transactionId } : {}),
    ...(record.receiptNumber ? { receiptNumber: record.receiptNumber } : {}),
    ...(record.settledAtUtc ? { settledAtUtc: record.settledAtUtc } : {}),
  };
}

export async function createCheckoutRequest(input: {
  websiteId: string;
  customerEmail: string;
  amountMinor: number;
  serviceName?: string;
  orderId?: string;
  apiKey?: string;
  authorizedUid?: string;
}): Promise<CheckoutRequestSummary> {
  ensureCleanupTimer();
  const website = await findConnectedWebsite(input.websiteId);
  if (!website) {
    throw new Error('Unknown or unauthorized website.');
  }
  if (website.requireApiKey) {
    if (
      !input.apiKey ||
      !website.apiKeyHash ||
      !verifyApiKeyHash(input.apiKey, website.apiKeyHash)
    ) {
      throw new Error('Invalid or missing X-Payoza-Key for this website.');
    }
  }
  if (!Number.isInteger(input.amountMinor) || input.amountMinor < 50 || input.amountMinor > 1_000_000) {
    throw new Error('Amount must be between $0.50 USD and $10,000.00 USD.');
  }

  const now = Date.now();
  const requestId = `chk_${now}_${crypto.randomBytes(6).toString('hex')}`;
  const orderId =
    input.orderId?.trim().slice(0, 128) ||
    `ORD-${now.toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const serviceName =
    input.serviceName?.trim().slice(0, 160) || website.defaultServiceName;

  const record: StoredCheckoutRequest = {
    requestId,
    websiteId: website.websiteId,
    websiteName: website.name,
    websiteDomain: website.domain,
    ...(website.logoUrl ? { websiteLogoUrl: website.logoUrl } : {}),
    customerEmail: normalizeEmail(input.customerEmail),
    amountMinor: input.amountMinor,
    currency: 'USD',
    serviceName,
    orderId,
    status: 'awaiting_otp',
    createdAtUtc: new Date(now).toISOString(),
    expiresAtMs: now + REQUEST_TTL_MS,
    otpAttempts: 0,
    ...(input.authorizedUid ? { authorizedUid: input.authorizedUid } : {}),
  };

  await saveRecord(record);
  return toSummary(record, true);
}

export async function getPublicCheckoutRequest(
  requestId: string
): Promise<CheckoutRequestSummary | null> {
  ensureCleanupTimer();
  await purgeExpiredOtpsNow();
  const record = await loadRecord(requestId);
  if (!record) return null;
  return toSummary(record, true);
}

/**
 * Internal accessor used by the server-side settlement service: returns the
 * raw stored record (including the bound authorizedUid) for a request that has
 * already passed OTP verification. Never expose this to HTTP responses.
 */
export async function getCheckoutRequestRecord(
  requestId: string
): Promise<StoredCheckoutRequest | null> {
  ensureCleanupTimer();
  return loadRecord(requestId);
}

/**
 * Ownership rule (email addresses are NOT verified, so they must never be the
 * sole authority): a request belongs to a user when it has been explicitly
 * claimed by their uid. Only still-unclaimed requests fall back to an email
 * match so a customer can discover a freshly created request.
 */
export function resolveRequestOwnership(
  record: StoredCheckoutRequest,
  input: { uid: string; customerEmail: string }
): boolean {
  if (record.authorizedUid) {
    return record.authorizedUid === input.uid;
  }
  return record.customerEmail === normalizeEmail(input.customerEmail);
}

export async function listCustomerCheckoutRequests(input: {
  uid: string;
  customerEmail: string;
}): Promise<CheckoutRequestSummary[]> {
  ensureCleanupTimer();
  await purgeExpiredOtpsNow();

  const items: StoredCheckoutRequest[] = [];
  if (isTestMode()) {
    for (const record of memoryStore.values()) {
      if (resolveRequestOwnership(record, input)) {
        items.push(record);
      }
    }
  } else {
    const merged = new Map<string, StoredCheckoutRequest>();
    const claimed = await supabaseAdmin
      .from(TABLE)
      .select('*')
      .eq('authorized_uid', input.uid)
      .order('created_at_utc', { ascending: false })
      .limit(25);
    if (claimed.error) {
      throw new Error(`Unable to list checkout requests: ${claimed.error.message}`);
    }
    for (const row of claimed.data ?? []) {
      const record = rowToRecord(row as CheckoutRequestRow);
      merged.set(record.requestId, record);
    }
    const unclaimed = await supabaseAdmin
      .from(TABLE)
      .select('*')
      .is('authorized_uid', null)
      .eq('customer_email', normalizeEmail(input.customerEmail))
      .order('created_at_utc', { ascending: false })
      .limit(25);
    if (unclaimed.error) {
      throw new Error(`Unable to list checkout requests: ${unclaimed.error.message}`);
    }
    for (const row of unclaimed.data ?? []) {
      const record = rowToRecord(row as CheckoutRequestRow);
      merged.set(record.requestId, record);
    }
    items.push(...merged.values());
  }

  items.sort((a, b) => b.createdAtUtc.localeCompare(a.createdAtUtc));
  return items.slice(0, 25).map((r) => toSummary(r, false));
}

export async function generateOneTimeOtpForRequest(input: {
  requestId: string;
  customerEmail: string;
  uid: string;
}): Promise<{
  otpCode: string;
  otpExpiresAtUtc: string;
  request: CheckoutRequestSummary;
}> {
  ensureCleanupTimer();
  await purgeExpiredOtpsNow();
  const record = await loadRecord(input.requestId);
  if (!record) {
    throw new Error('Checkout request not found or expired.');
  }
  if (
    !resolveRequestOwnership(record, {
      uid: input.uid,
      customerEmail: input.customerEmail,
    })
  ) {
    throw new Error('Forbidden: This request does not belong to your account.');
  }
  if (record.status === 'expired' || record.status === 'locked') {
    throw new Error(`Request is ${record.status} and cannot generate an OTP.`);
  }
  if (record.status === 'otp_verified' || record.status === 'settled') {
    throw new Error('This transaction request has already been authorized.');
  }

  const otpCode = crypto.randomInt(100000, 1000000).toString();
  const salt = crypto.randomBytes(16).toString('hex');
  const otpHmac = computeOtpHmac(record.requestId, otpCode, salt);
  const otpExpiresAtMs = Date.now() + OTP_TTL_MS;

  record.otpSalt = salt;
  record.otpHmac = otpHmac;
  record.otpExpiresAtMs = otpExpiresAtMs;
  record.otpAttempts = 0;
  record.authorizedUid = input.uid;
  record.status = 'otp_generated';

  await saveRecord(record);
  return {
    otpCode,
    otpExpiresAtUtc: new Date(otpExpiresAtMs).toISOString(),
    request: toSummary(record, false),
  };
}

export async function verifyOtpForCheckoutRequest(input: {
  requestId: string;
  otp: string;
}): Promise<CheckoutRequestSummary> {
  ensureCleanupTimer();
  const record = await loadRecord(input.requestId);
  if (!record) {
    throw new Error('Checkout request not found or expired.');
  }

  const now = Date.now();
  if (clearExpiredOtp(record, now)) {
    await saveRecord(record);
    throw new Error(
      'One-Time OTP expired after 1 minute and was deleted. Click Resend OTP in Payoza.'
    );
  }

  if (isRequestExpired(record, now)) {
    await removeRecord(record.requestId);
    throw new Error('This checkout request has expired and was removed. Please create a new request.');
  }

  if (record.status === 'settled' || record.status === 'otp_verified') {
    throw new Error('This checkout request has already been verified.');
  }
  if (record.status === 'expired') {
    throw new Error('This checkout request has expired. Please create a new request.');
  }
  if (record.status === 'locked') {
    throw new Error('Too many failed OTP attempts. Request locked for security.');
  }
  if (
    record.status !== 'otp_generated' ||
    !record.otpSalt ||
    !record.otpHmac ||
    !record.otpExpiresAtMs
  ) {
    throw new Error(
      'No active One-Time OTP found. Click Resend OTP in Payoza to get a new 1-minute code.'
    );
  }

  const candidateHmac = computeOtpHmac(
    record.requestId,
    input.otp.trim(),
    record.otpSalt
  );
  const expectedBuf = Buffer.from(record.otpHmac, 'hex');
  const candidateBuf = Buffer.from(candidateHmac, 'hex');

  const matches =
    expectedBuf.length === candidateBuf.length &&
    crypto.timingSafeEqual(expectedBuf, candidateBuf);

  if (!matches) {
    record.otpAttempts += 1;
    if (record.otpAttempts >= MAX_OTP_ATTEMPTS) {
      record.status = 'locked';
      delete record.otpSalt;
      delete record.otpHmac;
    }
    await saveRecord(record);
    const remaining = Math.max(0, MAX_OTP_ATTEMPTS - record.otpAttempts);
    throw new Error(
      remaining > 0
        ? `Invalid One-Time OTP. ${remaining} attempt(s) remaining.`
        : 'Maximum OTP attempts exceeded. Request locked.'
    );
  }

  // Strictly single-use: wipe OTP material immediately upon verification
  delete record.otpSalt;
  delete record.otpHmac;
  record.status = 'otp_verified';
  await saveRecord(record);
  return toSummary(record, true);
}

/**
 * Roll a failed instant-settlement back to `awaiting_otp` so the customer can
 * generate a fresh One-Time OTP and retry (e.g. after topping up the wallet)
 * instead of being stranded in a non-retryable `otp_verified` state.
 */
export async function revertCheckoutRequestToAwaitingOtp(
  requestId: string
): Promise<void> {
  ensureCleanupTimer();
  const record = await loadRecord(requestId);
  if (!record || record.status !== 'otp_verified') return;
  record.status = 'awaiting_otp';
  await saveRecord(record);
}

export async function markCheckoutRequestSettled(input: {
  requestId: string;
  uid: string;
  customerEmail: string;
  paymentId: string;
  transactionId: string;
  receiptNumber: string;
}): Promise<CheckoutRequestSummary> {
  ensureCleanupTimer();
  const record = await loadRecord(input.requestId);
  if (!record) {
    throw new Error('Checkout request not found.');
  }
  if (
    !resolveRequestOwnership(record, {
      uid: input.uid,
      customerEmail: input.customerEmail,
    })
  ) {
    throw new Error('Forbidden: This request belongs to another account.');
  }
  if (record.status === 'settled') {
    return toSummary(record, false);
  }
  if (record.status !== 'otp_verified') {
    throw new Error('Cannot mark settled before One-Time OTP verification.');
  }

  record.status = 'settled';
  record.paymentId = input.paymentId;
  record.transactionId = input.transactionId;
  record.receiptNumber = input.receiptNumber;
  record.settledAtUtc = new Date().toISOString();
  await saveRecord(record);
  return toSummary(record, false);
}
