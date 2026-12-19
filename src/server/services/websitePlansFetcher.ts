import { assertWebhookTargetSafe } from '../store/connectedWebsiteStore.ts';
import type { WebsitePlan } from '../../types/paynova.ts';

/**
 * Fetches a connected website's *real* plan catalog from the merchant-provided
 * Plans API URL and normalizes it into the shape the Make Payment UI renders.
 *
 * Contract: GET <plansUrl> must return JSON, either
 *   [ { id, name, amountUsd, type?, description?, allowance?, badge? }, ... ]
 * or { "plans": [ ...same objects... ] }.
 * Only `name` and `amountUsd` are required; the rest are optional.
 *
 * The request is SSRF-guarded (public hosts only), timeout-bounded, and does
 * not follow redirects.
 */

const FETCH_TIMEOUT_MS = 7000;
const MAX_RESPONSE_BYTES = 200_000;
const MAX_PLANS = 50;

function sanitizeText(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const cleaned = String(value)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : undefined;
}

function normalizeAmountUsd(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  let numeric: number;
  if (typeof value === 'number') {
    numeric = value;
  } else if (typeof value === 'string') {
    const cleaned = value.replace(/[$\s,]/g, '');
    if (!/^\d+(\.\d{1,4})?$/.test(cleaned)) return null;
    numeric = Number.parseFloat(cleaned);
  } else {
    return null;
  }
  if (!Number.isFinite(numeric) || numeric <= 0 || numeric > 1_000_000) {
    return null;
  }
  return numeric.toFixed(2);
}

function normalizePlan(raw: unknown, index: number): WebsitePlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const name = sanitizeText(
    obj['name'] ?? obj['title'] ?? obj['planName'],
    120
  );
  if (!name) return null;

  const amountUsd = normalizeAmountUsd(
    obj['amountUsd'] ?? obj['amount'] ?? obj['price'] ?? obj['priceUsd']
  );
  if (!amountUsd) return null;

  const id =
    sanitizeText(obj['id'] ?? obj['planId'] ?? obj['sku'], 64) ??
    `plan_${index + 1}`;
  const description = sanitizeText(obj['description'] ?? obj['subtitle'], 400);
  const allowance = sanitizeText(obj['allowance'] ?? obj['details'], 160);
  const badge = sanitizeText(obj['badge'] ?? obj['tag'], 60);
  const type =
    obj['type'] === 'credits' || obj['kind'] === 'credits'
      ? 'credits'
      : 'plan';

  return {
    id,
    name,
    amountUsd,
    type,
    ...(description ? { description } : {}),
    ...(allowance ? { allowance } : {}),
    ...(badge ? { badge } : {}),
  };
}

export async function fetchWebsitePlans(
  plansUrl: string
): Promise<WebsitePlan[]> {
  const safeUrl = await assertWebhookTargetSafe(plansUrl);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(safeUrl.toString(), {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: controller.signal,
      redirect: 'manual',
    });

    if (!response.ok) {
      throw new Error(`Plans endpoint returned HTTP ${response.status}.`);
    }

    const text = await response.text();
    if (text.length > MAX_RESPONSE_BYTES) {
      throw new Error('Plans response is too large.');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('Plans endpoint did not return valid JSON.');
    }

    let rawList: unknown[] | null = null;
    if (Array.isArray(parsed)) {
      rawList = parsed;
    } else if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as { plans?: unknown }).plans)
    ) {
      rawList = (parsed as { plans: unknown[] }).plans;
    }

    if (!rawList) {
      throw new Error(
        'Plans response must be a JSON array or an object with a "plans" array.'
      );
    }

    return rawList
      .slice(0, MAX_PLANS)
      .map((item, index) => normalizePlan(item, index))
      .filter((plan): plan is WebsitePlan => plan !== null);
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Plans endpoint timed out.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
