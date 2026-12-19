import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getServerConfig } from '../config/env.ts';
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

const DATA_DIR = path.resolve(process.cwd(), '.paynova-data');
const STORE_FILE = path.resolve(DATA_DIR, 'checkout-requests.json');

const memoryStore = new Map<string, StoredCheckoutRequest>();
let hydrated = false;
let cleanupTimerStarted = false;

function isTestMode(): boolean {
  return process.env['VITEST'] === 'true' || process.env['NODE_ENV'] === 'test';
}

async function ensureHydrated(): Promise<void> {
  if (!hydrated && !isTestMode()) {
    hydrated = true;
    if (STORE_FILE.startsWith(DATA_DIR + path.sep)) {
      try {
        const raw = await fs.readFile(STORE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as StoredCheckoutRequest[];
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item && typeof item.requestId === 'string') {
              memoryStore.set(item.requestId, item);
            }
          }
        }
      } catch {
        // Store does not exist yet on first boot
      }
    }
  } else {
    hydrated = true;
  }

  if (!cleanupTimerStarted && !isTestMode()) {
    cleanupTimerStarted = true;
    const timer = setInterval(() => {
      void purgeExpiredOtpsNow();
    }, 15_000);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
  }
}

let persistQueue: Promise<void> = Promise.resolve();

async function persistStore(): Promise<void> {
  if (isTestMode()) return;
  if (!STORE_FILE.startsWith(DATA_DIR + path.sep)) return;
  const runWrite = async () => {
    try {
      await fs.mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
      const list = Array.from(memoryStore.values()).slice(-500);
      const tmpFile = `${STORE_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
      await fs.writeFile(tmpFile, JSON.stringify(list, null, 2), {
        mode: 0o600,
      });
      await fs.rename(tmpFile, STORE_FILE);
    } catch (err) {
      console.error('Unable to persist checkout request store:', err);
    }
  };
  persistQueue = persistQueue.then(runWrite, runWrite);
  await persistQueue;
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

function purgeExpiredRecordState(
  record: StoredCheckoutRequest,
  now = Date.now()
): { deletedRequest: boolean; changed: boolean } {
  let changed = false;

  // Delete expired 1-minute OTP material immediately from the database record
  if (
    record.status === 'otp_generated' &&
    typeof record.otpExpiresAtMs === 'number' &&
    now > record.otpExpiresAtMs
  ) {
    delete record.otpSalt;
    delete record.otpHmac;
    delete record.otpExpiresAtMs;
    record.status = 'awaiting_otp';
    changed = true;
  }

  // Delete unsettled requests from the database once their overall TTL expires
  if (record.status !== 'settled' && now > record.expiresAtMs) {
    memoryStore.delete(record.requestId);
    return { deletedRequest: true, changed: true };
  }

  return { deletedRequest: false, changed };
}

export async function purgeExpiredOtpsNow(now = Date.now()): Promise<number> {
  let mutatedCount = 0;
  for (const record of Array.from(memoryStore.values())) {
    const { changed } = purgeExpiredRecordState(record, now);
    if (changed) mutatedCount += 1;
  }
  if (mutatedCount > 0) {
    await persistStore();
  }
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
  await ensureHydrated();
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

  memoryStore.set(requestId, record);
  await persistStore();
  return toSummary(record, true);
}

export async function getPublicCheckoutRequest(
  requestId: string
): Promise<CheckoutRequestSummary | null> {
  await ensureHydrated();
  await purgeExpiredOtpsNow();
  const record = memoryStore.get(requestId);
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
  await ensureHydrated();
  return memoryStore.get(requestId) ?? null;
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
  await ensureHydrated();
  await purgeExpiredOtpsNow();
  const items: StoredCheckoutRequest[] = [];
  for (const record of memoryStore.values()) {
    if (resolveRequestOwnership(record, input)) {
      items.push(record);
    }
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
  await ensureHydrated();
  await purgeExpiredOtpsNow();
  const record = memoryStore.get(input.requestId);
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

  await persistStore();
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
  await ensureHydrated();
  const record = memoryStore.get(input.requestId);
  if (!record) {
    throw new Error('Checkout request not found or expired.');
  }

  const now = Date.now();
  if (
    record.status === 'otp_generated' &&
    typeof record.otpExpiresAtMs === 'number' &&
    now > record.otpExpiresAtMs
  ) {
    delete record.otpSalt;
    delete record.otpHmac;
    delete record.otpExpiresAtMs;
    record.status = 'awaiting_otp';
    await persistStore();
    throw new Error(
      'One-Time OTP expired after 1 minute and was deleted. Click Resend OTP in Payoza.'
    );
  }

  const { deletedRequest } = purgeExpiredRecordState(record, now);
  if (deletedRequest) {
    await persistStore();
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
    await persistStore();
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
  await persistStore();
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
  await ensureHydrated();
  const record = memoryStore.get(requestId);
  if (!record || record.status !== 'otp_verified') return;
  record.status = 'awaiting_otp';
  await persistStore();
}

export async function markCheckoutRequestSettled(input: {
  requestId: string;
  uid: string;
  customerEmail: string;
  paymentId: string;
  transactionId: string;
  receiptNumber: string;
}): Promise<CheckoutRequestSummary> {
  await ensureHydrated();
  const record = memoryStore.get(input.requestId);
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
  await persistStore();
  return toSummary(record, false);
}
