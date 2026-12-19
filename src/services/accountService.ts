import { authFetch, handleSupabaseError, supabase, type AuthUser } from '../lib/supabase.ts';
import type {
  CentralWallet,
  PayNovaUser,
  PlatformHealth,
  ServerVerifiedSession,
  SupportedLanguage,
  SupportedTheme,
  UserPrivateInfo,
  UserSessionRecord,
  WalletStatus,
} from '../types/paynova.ts';

export interface WorkspaceBundle {
  account: PayNovaUser;
  privateInfo: UserPrivateInfo | null;
  wallet: CentralWallet;
  sessions: UserSessionRecord[];
}

export interface AdminManagedUser {
  user: PayNovaUser;
  wallet: CentralWallet | null;
}

type Row = Record<string, unknown>;

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

export function mapUserRow(row: Row): PayNovaUser {
  return {
    uid: asString(row['uid']),
    fullName: asString(row['full_name'], 'Payoza Customer'),
    role: (row['role'] === 'admin' ? 'admin' : 'customer') as PayNovaUser['role'],
    adminTier: asString(row['admin_tier'], 'none') as PayNovaUser['adminTier'],
    accountStatus: (row['account_status'] === 'suspended'
      ? 'suspended'
      : 'active') as PayNovaUser['accountStatus'],
    emailVerified: Boolean(row['email_verified']),
    twoFactorEnabled: Boolean(row['two_factor_enabled']),
    preferredLanguage: (row['preferred_language'] === 'bn'
      ? 'bn'
      : 'en') as PayNovaUser['preferredLanguage'],
    preferredTheme: (row['preferred_theme'] === 'dark'
      ? 'dark'
      : 'light') as PayNovaUser['preferredTheme'],
    timezone: asString(row['timezone'], 'UTC'),
    createdAt: row['created_at'] ?? null,
    updatedAt: row['updated_at'] ?? null,
  };
}

export function mapWalletRow(row: Row): CentralWallet {
  return {
    walletId: asString(row['wallet_id']),
    userId: asString(row['user_id']),
    currency: 'USD',
    availableBalanceMinor: toNumber(row['available_balance_minor']),
    totalAddedMinor: toNumber(row['total_added_minor']),
    totalSpentMinor: toNumber(row['total_spent_minor']),
    status: asString(row['status'], 'active') as WalletStatus,
    createdAt: row['created_at'] ?? null,
    updatedAt: row['updated_at'] ?? null,
  };
}

function mapPrivateInfoRow(row: Row): UserPrivateInfo {
  return {
    uid: asString(row['uid']),
    email: asString(row['email']),
    phone: asString(row['phone']),
    ...(typeof row['avatar_url'] === 'string'
      ? { avatarUrl: row['avatar_url'] }
      : {}),
    ...(row['terms_accepted_at']
      ? { termsAcceptedAt: row['terms_accepted_at'] }
      : {}),
    updatedAt: row['updated_at'] ?? null,
  };
}

function mapSessionRow(row: Row): UserSessionRecord {
  return {
    sessionId: asString(row['session_id']),
    userId: asString(row['user_id']),
    userAgent: asString(row['user_agent']),
    status: (row['status'] === 'revoked' ? 'revoked' : 'active') as
      | 'active'
      | 'revoked',
    createdAt: row['created_at'] ?? null,
  };
}

export async function verifySessionWithServer(): Promise<ServerVerifiedSession> {
  const response = await authFetch('/api/v1/auth/verify', {
    method: 'POST',
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(
      typeof body.error === 'string'
        ? body.error
        : 'Server session verification failed.'
    );
  }
  return response.json();
}

export async function fetchPlatformHealth(): Promise<PlatformHealth> {
  const response = await fetch('/api/health');
  if (!response.ok) {
    throw new Error('Unable to reach Payoza backend health check.');
  }
  return response.json();
}

export async function ensureCustomerAccountAndWallet(
  authUser: AuthUser,
  options?: {
    fullName?: string;
    phone?: string;
    preferredLanguage?: SupportedLanguage;
    preferredTheme?: SupportedTheme;
    acceptTerms?: boolean;
  }
): Promise<void> {
  const tz =
    Intl.DateTimeFormat().resolvedOptions().timeZone?.slice(0, 64) || 'UTC';
  const fullName =
    options?.fullName?.trim() ||
    authUser.displayName?.trim() ||
    authUser.email?.split('@')[0] ||
    'Payoza Customer';

  const { error } = await supabase.rpc('ensure_customer_account_and_wallet', {
    p_full_name: fullName,
    p_email: authUser.email ?? null,
    p_phone: options?.phone ?? null,
    p_accept_terms: options?.acceptTerms ?? false,
    p_preferred_language: options?.preferredLanguage ?? 'en',
    p_preferred_theme: options?.preferredTheme ?? 'light',
    p_timezone: tz,
    p_email_verified: authUser.emailVerified,
    p_avatar_url: authUser.photoURL ?? null,
  });

  if (error) {
    handleSupabaseError(error, 'ensure_customer_account_and_wallet', 'users');
  }
}

export async function recordUserSession(_uid: string): Promise<string> {
  const userAgent =
    typeof navigator !== 'undefined'
      ? navigator.userAgent.slice(0, 280)
      : 'Payoza Web Client';

  const { data, error } = await supabase.rpc('record_user_session', {
    p_user_agent: userAgent,
  });
  if (error) {
    handleSupabaseError(error, 'record_user_session', 'user_sessions');
  }
  return String(data ?? '');
}

export async function revokeUserSession(sessionId: string): Promise<void> {
  const { error } = await supabase.rpc('revoke_user_session', {
    p_session_id: sessionId,
  });
  if (error) {
    handleSupabaseError(error, 'revoke_user_session', 'user_sessions');
  }
}

export async function revokeOtherUserSessions(
  sessionIds: string[]
): Promise<number> {
  if (sessionIds.length === 0) return 0;
  const { data, error } = await supabase.rpc('revoke_other_user_sessions', {
    p_session_ids: sessionIds,
  });
  if (error) {
    handleSupabaseError(error, 'revoke_other_user_sessions', 'user_sessions');
  }
  return toNumber(data);
}

export async function fetchCustomerWorkspace(
  uid: string
): Promise<WorkspaceBundle> {
  const [accountRes, privateRes, walletRes, sessionsRes] = await Promise.all([
    supabase.from('users').select('*').eq('uid', uid).maybeSingle(),
    supabase.from('user_private_info').select('*').eq('uid', uid).maybeSingle(),
    supabase.from('wallets').select('*').eq('user_id', uid).maybeSingle(),
    supabase
      .from('user_sessions')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(10),
  ]);

  if (accountRes.error) {
    handleSupabaseError(accountRes.error, 'select users', `users/${uid}`);
  }
  if (!accountRes.data) {
    throw new Error('Customer account record not found.');
  }
  if (walletRes.error) {
    handleSupabaseError(walletRes.error, 'select wallets', `wallets/${uid}`);
  }
  if (!walletRes.data) {
    throw new Error('Central wallet record not found.');
  }

  const sessions = (sessionsRes.data ?? []).map((row) =>
    mapSessionRow(row as Row)
  );

  return {
    account: mapUserRow(accountRes.data as Row),
    privateInfo: privateRes.data ? mapPrivateInfoRow(privateRes.data as Row) : null,
    wallet: mapWalletRow(walletRes.data as Row),
    sessions,
  };
}

export async function updateCustomerPreferences(
  _uid: string,
  updates: {
    fullName?: string;
    preferredLanguage?: SupportedLanguage;
    preferredTheme?: SupportedTheme;
    timezone?: string;
    phone?: string;
  }
): Promise<void> {
  const { error } = await supabase.rpc('update_customer_preferences', {
    p_full_name: updates.fullName ?? null,
    p_preferred_language: updates.preferredLanguage ?? null,
    p_preferred_theme: updates.preferredTheme ?? null,
    p_timezone: updates.timezone ?? null,
    p_phone: updates.phone ?? null,
  });
  if (error) {
    handleSupabaseError(error, 'update_customer_preferences', 'users');
  }
}

export async function fetchAllUsersAdmin(): Promise<AdminManagedUser[]> {
  const [usersRes, walletsRes] = await Promise.all([
    supabase
      .from('users')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.from('wallets').select('*').limit(200),
  ]);

  if (usersRes.error) {
    handleSupabaseError(usersRes.error, 'select users', 'users');
  }
  if (walletsRes.error) {
    handleSupabaseError(walletsRes.error, 'select wallets', 'wallets');
  }

  const walletsMap = new Map<string, CentralWallet>();
  for (const row of walletsRes.data ?? []) {
    const wallet = mapWalletRow(row as Row);
    walletsMap.set(wallet.userId, wallet);
  }

  return (usersRes.data ?? []).map((row) => {
    const user = mapUserRow(row as Row);
    return { user, wallet: walletsMap.get(user.uid) ?? null };
  });
}

export async function fetchUserPrivateInfoAdmin(
  targetUid: string
): Promise<UserPrivateInfo | null> {
  const { data, error } = await supabase
    .from('user_private_info')
    .select('*')
    .eq('uid', targetUid)
    .maybeSingle();
  if (error) {
    handleSupabaseError(
      error,
      'select user_private_info',
      `user_private_info/${targetUid}`
    );
  }
  return data ? mapPrivateInfoRow(data as Row) : null;
}

export async function updateUserAccountStatusAdmin(
  _adminUid: string,
  targetUid: string,
  newStatus: 'active' | 'suspended'
): Promise<void> {
  const { error } = await supabase.rpc('update_user_account_status_admin', {
    p_target_uid: targetUid,
    p_new_status: newStatus,
  });
  if (error) {
    handleSupabaseError(error, 'update_user_account_status_admin', `users/${targetUid}`);
  }
}

export async function updateUserWalletStatusAdmin(
  _adminUid: string,
  targetUid: string,
  newStatus: WalletStatus
): Promise<void> {
  const { error } = await supabase.rpc('update_user_wallet_status_admin', {
    p_target_uid: targetUid,
    p_new_status: newStatus,
  });
  if (error) {
    handleSupabaseError(error, 'update_user_wallet_status_admin', `wallets/${targetUid}`);
  }
}

export async function adjustUserWalletBalanceAdmin(
  _adminUid: string,
  targetUid: string,
  params: {
    direction: 'credit' | 'debit';
    amountMinor: number;
    reason: string;
  }
): Promise<void> {
  if (
    !Number.isInteger(params.amountMinor) ||
    params.amountMinor <= 0 ||
    params.amountMinor > 100_000_000
  ) {
    throw new Error('Adjustment amount must be greater than $0.00 USD.');
  }

  const { error } = await supabase.rpc('adjust_user_wallet_balance_admin', {
    p_target_uid: targetUid,
    p_direction: params.direction,
    p_amount_minor: params.amountMinor,
    p_reason: params.reason,
  });
  if (error) {
    handleSupabaseError(error, 'adjust_user_wallet_balance_admin', `wallets/${targetUid}`);
  }
}
