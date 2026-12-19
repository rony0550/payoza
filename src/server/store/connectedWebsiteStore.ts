import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import {
  findOwnedWebsiteById,
  OWNED_WEBSITES_CATALOG,
} from '../../lib/ownedWebsites.ts';
import type { ExternalWebsiteSummary } from '../../types/paynova.ts';

export interface StoredConnectedWebsite {
  websiteId: string;
  name: string;
  domain: string;
  description: string;
  logoUrl?: string;
  webhookUrl?: string;
  plansUrl?: string;
  webhookSecretPrefix?: string;
  webhookSecret?: string;
  defaultServiceName: string;
  status: 'active' | 'disabled';
  requireApiKey: boolean;
  apiKeyPrefix: string;
  apiKeyHash: string;
  createdByUid: string;
  createdAtUtc: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
]);

export function isPrivateOrReservedIp(ipRaw: string): boolean {
  const ip = ipRaw.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  const ver = net.isIP(ip);
  if (ver === 4) {
    const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // private 172.16/12
    if (a === 192 && b === 168) return true; // private 192.168/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64/10
    if (a >= 224) return true; // multicast/reserved
    return false;
  }
  if (ver === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(ip.slice('::ffff:'.length));
    }
    if (/^(fc|fd)[0-9a-f]{2}:/i.test(ip)) return true; // ULA fc00::/7
    if (/^fe[89ab][0-9a-f]:/i.test(ip)) return true; // link-local fe80::/10
    return false;
  }
  return true;
}

export function validatePublicWebhookUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, 512);
  if (!trimmed) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Enter a valid Webhook URL starting with https://');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Webhook URL must use https:// (or http:// for public endpoints).');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Webhook URL cannot include embedded credentials.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Webhook URL cannot target localhost or internal network hosts.');
  }
  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    throw new Error('Webhook URL cannot target private or loopback IP addresses.');
  }
  return parsed.toString();
}

export function validatePublicPlansUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, 512);
  if (!trimmed) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Enter a valid Plans API URL starting with https://');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Plans API URL must use https:// (or http:// for public endpoints).');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Plans API URL cannot include embedded credentials.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Plans API URL cannot target localhost or internal network hosts.');
  }
  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    throw new Error('Plans API URL cannot target private or loopback IP addresses.');
  }
  return parsed.toString();
}

export async function assertWebhookTargetSafe(rawUrl: string): Promise<URL> {
  const safeStr = validatePublicWebhookUrl(rawUrl);
  if (!safeStr) {
    throw new Error('Webhook URL is not configured.');
  }
  const parsed = new URL(safeStr);
  const host = parsed.hostname.toLowerCase();
  if (!net.isIP(host)) {
    const records = await dns.lookup(host, { all: true }).catch(() => []);
    if (records.length === 0) {
      throw new Error(`Could not resolve webhook hostname "${host}".`);
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw new Error('Webhook hostname resolves to a restricted private or loopback IP.');
      }
    }
  }
  return parsed;
}

export function sanitizeLogoUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, 512);
  if (!trimmed) return undefined;
  if (
    trimmed.startsWith('/api/v1/uploads/website-logo/') ||
    trimmed.startsWith('/assets/')
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 512);
    }
    return undefined;
  } catch {
    return undefined;
  }
}

const DATA_DIR = path.resolve(process.cwd(), '.paynova-data');
const STORE_FILE = path.resolve(DATA_DIR, 'connected-websites.json');
const DEMO_SEED_SENTINEL = path.resolve(DATA_DIR, '.demo-websites-seeded');
const SAFE_WEBSITE_ID_RE = /^[a-zA-Z0-9_-]{3,64}$/;

const customWebsites = new Map<string, StoredConnectedWebsite>();
let hydrated = false;

function isTestMode(): boolean {
  return process.env['VITEST'] === 'true' || process.env['NODE_ENV'] === 'test';
}

function generateWebhookSecret(): { secret: string; prefix: string } {
  const secret = `whsec_payoza_${crypto.randomBytes(24).toString('hex')}`;
  return {
    secret,
    prefix: `${secret.slice(0, 18)}...`,
  };
}

function buildDemoWebsiteRecord(
  item: (typeof OWNED_WEBSITES_CATALOG)[number],
  createdByUid: string
): StoredConnectedWebsite {
  const rawKey = `pk_payoza_${crypto.randomBytes(20).toString('hex')}`;
  const wh = generateWebhookSecret();
  return {
    websiteId: item.websiteId,
    name: item.name,
    domain: item.domain,
    description: item.description,
    webhookSecret: wh.secret,
    webhookSecretPrefix: wh.prefix,
    defaultServiceName: item.defaultServiceName,
    status: 'active',
    requireApiKey: false,
    apiKeyPrefix: `${rawKey.slice(0, 16)}...`,
    apiKeyHash: hashApiKey(rawKey),
    createdByUid,
    createdAtUtc: new Date().toISOString(),
  };
}

async function writeDemoSeedSentinel(): Promise<void> {
  if (isTestMode()) return;
  if (!DEMO_SEED_SENTINEL.startsWith(DATA_DIR + path.sep)) return;
  try {
    await fs.mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
    await fs.writeFile(DEMO_SEED_SENTINEL, new Date().toISOString(), {
      mode: 0o600,
    });
  } catch {
    // Best-effort sentinel
  }
}

async function ensureHydrated(): Promise<void> {
  if (hydrated || isTestMode()) {
    hydrated = true;
    return;
  }
  hydrated = true;
  if (!STORE_FILE.startsWith(DATA_DIR + path.sep)) return;
  try {
    const raw = await fs.readFile(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as StoredConnectedWebsite[];
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item.websiteId === 'string') {
          customWebsites.set(item.websiteId, item);
        }
      }
    }
  } catch {
    // Store does not exist yet on first boot
  }
}

let persistQueue: Promise<void> = Promise.resolve();

async function persistStore(): Promise<void> {
  if (isTestMode()) return;
  if (!STORE_FILE.startsWith(DATA_DIR + path.sep)) return;
  const runWrite = async () => {
    try {
      await fs.mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
      const list = Array.from(customWebsites.values());
      const tmpFile = `${STORE_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
      await fs.writeFile(tmpFile, JSON.stringify(list, null, 2), {
        mode: 0o600,
      });
      await fs.rename(tmpFile, STORE_FILE);
    } catch (err) {
      console.error('Unable to persist connected websites store:', err);
    }
  };
  persistQueue = persistQueue.then(runWrite, runWrite);
  await persistQueue;
}

function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

export function verifyApiKeyHash(rawKey: string, expectedHash: string): boolean {
  const actualHash = hashApiKey(rawKey.trim());
  const actualBuf = Buffer.from(actualHash, 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  return (
    actualBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(actualBuf, expectedBuf)
  );
}

function toPublicSummary(
  site: StoredConnectedWebsite,
  includeSensitive = false
): ExternalWebsiteSummary {
  return {
    websiteId: site.websiteId,
    name: site.name,
    domain: site.domain,
    description: site.description,
    ...(site.logoUrl ? { logoUrl: site.logoUrl } : {}),
    // Webhook targets, plans API URLs and secret/key prefixes are only exposed
    // to administrators. The public listing must never reveal them.
    ...(includeSensitive && site.webhookUrl
      ? { webhookUrl: site.webhookUrl }
      : {}),
    ...(includeSensitive && site.plansUrl ? { plansUrl: site.plansUrl } : {}),
    ...(includeSensitive && site.webhookSecretPrefix
      ? { webhookSecretPrefix: site.webhookSecretPrefix }
      : {}),
    ...(includeSensitive ? { apiKeyPrefix: site.apiKeyPrefix } : {}),
    defaultServiceName: site.defaultServiceName,
    status: site.status,
    isCustom: true,
    requireApiKey: site.requireApiKey,
    createdAtUtc: site.createdAtUtc,
  };
}

export async function listAllConnectedWebsites(
  includeDisabled = false,
  includeSensitive = false
): Promise<ExternalWebsiteSummary[]> {
  await ensureHydrated();
  const customList = Array.from(customWebsites.values())
    .filter((w) => (includeDisabled ? true : w.status === 'active'))
    .map((w) => toPublicSummary(w, includeSensitive));

  if (isTestMode()) {
    const builtIn: ExternalWebsiteSummary[] = OWNED_WEBSITES_CATALOG.map((w) => ({
      websiteId: w.websiteId,
      name: w.name,
      domain: w.domain,
      description: w.description,
      defaultServiceName: w.defaultServiceName,
      status: 'active',
      isCustom: false,
      requireApiKey: false,
    }));
    return [...builtIn, ...customList];
  }

  return customList;
}

export async function findConnectedWebsite(websiteId: string): Promise<{
  websiteId: string;
  name: string;
  domain: string;
  description: string;
  logoUrl?: string;
  defaultServiceName: string;
  requireApiKey: boolean;
  apiKeyHash?: string;
} | null> {
  await ensureHydrated();
  const custom = customWebsites.get(websiteId);
  if (custom) {
    if (custom.status !== 'active') {
      return null;
    }
    return {
      websiteId: custom.websiteId,
      name: custom.name,
      domain: custom.domain,
      description: custom.description,
      ...(custom.logoUrl ? { logoUrl: custom.logoUrl } : {}),
      defaultServiceName: custom.defaultServiceName,
      requireApiKey: custom.requireApiKey,
      apiKeyHash: custom.apiKeyHash,
    };
  }
  if (isTestMode()) {
    const builtIn = findOwnedWebsiteById(websiteId);
    if (builtIn) {
      return {
        ...builtIn,
        requireApiKey: false,
      };
    }
  }
  return null;
}

export async function findConnectedWebsiteWithSecrets(websiteId: string): Promise<{
  websiteId: string;
  name: string;
  domain: string;
  status: 'active' | 'disabled';
  webhookUrl?: string;
  webhookSecret?: string;
  webhookSecretPrefix?: string;
} | null> {
  await ensureHydrated();
  const custom = customWebsites.get(websiteId.trim());
  if (!custom) return null;
  if (!custom.webhookSecret) {
    const wh = generateWebhookSecret();
    custom.webhookSecret = wh.secret;
    custom.webhookSecretPrefix = wh.prefix;
    await persistStore();
  }
  return {
    websiteId: custom.websiteId,
    name: custom.name,
    domain: custom.domain,
    status: custom.status,
    webhookUrl: custom.webhookUrl,
    webhookSecret: custom.webhookSecret,
    webhookSecretPrefix: custom.webhookSecretPrefix,
  };
}

export async function registerExternalWebsite(input: {
  websiteId: string;
  name: string;
  domain: string;
  description?: string;
  logoUrl?: string;
  webhookUrl?: string;
  plansUrl?: string;
  defaultServiceName?: string;
  requireApiKey?: boolean;
  createdByUid: string;
}): Promise<{
  website: ExternalWebsiteSummary;
  apiKey: string;
  webhookSecret: string;
}> {
  await ensureHydrated();

  const websiteId = input.websiteId.trim();
  if (!SAFE_WEBSITE_ID_RE.test(websiteId)) {
    throw new Error(
      'Website ID must be 3-64 characters using only letters, numbers, underscores, or hyphens.'
    );
  }

  const name = input.name.trim().slice(0, 120);
  if (name.length < 2) {
    throw new Error('Website name must be at least 2 characters.');
  }

  const rawDomain = input.domain.trim().slice(0, 255);
  if (
    rawDomain.length < 3 ||
    /^(javascript|data|vbscript):/i.test(rawDomain) ||
    /\s/.test(rawDomain)
  ) {
    throw new Error('Enter a valid website domain or https:// origin URL.');
  }

  const cleanWebhookUrl = validatePublicWebhookUrl(input.webhookUrl);
  const cleanPlansUrl = validatePublicPlansUrl(input.plansUrl);

  const defaultServiceName =
    input.defaultServiceName?.trim().slice(0, 160) || `${name} Payment`;
  const description =
    input.description?.trim().slice(0, 400) ||
    `Connected website using Payoza USD Checkout (${rawDomain}).`;

  const rawKey = `pk_payoza_${crypto.randomBytes(20).toString('hex')}`;
  const apiKeyPrefix = `${rawKey.slice(0, 16)}...`;
  const apiKeyHash = hashApiKey(rawKey);
  const wh = generateWebhookSecret();

  const logoUrl = sanitizeLogoUrl(input.logoUrl);

  const record: StoredConnectedWebsite = {
    websiteId,
    name,
    domain: rawDomain,
    description,
    ...(logoUrl ? { logoUrl } : {}),
    ...(cleanWebhookUrl ? { webhookUrl: cleanWebhookUrl } : {}),
    ...(cleanPlansUrl ? { plansUrl: cleanPlansUrl } : {}),
    webhookSecret: wh.secret,
    webhookSecretPrefix: wh.prefix,
    defaultServiceName,
    status: 'active',
    requireApiKey: Boolean(input.requireApiKey),
    apiKeyPrefix,
    apiKeyHash,
    createdByUid: input.createdByUid,
    createdAtUtc: new Date().toISOString(),
  };

  customWebsites.set(websiteId, record);
  await persistStore();

  return {
    website: toPublicSummary(record, true),
    apiKey: rawKey,
    webhookSecret: wh.secret,
  };
}

export async function setConnectedWebsiteWebhook(
  websiteId: string,
  webhookUrlInput?: string
): Promise<ExternalWebsiteSummary | null> {
  await ensureHydrated();
  const record = customWebsites.get(websiteId.trim());
  if (!record) return null;
  const cleanWebhook = validatePublicWebhookUrl(webhookUrlInput);
  if (cleanWebhook) {
    record.webhookUrl = cleanWebhook;
  } else {
    delete record.webhookUrl;
  }
  if (!record.webhookSecret) {
    const wh = generateWebhookSecret();
    record.webhookSecret = wh.secret;
    record.webhookSecretPrefix = wh.prefix;
  }
  await persistStore();
  return toPublicSummary(record, true);
}

export async function setConnectedWebsitePlansUrl(
  websiteId: string,
  plansUrlInput?: string
): Promise<ExternalWebsiteSummary | null> {
  await ensureHydrated();
  const record = customWebsites.get(websiteId.trim());
  if (!record) return null;
  const clean = validatePublicPlansUrl(plansUrlInput);
  if (clean) {
    record.plansUrl = clean;
  } else {
    delete record.plansUrl;
  }
  await persistStore();
  return toPublicSummary(record, true);
}

export async function getConnectedWebsitePlansUrl(
  websiteId: string
): Promise<string | undefined> {
  await ensureHydrated();
  return customWebsites.get(websiteId.trim())?.plansUrl;
}

export async function rotateWebsiteWebhookSecret(
  websiteId: string
): Promise<{ website: ExternalWebsiteSummary; webhookSecret: string } | null> {
  await ensureHydrated();
  const record = customWebsites.get(websiteId.trim());
  if (!record) return null;
  const wh = generateWebhookSecret();
  record.webhookSecret = wh.secret;
  record.webhookSecretPrefix = wh.prefix;
  await persistStore();
  return {
    website: toPublicSummary(record, true),
    webhookSecret: wh.secret,
  };
}

export async function setConnectedWebsiteStatus(
  websiteId: string,
  status: 'active' | 'disabled'
): Promise<ExternalWebsiteSummary | null> {
  await ensureHydrated();
  const record = customWebsites.get(websiteId.trim());
  if (!record) return null;
  record.status = status;
  await persistStore();
  return toPublicSummary(record, true);
}

export async function deleteConnectedWebsite(
  websiteId: string
): Promise<boolean> {
  await ensureHydrated();
  const deleted = customWebsites.delete(websiteId.trim());
  if (deleted) {
    await persistStore();
  }
  return deleted;
}

export async function setConnectedWebsiteLogo(
  websiteId: string,
  logoUrlInput?: string
): Promise<ExternalWebsiteSummary | null> {
  await ensureHydrated();
  const record = customWebsites.get(websiteId.trim());
  if (!record) return null;
  const clean = sanitizeLogoUrl(logoUrlInput);
  if (clean) {
    record.logoUrl = clean;
  } else {
    delete record.logoUrl;
  }
  await persistStore();
  return toPublicSummary(record, true);
}

export async function connectDemoWebsitesInStore(
  createdByUid: string
): Promise<ExternalWebsiteSummary[]> {
  await ensureHydrated();
  const results: ExternalWebsiteSummary[] = [];
  for (const demo of OWNED_WEBSITES_CATALOG) {
    const existing = customWebsites.get(demo.websiteId);
    if (existing) {
      existing.status = 'active';
      existing.name = demo.name;
      existing.domain = demo.domain;
      existing.description = demo.description;
      existing.defaultServiceName = demo.defaultServiceName;
      results.push(toPublicSummary(existing, true));
    } else {
      const created = buildDemoWebsiteRecord(demo, createdByUid);
      customWebsites.set(demo.websiteId, created);
      results.push(toPublicSummary(created, true));
    }
  }
  await persistStore();
  await writeDemoSeedSentinel();
  return results;
}
