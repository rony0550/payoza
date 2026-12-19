export const DEFAULT_WALLET_BALANCE_MINOR = 100_000; // $1,000.00 USD

/**
 * Formats integer minor units (USD cents) into display USD string without floating-point arithmetic.
 * Example: 15050 -> "$150.50 USD"
 */
export function formatCentsToUSD(minorUnits: number): string {
  const safeInt = Number.isInteger(minorUnits) ? minorUnits : Math.trunc(minorUnits);
  const sign = safeInt < 0 ? '-' : '';
  const abs = Math.abs(safeInt);
  const dollars = Math.floor(abs / 100);
  const cents = abs % 100;
  const formattedDollars = dollars.toLocaleString('en-US');
  const paddedCents = String(cents).padStart(2, '0');
  return `${sign}$${formattedDollars}.${paddedCents} USD`;
}

/**
 * Converts user-entered USD string (e.g. "250.50") strictly into integer cents.
 */
export function parseUSDStringToCents(input: string): number | null {
  const cleaned = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const [wholePart, fracPart = ''] = cleaned.split('.');
  const whole = Number.parseInt(wholePart, 10);
  const frac = Number.parseInt(fracPart.padEnd(2, '0'), 10);
  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(frac)) {
    return null;
  }
  return whole * 100 + frac;
}

export function getDefaultMethodCurrencyAndRate(code: string): {
  payableCurrency: string;
  ratePerUsd: number;
} {
  if (code === 'BKASH_PERSONAL') {
    return { payableCurrency: 'BDT', ratePerUsd: 122 };
  }
  return { payableCurrency: 'USD', ratePerUsd: 1 };
}

export function getEffectiveMethodRate(method: {
  code: string;
  payableCurrency?: string;
  ratePerUsd?: number;
}): { payableCurrency: string; ratePerUsd: number } {
  const defaults = getDefaultMethodCurrencyAndRate(method.code);
  const payableCurrency =
    typeof method.payableCurrency === 'string' &&
    method.payableCurrency.trim().length >= 2
      ? method.payableCurrency.trim().toUpperCase()
      : defaults.payableCurrency;
  const ratePerUsd =
    typeof method.ratePerUsd === 'number' &&
    Number.isFinite(method.ratePerUsd) &&
    method.ratePerUsd > 0
      ? method.ratePerUsd
      : defaults.ratePerUsd;
  return { payableCurrency, ratePerUsd };
}

export function calculatePayableMinor(
  usdMinor: number,
  ratePerUsd: number
): number {
  if (!Number.isFinite(usdMinor) || usdMinor <= 0) return 0;
  if (!Number.isFinite(ratePerUsd) || ratePerUsd <= 0) return usdMinor;
  return Math.round(usdMinor * ratePerUsd);
}

export function formatPayableAmount(
  payableMinor: number,
  currency: string
): string {
  const safeInt = Number.isInteger(payableMinor)
    ? payableMinor
    : Math.trunc(payableMinor);
  const sign = safeInt < 0 ? '-' : '';
  const abs = Math.abs(safeInt);
  const major = Math.floor(abs / 100);
  const frac = abs % 100;
  const formattedMajor = major.toLocaleString('en-US');
  const paddedFrac = String(frac).padStart(2, '0');
  const code = (currency || 'USD').trim().toUpperCase();
  if (code === 'USD') {
    return `${sign}$${formattedMajor}.${paddedFrac} USD`;
  }
  if (code === 'BDT') {
    return `${sign}৳${formattedMajor}.${paddedFrac} BDT`;
  }
  return `${sign}${formattedMajor}.${paddedFrac} ${code}`;
}

export function formatRatePerUsd(
  ratePerUsd: number,
  currency: string
): string {
  const code = (currency || 'USD').trim().toUpperCase();
  if (!Number.isFinite(ratePerUsd) || ratePerUsd <= 0) {
    return `1 USD = 1.00 ${code}`;
  }
  const formatted = Number.isInteger(ratePerUsd)
    ? ratePerUsd.toLocaleString('en-US')
    : ratePerUsd.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 4,
      });
  return `1 USD = ${formatted} ${code}`;
}


export function formatUtcTimestamp(
  value: unknown,
  timeZone?: string
): string {
  if (!value) return '—';
  let date: Date | null = null;
  if (value instanceof Date) {
    date = value;
  } else if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    date = (value as { toDate: () => Date }).toDate();
  } else if (typeof value === 'string') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  }

  if (!date) return '—';

  try {
    return new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone,
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export function generateUniqueId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now()}_${randomPart}`;
}
