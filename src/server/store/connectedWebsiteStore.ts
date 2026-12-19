import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import {
  findOwnedWebsiteById,
  OWNED_WEBSITES_CATALOG,
} from '../../lib/ownedWebsites.ts';
import {
  isSupabaseAdminConfigured,
  supabaseAdmin,
} from '../../lib/supabase-admin.ts';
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

const SAFE_WEBSITE_ID_RE = /^[a-zA-Z0-9_-]{3,64}$/;
const TABLE = 'connected_websites';

/**
 * Connected websites are stored in Supabase (table `connected_websites`).
 *
 * They used to live only in a local JSON file under .paynova-data/, which is
 * ephemeral on Render: every restart / redeploy / spin-down wiped them, so a
 * website worked right after being connected and then produced
 * "Unknown or unauthorized website." after some time. Supabase is now the
 * single source of truth so the records survive any container lifecycle.
 */
interface ConnectedWebsiteRow {
  website_id: string;
  name: string;
  domain: string;
  description: string | null;
  logo_url: string | null;
  webhook_url: string | null;
  plans_url: string | null;
  webhook_secret: string | null;
  webhook_secret_prefix: string | null;
  default_service_name: string | null;
  status: string | null;
  require_api_key: boolean | null;
  api_key_prefix: string | null;
  api_key_hash: string | null;
  created_by_uid: string | null;
  created_at_utc: string | null;
}

// In-memory backend used only by the automated test suite (VITEST=true) so the
// unit tests stay hermetic and never hit a real database.
const testWebsites = new Map<string, StoredConnectedWebsite>();

function isTestMode(): boolean {
  return process.env['VITEST'] === 'true' || process.env['NODE_ENV'] === 'test';
}

function ensureSupabaseConfigured(): void {
  if (!isSupabaseAdminConfigured) {
    throw new Error(
      'Supabase is not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY). Connected websites require durable Supabase storage.'
    );
  }
}

function generateWebhookSecret(): { secret: string; prefix: string } {
  const secret = `whsec_payoza_${crypto.randomBytes(24).toString('hex')}`;
  return {
    secret,
    prefix: `${secret.slice(0, 18)}...`,
  };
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

function rowToRecord(row: ConnectedWebsiteRow): StoredConnectedWebsite {
  return {
    websiteId: row.website_id,
    name: row.name,
    domain: row.domain,
    description: row.description ?? '',
    ...(row.logo_url ? { logoUrl: row.logo_url } : {}),
    ...(row.webhook_url ? { webhookUrl: row.webhook_url } : {}),
    ...(row.plans_url ? { plansUrl: row.plans_url } : {}),
    ...(row.webhook_secret ? { webhookSecret: row.webhook_secret } : {}),
    ...(row.webhook_secret_prefix
      ? { webhookSecretPrefix: row.webhook_secret_prefix }
      : {}),
    defaultServiceName: row.default_service_name ?? '',
    status: row.status === 'disabled' ? 'disabled' : 'active',
    requireApiKey: Boolean(row.require_api_key),
    apiKeyPrefix: row.api_key_prefix ?? '',
    apiKeyHash: row.api_key_hash ?? '',
    createdByUid: row.created_by_uid ?? '',
    createdAtUtc: row.created_at_utc ?? new Date().toISOString(),
  };
}

function recordToRow(record: StoredConnectedWebsite) {
  return {
    website_id: record.websiteId,
    name: record.name,
    domain: record.domain,
    description: record.description,
    logo_url: record.logoUrl ?? null,
    webhook_url: record.webhookUrl ?? null,
    plans_url: record.plansUrl ?? null,
    webhook_secret: record.webhookSecret ?? null,
    webhook_secret_prefix: record.webhookSecretPrefix ?? null,
    default_service_name: record.defaultServiceName,
    status: record.status,
    require_api_key: record.requireApiKey,
    api_key_prefix: record.apiKeyPrefix,
    api_key_hash: record.apiKeyHash,
    created_by_uid: record.createdByUid || null,
    created_at_utc: record.createdAtUtc,
  };
}

async function dbSelectAll(): Promise<StoredConnectedWebsite[]> {
  ensureSupabaseConfigured();
  const { data, error } = await supabaseAdmin.from(TABLE).select('*');
  if (error) {
    throw new Error(
      `Unable to load connected websites from Supabase: ${error.message}`
    );
  }
  return (data ?? []).map((row) => rowToRecord(row as ConnectedWebsiteRow));
}

async function dbSelectOne(
  websiteId: string
): Promise<StoredConnectedWebsite | null> {
  ensureSupabaseConfigured();
  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .select('*')
    .eq('website_id', websiteId)
    .maybeSingle();
  if (error) {
    throw new Error(
      `Unable to load connected website from Supabase: ${error.message}`
    );
  }
  return data ? rowToRecord(data as ConnectedWebsiteRow) : null;
}

async function dbUpsert(record: StoredConnectedWebsite): Promise<void> {
  ensureSupabaseConfigured();
  const { error } = await supabaseAdmin
    .from(TABLE)
    .upsert(recordToRow(record), { onConflict: 'website_id' });
  if (error) {
    throw new Error(
      `Unable to save connected website to Supabase: ${error.message}`
    );
  }
}

async function dbDelete(websiteId: string): Promise<boolean> {
  ensureSupabaseConfigured();
  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .delete()
    .eq('website_id', websiteId)
    .select('website_id');
  if (error) {
    throw new Error(
      `Unable to delete connected website from Supabase: ${error.message}`
    );
  }
  return Array.isArray(data) && data.length > 0;
}

// Backend-agnostic accessors: Supabase in real deployments, in-memory in tests.
async function listRecords(): Promise<StoredConnectedWebsite[]> {
  if (isTestMode()) return Array.from(testWebsites.values());
  return dbSelectAll();
}

async function loadRecord(
  websiteId: string
): Promise<StoredConnectedWebsite | null> {
  if (isTestMode()) return testWebsites.get(websiteId) ?? null;
  return dbSelectOne(websiteId);
}

async function saveRecord(record: StoredConnectedWebsite): Promise<void> {
  if (isTestMode()) {
    testWebsites.set(record.websiteId, record);
    return;
  }
  await dbUpsert(record);
}

async function removeRecord(websiteId: string): Promise<boolean> {
  if (isTestMode()) return testWebsites.delete(websiteId);
  return dbDelete(websiteId);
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
  const records = await listRecords();
  const customList = records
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
  const custom = await loadRecord(websiteId.trim());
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
  const custom = await loadRecord(websiteId.trim());
  if (!custom) return null;
  if (!custom.webhookSecret) {
    const wh = generateWebhookSecret();
    custom.webhookSecret = wh.secret;
    custom.webhookSecretPrefix = wh.prefix;
    await saveRecord(custom);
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

  await saveRecord(record);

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
  const record = await loadRecord(websiteId.trim());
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
  await saveRecord(record);
  return toPublicSummary(record, true);
}

export async function setConnectedWebsitePlansUrl(
  websiteId: string,
  plansUrlInput?: string
): Promise<ExternalWebsiteSummary | null> {
  const record = await loadRecord(websiteId.trim());
  if (!record) return null;
  const clean = validatePublicPlansUrl(plansUrlInput);
  if (clean) {
    record.plansUrl = clean;
  } else {
    delete record.plansUrl;
  }
  await saveRecord(record);
  return toPublicSummary(record, true);
}

export async function getConnectedWebsitePlansUrl(
  websiteId: string
): Promise<string | undefined> {
  const record = await loadRecord(websiteId.trim());
  return record?.plansUrl;
}

export async function rotateWebsiteWebhookSecret(
  websiteId: string
): Promise<{ website: ExternalWebsiteSummary; webhookSecret: string } | null> {
  const record = await loadRecord(websiteId.trim());
  if (!record) return null;
  const wh = generateWebhookSecret();
  record.webhookSecret = wh.secret;
  record.webhookSecretPrefix = wh.prefix;
  await saveRecord(record);
  return {
    website: toPublicSummary(record, true),
    webhookSecret: wh.secret,
  };
}

export async function setConnectedWebsiteStatus(
  websiteId: string,
  status: 'active' | 'disabled'
): Promise<ExternalWebsiteSummary | null> {
  const record = await loadRecord(websiteId.trim());
  if (!record) return null;
  record.status = status;
  await saveRecord(record);
  return toPublicSummary(record, true);
}

export async function deleteConnectedWebsite(
  websiteId: string
): Promise<boolean> {
  return removeRecord(websiteId.trim());
}

export async function setConnectedWebsiteLogo(
  websiteId: string,
  logoUrlInput?: string
): Promise<ExternalWebsiteSummary | null> {
  const record = await loadRecord(websiteId.trim());
  if (!record) return null;
  const clean = sanitizeLogoUrl(logoUrlInput);
  if (clean) {
    record.logoUrl = clean;
  } else {
    delete record.logoUrl;
  }
  await saveRecord(record);
  return toPublicSummary(record, true);
}

export async function connectDemoWebsitesInStore(
  createdByUid: string
): Promise<ExternalWebsiteSummary[]> {
  const results: ExternalWebsiteSummary[] = [];
  for (const demo of OWNED_WEBSITES_CATALOG) {
    const existing = await loadRecord(demo.websiteId);
    if (existing) {
      existing.status = 'active';
      existing.name = demo.name;
      existing.domain = demo.domain;
      existing.description = demo.description;
      existing.defaultServiceName = demo.defaultServiceName;
      await saveRecord(existing);
      results.push(toPublicSummary(existing, true));
    } else {
      const created = buildDemoWebsiteRecord(demo, createdByUid);
      await saveRecord(created);
      results.push(toPublicSummary(created, true));
    }
  }
  return results;
}
