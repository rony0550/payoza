import { authFetch, handleSupabaseError, supabase } from '../lib/supabase.ts';
import {
  deleteConnectedWebsiteBackend,
  registerConnectedWebsiteBackend,
  updateConnectedWebsiteLogoBackend,
  updateConnectedWebsiteStatusBackend,
  updateConnectedWebsiteWebhookBackend,
} from './checkoutService.ts';
import type {
  ConnectedWebsite,
  ExternalWebsiteSummary,
  NotificationItem,
  PaymentMethodConfig,
  PaymentRecord,
  SystemConfigRecord,
  TopUpRequest,
  WalletLedgerEntry,
} from '../types/paynova.ts';

type Row = Record<string, unknown>;

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

// ---------------------------------------------------------------------------
// Row mappers
// ---------------------------------------------------------------------------
function mapSystemConfigRow(row: Row): SystemConfigRecord {
  return {
    configId: asString(row['config_id'], 'platform'),
    developmentMode: Boolean(row['development_mode']),
    realMoneyEnabled: Boolean(row['real_money_enabled']),
    defaultCurrency: 'USD',
    defaultWalletBalanceMinor: toNumber(row['default_wallet_balance_minor']),
    demoWebsitesSeeded: Boolean(row['demo_websites_seeded']),
    ...(optionalString(row['compliance_notice'])
      ? { complianceNotice: row['compliance_notice'] as string }
      : {}),
    updatedAt: row['updated_at'] ?? null,
  };
}

function mapWebsiteRow(row: Row): ConnectedWebsite {
  return {
    websiteId: asString(row['website_id']),
    name: asString(row['name']),
    domain: asString(row['domain']),
    description: asString(row['description']),
    ...(optionalString(row['logo_url']) ? { logoUrl: row['logo_url'] as string } : {}),
    status: asString(row['status'], 'active') as ConnectedWebsite['status'],
    ...(optionalString(row['webhook_url'])
      ? { webhookUrl: row['webhook_url'] as string }
      : {}),
    ownershipVerified: Boolean(row['ownership_verified']),
    createdAt: row['created_at'] ?? null,
    updatedAt: row['updated_at'] ?? null,
  };
}

function mapPaymentMethodRow(row: Row): PaymentMethodConfig {
  return {
    methodId: asString(row['method_id']),
    code: asString(row['code']),
    displayName: asString(row['display_name']),
    isEnabled: Boolean(row['is_enabled']),
    legalVerified: Boolean(row['legal_verified']),
    minAmountMinor: toNumber(row['min_amount_minor']),
    maxAmountMinor: toNumber(row['max_amount_minor']),
    ...(optionalString(row['payable_currency'])
      ? { payableCurrency: row['payable_currency'] as string }
      : {}),
    ...(row['rate_per_usd'] !== null && row['rate_per_usd'] !== undefined
      ? { ratePerUsd: Number(row['rate_per_usd']) }
      : {}),
    ...(optionalString(row['account_title'])
      ? { accountTitle: row['account_title'] as string }
      : {}),
    ...(optionalString(row['account_number'])
      ? { accountNumber: row['account_number'] as string }
      : {}),
    instructions: asString(row['instructions']),
    updatedAt: row['updated_at'] ?? null,
  };
}

function mapTopUpRow(row: Row): TopUpRequest {
  return {
    requestId: asString(row['request_id']),
    userId: asString(row['user_id']),
    walletId: asString(row['wallet_id']),
    amountMinor: toNumber(row['amount_minor']),
    currency: 'USD',
    paymentMethodCode: asString(row['payment_method_code']),
    senderReference: asString(row['sender_reference']),
    externalTransactionId: asString(row['external_transaction_id']),
    paymentDate: asString(row['payment_date']),
    ...(optionalString(row['payable_currency'])
      ? { payableCurrency: row['payable_currency'] as string }
      : {}),
    ...(row['rate_per_usd'] !== null && row['rate_per_usd'] !== undefined
      ? { ratePerUsd: Number(row['rate_per_usd']) }
      : {}),
    ...(row['payable_amount_minor'] !== null &&
    row['payable_amount_minor'] !== undefined
      ? { payableAmountMinor: toNumber(row['payable_amount_minor']) }
      : {}),
    ...(optionalString(row['proof_url']) ? { proofUrl: row['proof_url'] as string } : {}),
    ...(optionalString(row['note']) ? { note: row['note'] as string } : {}),
    status: asString(row['status'], 'pending') as TopUpRequest['status'],
    ...(optionalString(row['reviewed_by'])
      ? { reviewedBy: row['reviewed_by'] as string }
      : {}),
    ...(optionalString(row['rejection_reason'])
      ? { rejectionReason: row['rejection_reason'] as string }
      : {}),
    createdAt: row['created_at'] ?? null,
    updatedAt: row['updated_at'] ?? null,
  };
}

function mapPaymentRow(row: Row): PaymentRecord {
  return {
    paymentId: asString(row['payment_id']),
    transactionId: asString(row['transaction_id']),
    userId: asString(row['user_id']),
    walletId: asString(row['wallet_id']),
    websiteId: asString(row['website_id']),
    orderId: asString(row['order_id']),
    serviceName: asString(row['service_name']),
    ...(optionalString(row['subscription_plan'])
      ? { subscriptionPlan: row['subscription_plan'] as string }
      : {}),
    amountMinor: toNumber(row['amount_minor']),
    refundedMinor: toNumber(row['refunded_minor']),
    currency: 'USD',
    status: asString(row['status'], 'successful') as PaymentRecord['status'],
    idempotencyKey: asString(row['idempotency_key']),
    receiptNumber: asString(row['receipt_number']),
    createdAt: row['created_at'] ?? null,
    updatedAt: row['updated_at'] ?? null,
  };
}

function mapLedgerRow(row: Row): WalletLedgerEntry {
  return {
    ledgerId: asString(row['ledger_id']),
    walletId: asString(row['wallet_id']),
    userId: asString(row['user_id']),
    transactionId: asString(row['transaction_id']),
    entryType: asString(row['entry_type'], 'credit') as WalletLedgerEntry['entryType'],
    creditMinor: toNumber(row['credit_minor']),
    debitMinor: toNumber(row['debit_minor']),
    currency: 'USD',
    balanceAfterMinor: toNumber(row['balance_after_minor']),
    referenceType: asString(
      row['reference_type'],
      'adjustment'
    ) as WalletLedgerEntry['referenceType'],
    referenceId: asString(row['reference_id']),
    description: asString(row['description']),
    actorId: asString(row['actor_id']),
    createdAt: row['created_at'] ?? null,
  };
}

function mapNotificationRow(row: Row): NotificationItem {
  return {
    notificationId: asString(row['notification_id']),
    userId: asString(row['user_id']),
    eventType: asString(row['event_type']),
    title: asString(row['title']),
    message: asString(row['message']),
    isRead: Boolean(row['is_read']),
    createdAt: row['created_at'] ?? null,
  };
}

// ---------------------------------------------------------------------------
// File uploads
// ---------------------------------------------------------------------------
export async function uploadPaymentProofFile(file: File): Promise<string> {
  const dataBase64 = await readFileAsDataUrl(file);

  const response = await authFetch('/api/v1/uploads/proof', {
    method: 'POST',
    body: JSON.stringify({ dataBase64 }),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof json.error === 'string' ? json.error : 'Proof upload failed.'
    );
  }
  return json.proofUrl as string;
}

export async function uploadWebsiteLogoFile(file: File): Promise<string> {
  const dataBase64 = await readFileAsDataUrl(file);

  const response = await authFetch('/api/v1/uploads/website-logo', {
    method: 'POST',
    body: JSON.stringify({ dataBase64 }),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof json.error === 'string'
        ? json.error
        : 'Website logo upload failed.'
    );
  }
  return json.logoUrl as string;
}

// ---------------------------------------------------------------------------
// Catalog / system config
// ---------------------------------------------------------------------------
export async function ensureDefaultCatalogForAdmin(_adminUid: string): Promise<void> {
  const { error } = await supabase.rpc('ensure_default_catalog_for_admin');
  if (error) {
    handleSupabaseError(error, 'ensure_default_catalog_for_admin', 'payment_methods');
  }
}

export async function fetchSystemConfig(): Promise<SystemConfigRecord | null> {
  const { data, error } = await supabase
    .from('system_config')
    .select('*')
    .eq('config_id', 'platform')
    .maybeSingle();
  if (error) {
    handleSupabaseError(error, 'select system_config', 'system_config/platform');
  }
  return data ? mapSystemConfigRow(data as Row) : null;
}

export async function updateDefaultWalletBalanceAdmin(
  _adminUid: string,
  newDefaultBalanceMinor: number,
  options?: { alsoSetMyWalletBalance?: boolean }
): Promise<void> {
  if (
    !Number.isInteger(newDefaultBalanceMinor) ||
    newDefaultBalanceMinor < 0 ||
    newDefaultBalanceMinor > 100_000_000
  ) {
    throw new Error(
      'Default balance must be between $0.00 and $1,000,000.00 USD.'
    );
  }

  const { error } = await supabase.rpc('update_default_wallet_balance_admin', {
    p_new_default_balance_minor: newDefaultBalanceMinor,
    p_also_set_my_wallet: options?.alsoSetMyWalletBalance ?? false,
  });
  if (error) {
    handleSupabaseError(
      error,
      'update_default_wallet_balance_admin',
      'system_config/platform'
    );
  }
}

// ---------------------------------------------------------------------------
// Websites
// ---------------------------------------------------------------------------
export async function fetchActiveWebsites(): Promise<ConnectedWebsite[]> {
  // Customers read the column-safe view (no webhook_url) — see the
  // `websites_public` view defined in supabase/schema.sql.
  const { data, error } = await supabase
    .from('websites_public')
    .select('*')
    .eq('status', 'active')
    .limit(25);
  if (error) {
    handleSupabaseError(error, 'select websites', 'websites');
  }
  return (data ?? []).map((row) => mapWebsiteRow(row as Row));
}

export async function fetchAllWebsitesAdmin(): Promise<ConnectedWebsite[]> {
  // Full rows (including webhook_url) are only available through the
  // admin-guarded RPC.
  const { data, error } = await supabase.rpc('list_websites_admin');
  if (error) {
    handleSupabaseError(error, 'select websites', 'websites');
  }
  return ((data ?? []) as Row[]).map((row) => mapWebsiteRow(row));
}

export async function setWebsiteStatusAdmin(
  _adminUid: string,
  websiteId: string,
  status: 'active' | 'disabled'
): Promise<void> {
  const { error } = await supabase.rpc('set_website_status_admin', {
    p_website_id: websiteId,
    p_status: status,
  });
  if (error) {
    handleSupabaseError(error, 'set_website_status_admin', `websites/${websiteId}`);
  }
  await updateConnectedWebsiteStatusBackend(websiteId, status);
}

export async function deleteWebsiteAdmin(
  _adminUid: string,
  websiteId: string
): Promise<void> {
  const cleanId = websiteId.trim();
  const { error } = await supabase.rpc('delete_website_admin', {
    p_website_id: cleanId,
  });
  if (error) {
    handleSupabaseError(error, 'delete_website_admin', `websites/${cleanId}`);
  }
  await deleteConnectedWebsiteBackend(cleanId);
}

// ---------------------------------------------------------------------------
// Payment methods
// ---------------------------------------------------------------------------
const PAYMENT_METHOD_SORT_ORDER: Record<string, number> = {
  BKASH_PERSONAL: 1,
  SKRILL_USD: 2,
  NETELLER_USD: 3,
  RIZON_USD: 4,
};

function sortAndFilterPaymentMethods(
  methods: PaymentMethodConfig[]
): PaymentMethodConfig[] {
  return methods
    .filter((m) => m.code !== 'BANK_WIRE_USD' && m.methodId !== 'method_usd_bank_wire')
    .sort(
      (a, b) =>
        (PAYMENT_METHOD_SORT_ORDER[a.code] ?? 99) -
        (PAYMENT_METHOD_SORT_ORDER[b.code] ?? 99)
    );
}

export async function fetchEnabledPaymentMethods(): Promise<PaymentMethodConfig[]> {
  const { data, error } = await supabase
    .from('payment_methods')
    .select('*')
    .eq('is_enabled', true)
    .limit(20);
  if (error) {
    handleSupabaseError(error, 'select payment_methods', 'payment_methods');
  }
  return sortAndFilterPaymentMethods(
    (data ?? []).map((row) => mapPaymentMethodRow(row as Row))
  );
}

export async function fetchAllPaymentMethodsAdmin(): Promise<PaymentMethodConfig[]> {
  const { data, error } = await supabase.from('payment_methods').select('*');
  if (error) {
    handleSupabaseError(error, 'select payment_methods', 'payment_methods');
  }
  return sortAndFilterPaymentMethods(
    (data ?? []).map((row) => mapPaymentMethodRow(row as Row))
  );
}

export async function updatePaymentMethodAdmin(
  _adminUid: string,
  methodId: string,
  updates: {
    displayName?: string;
    accountNumber?: string;
    accountTitle?: string;
    instructions?: string;
    isEnabled?: boolean;
    minAmountMinor?: number;
    maxAmountMinor?: number;
    payableCurrency?: string;
    ratePerUsd?: number;
  }
): Promise<void> {
  const cleanCurrency =
    updates.payableCurrency !== undefined
      ? updates.payableCurrency.trim().toUpperCase()
      : undefined;
  if (cleanCurrency !== undefined && !/^[A-Z0-9]{2,10}$/.test(cleanCurrency)) {
    throw new Error('Currency code must be 2-10 uppercase letters or digits (e.g. BDT, USD).');
  }
  const cleanRate =
    updates.ratePerUsd !== undefined
      ? Math.round(updates.ratePerUsd * 10000) / 10000
      : undefined;
  if (
    cleanRate !== undefined &&
    (!Number.isFinite(cleanRate) || cleanRate <= 0 || cleanRate > 1_000_000)
  ) {
    throw new Error('Exchange rate per $1 USD must be greater than 0 and up to 1,000,000.');
  }

  const payload: Record<string, unknown> = {};
  if (updates.displayName !== undefined) payload['displayName'] = updates.displayName.trim();
  if (updates.accountNumber !== undefined) payload['accountNumber'] = updates.accountNumber.trim();
  if (updates.accountTitle !== undefined) payload['accountTitle'] = updates.accountTitle.trim();
  if (updates.instructions !== undefined) payload['instructions'] = updates.instructions.trim();
  if (updates.isEnabled !== undefined) payload['isEnabled'] = updates.isEnabled;
  if (updates.minAmountMinor !== undefined) payload['minAmountMinor'] = updates.minAmountMinor;
  if (updates.maxAmountMinor !== undefined) payload['maxAmountMinor'] = updates.maxAmountMinor;
  if (cleanCurrency !== undefined) payload['payableCurrency'] = cleanCurrency;
  if (cleanRate !== undefined) payload['ratePerUsd'] = cleanRate;

  const { error } = await supabase.rpc('update_payment_method_admin', {
    p_method_id: methodId,
    p_updates: payload,
  });
  if (error) {
    handleSupabaseError(error, 'update_payment_method_admin', `payment_methods/${methodId}`);
  }
}

export async function createPaymentMethodAdmin(
  _adminUid: string,
  input: {
    code: string;
    displayName: string;
    accountNumber: string;
    accountTitle?: string;
    instructions: string;
    payableCurrency: string;
    ratePerUsd: number;
    minAmountMinor?: number;
    maxAmountMinor?: number;
    isEnabled?: boolean;
  }
): Promise<string> {
  const cleanCode = input.code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  if (cleanCode.length < 2) {
    throw new Error('Payment method code must be at least 2 characters.');
  }
  const cleanDisplayName = input.displayName.trim();
  if (cleanDisplayName.length < 2 || cleanDisplayName.length > 80) {
    throw new Error('Display name must be 2 to 80 characters.');
  }
  const cleanCurrency = input.payableCurrency.trim().toUpperCase();
  if (!/^[A-Z0-9]{2,10}$/.test(cleanCurrency)) {
    throw new Error('Payable currency must be 2 to 10 characters (e.g. BDT, USD).');
  }
  const cleanRate = Math.round(input.ratePerUsd * 10000) / 10000;
  if (!Number.isFinite(cleanRate) || cleanRate <= 0 || cleanRate > 1_000_000) {
    throw new Error('Exchange rate per $1 USD must be greater than 0.');
  }
  const minMinor = input.minAmountMinor ?? 100;
  const maxMinor = input.maxAmountMinor ?? 500_000;
  if (minMinor < 0 || maxMinor < minMinor) {
    throw new Error('Invalid min/max USD limits.');
  }

  const methodId = `method_${cleanCode.toLowerCase()}`.slice(0, 64);

  const { data, error } = await supabase.rpc('create_payment_method_admin', {
    p_method_id: methodId,
    p_code: cleanCode,
    p_display_name: cleanDisplayName,
    p_account_number: input.accountNumber.trim().slice(0, 120),
    p_account_title: (input.accountTitle?.trim() || cleanDisplayName).slice(0, 120),
    p_instructions: input.instructions.trim().slice(0, 1000),
    p_payable_currency: cleanCurrency,
    p_rate_per_usd: cleanRate,
    p_min_amount_minor: minMinor,
    p_max_amount_minor: maxMinor,
    p_is_enabled: input.isEnabled ?? true,
  });
  if (error) {
    handleSupabaseError(error, 'create_payment_method_admin', `payment_methods/${methodId}`);
  }
  return String(data ?? methodId);
}

// ---------------------------------------------------------------------------
// Top-up requests
// ---------------------------------------------------------------------------
export async function submitAddMoneyRequest(
  _uid: string,
  input: {
    amountMinor: number;
    paymentMethodCode: string;
    senderReference: string;
    externalTransactionId: string;
    paymentDate: string;
    payableCurrency?: string;
    ratePerUsd?: number;
    payableAmountMinor?: number;
    proofUrl?: string;
    note?: string;
  }
): Promise<string> {
  const cleanRate =
    typeof input.ratePerUsd === 'number' &&
    Number.isFinite(input.ratePerUsd) &&
    input.ratePerUsd > 0 &&
    input.ratePerUsd <= 1_000_000
      ? Math.round(input.ratePerUsd * 10000) / 10000
      : null;

  const { data, error } = await supabase.rpc('submit_add_money_request', {
    p_amount_minor: input.amountMinor,
    p_payment_method_code: input.paymentMethodCode,
    p_sender_reference: input.senderReference.trim(),
    p_external_transaction_id: input.externalTransactionId.trim(),
    p_payment_date: input.paymentDate.trim(),
    p_payable_currency: input.payableCurrency?.trim() ?? null,
    p_rate_per_usd: cleanRate,
    p_payable_amount_minor:
      typeof input.payableAmountMinor === 'number' &&
      Number.isInteger(input.payableAmountMinor) &&
      input.payableAmountMinor > 0
        ? input.payableAmountMinor
        : null,
    p_proof_url: input.proofUrl?.trim() ?? null,
    p_note: input.note?.trim() ?? null,
  });
  if (error) {
    handleSupabaseError(error, 'submit_add_money_request', 'top_up_requests');
  }
  return String(data ?? '');
}

export async function cancelTopUpRequest(requestId: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_top_up_request', {
    p_request_id: requestId,
  });
  if (error) {
    handleSupabaseError(error, 'cancel_top_up_request', `top_up_requests/${requestId}`);
  }
}

export async function approveTopUpRequestAdmin(
  requestId: string,
  _adminUid: string
): Promise<void> {
  const { error } = await supabase.rpc('approve_top_up_request_admin', {
    p_request_id: requestId,
  });
  if (error) {
    handleSupabaseError(
      error,
      'approve_top_up_request_admin',
      `top_up_requests/${requestId}`
    );
  }
}

export async function rejectTopUpRequestAdmin(
  requestId: string,
  _adminUid: string,
  rejectionReason: string
): Promise<void> {
  const cleanReason = rejectionReason.trim();
  if (cleanReason.length < 3) {
    throw new Error('Provide a clear rejection reason.');
  }
  const { error } = await supabase.rpc('reject_top_up_request_admin', {
    p_request_id: requestId,
    p_reason: cleanReason,
  });
  if (error) {
    handleSupabaseError(
      error,
      'reject_top_up_request_admin',
      `top_up_requests/${requestId}`
    );
  }
}

export async function fetchUserTopUpRequests(
  uid: string
): Promise<TopUpRequest[]> {
  const { data, error } = await supabase
    .from('top_up_requests')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) {
    handleSupabaseError(error, 'select top_up_requests', 'top_up_requests');
  }
  return (data ?? []).map((row) => mapTopUpRow(row as Row));
}

export async function fetchAllTopUpRequestsAdmin(): Promise<TopUpRequest[]> {
  const { data, error } = await supabase
    .from('top_up_requests')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) {
    handleSupabaseError(error, 'select top_up_requests', 'top_up_requests');
  }
  return (data ?? []).map((row) => mapTopUpRow(row as Row));
}

// ---------------------------------------------------------------------------
// Payments / ledger / notifications
// ---------------------------------------------------------------------------
export async function executeCentralPayment(
  _uid: string,
  input: {
    websiteId: string;
    orderId: string;
    serviceName: string;
    subscriptionPlan?: string;
    amountMinor: number;
    idempotencyKey: string;
  }
): Promise<PaymentRecord> {
  const { data, error } = await supabase.rpc('execute_central_payment', {
    p_website_id: input.websiteId,
    p_order_id: input.orderId,
    p_service_name: input.serviceName,
    p_subscription_plan: input.subscriptionPlan ?? null,
    p_amount_minor: input.amountMinor,
    p_idempotency_key: input.idempotencyKey,
  });
  if (error) {
    handleSupabaseError(error, 'execute_central_payment', 'payments');
  }
  const rows = Array.isArray(data) ? data : data ? [data] : [];
  if (rows.length === 0) {
    throw new Error('Payment could not be recorded.');
  }
  return mapPaymentRow(rows[0] as Row);
}

export async function fetchUserPayments(uid: string): Promise<PaymentRecord[]> {
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) {
    handleSupabaseError(error, 'select payments', 'payments');
  }
  return (data ?? []).map((row) => mapPaymentRow(row as Row));
}

export async function fetchUserLedger(
  uid: string
): Promise<WalletLedgerEntry[]> {
  const { data, error } = await supabase
    .from('wallet_ledger')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(40);
  if (error) {
    handleSupabaseError(error, 'select wallet_ledger', 'wallet_ledger');
  }
  return (data ?? []).map((row) => mapLedgerRow(row as Row));
}

export async function fetchUserNotifications(
  uid: string
): Promise<NotificationItem[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', uid)
    .limit(20);
  if (error) {
    handleSupabaseError(error, 'select notifications', 'notifications');
  }
  return (data ?? []).map((row) => mapNotificationRow(row as Row));
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const { error } = await supabase.rpc('mark_notification_read', {
    p_notification_id: notificationId,
  });
  if (error) {
    handleSupabaseError(
      error,
      'mark_notification_read',
      `notifications/${notificationId}`
    );
  }
}

// ---------------------------------------------------------------------------
// External website registry (admin)
// ---------------------------------------------------------------------------
export async function registerExternalWebsiteAdmin(
  _adminUid: string,
  input: {
    websiteId: string;
    name: string;
    domain: string;
    description?: string;
    logoUrl?: string;
    webhookUrl?: string;
    plansUrl?: string;
    defaultServiceName?: string;
    requireApiKey?: boolean;
  }
): Promise<{
  website: ExternalWebsiteSummary;
  apiKey: string;
  webhookSecret: string;
}> {
  const cleanLogoUrl = input.logoUrl?.trim().slice(0, 512) || undefined;
  const cleanWebhookUrl = input.webhookUrl?.trim().slice(0, 512) || undefined;
  const cleanPlansUrl = input.plansUrl?.trim().slice(0, 512) || undefined;
  const backendResult = await registerConnectedWebsiteBackend({
    ...input,
    logoUrl: cleanLogoUrl,
    webhookUrl: cleanWebhookUrl,
    plansUrl: cleanPlansUrl,
  });
  const { website } = backendResult;

  const { error } = await supabase.rpc('register_external_website_admin', {
    p_website_id: website.websiteId,
    p_name: website.name,
    p_domain: website.domain,
    p_description: website.description,
    p_logo_url: website.logoUrl ?? cleanLogoUrl ?? null,
    p_webhook_url: website.webhookUrl ?? cleanWebhookUrl ?? null,
  });
  if (error) {
    handleSupabaseError(
      error,
      'register_external_website_admin',
      `websites/${website.websiteId}`
    );
  }

  return backendResult;
}

export async function updateWebsiteWebhookAdmin(
  _adminUid: string,
  websiteId: string,
  webhookUrl: string
): Promise<ExternalWebsiteSummary> {
  const cleanWebhook = webhookUrl.trim().slice(0, 512);
  const updatedBackend = await updateConnectedWebsiteWebhookBackend(
    websiteId,
    cleanWebhook
  );

  const { error } = await supabase.rpc('update_website_webhook_admin', {
    p_website_id: websiteId,
    p_webhook_url: updatedBackend.webhookUrl ?? '',
  });
  if (error) {
    handleSupabaseError(error, 'update_website_webhook_admin', `websites/${websiteId}`);
  }

  return updatedBackend;
}

export async function updateWebsiteLogoAdmin(
  _adminUid: string,
  websiteId: string,
  logoUrl: string
): Promise<void> {
  const cleanLogo = logoUrl.trim().slice(0, 512);
  if (
    cleanLogo &&
    !cleanLogo.startsWith('/api/v1/uploads/website-logo/') &&
    !cleanLogo.startsWith('/assets/') &&
    !/^https?:\/\//i.test(cleanLogo)
  ) {
    throw new Error('Logo URL must start with https://, http://, or be an uploaded logo.');
  }

  const { error } = await supabase.rpc('update_website_logo_admin', {
    p_website_id: websiteId,
    p_logo_url: cleanLogo,
  });
  if (error) {
    handleSupabaseError(error, 'update_website_logo_admin', `websites/${websiteId}`);
  }
  await updateConnectedWebsiteLogoBackend(websiteId, cleanLogo);
}
