import {
  createClient,
  type Session,
  type SupabaseClient,
  type User as SupabaseUser,
} from '@supabase/supabase-js';

/**
 * Payoza browser Supabase client.
 *
 * Configuration is supplied through environment variables (the assistant never
 * hard-codes a connection — the operator provides these manually):
 *   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
 *   VITE_SUPABASE_ANON_KEY=<public-anon-key>
 */
const SUPABASE_URL =
  (import.meta.env['VITE_SUPABASE_URL'] as string | undefined)?.trim() || '';
const SUPABASE_ANON_KEY =
  (import.meta.env['VITE_SUPABASE_ANON_KEY'] as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase: SupabaseClient = createClient(
  SUPABASE_URL || 'http://localhost:54321',
  SUPABASE_ANON_KEY || 'public-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);

// ---------------------------------------------------------------------------
// Normalized auth user shape used across the UI.
// ---------------------------------------------------------------------------
export interface AuthIdentity {
  providerId: string;
  email: string | null;
}

export interface AuthUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  photoURL: string | null;
  providerData: AuthIdentity[];
  createdAt: string | null;
}

export function mapSupabaseUser(
  user: SupabaseUser | null | undefined
): AuthUser | null {
  if (!user) return null;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const pick = (...keys: string[]): string | null => {
    for (const key of keys) {
      const value = meta[key];
      if (typeof value === 'string' && value.trim()) return value;
    }
    return null;
  };

  const displayName =
    pick('full_name', 'display_name', 'name') ||
    (user.email ? user.email.split('@')[0] : null) ||
    'Payoza Customer';
  const photoURL = pick('avatar_url', 'picture');

  const providers: AuthIdentity[] = (user.identities ?? []).map((identity) => ({
    providerId: identity.provider || 'email',
    email: user.email ?? null,
  }));
  if (providers.length === 0) {
    providers.push({ providerId: 'email', email: user.email ?? null });
  }

  return {
    uid: user.id,
    email: user.email ?? null,
    emailVerified: Boolean(user.email_confirmed_at || user.confirmed_at),
    displayName,
    photoURL,
    providerData: providers,
    createdAt: user.created_at ?? null,
  };
}

// ---------------------------------------------------------------------------
// Pending registration profile (persisted so it survives the Google OAuth
// redirect round-trip).
// ---------------------------------------------------------------------------
const PENDING_REGISTRATION_KEY = 'payoza.pendingRegistration';

export interface PendingRegistrationProfile {
  fullName: string;
  phone: string;
  acceptTerms: boolean;
}

export function stashPendingRegistration(
  profile: PendingRegistrationProfile
): void {
  try {
    localStorage.setItem(PENDING_REGISTRATION_KEY, JSON.stringify(profile));
  } catch {
    // Storage may be unavailable (private mode); ignore.
  }
}

export function consumePendingRegistration(): PendingRegistrationProfile | null {
  try {
    const raw = localStorage.getItem(PENDING_REGISTRATION_KEY);
    if (!raw) return null;
    localStorage.removeItem(PENDING_REGISTRATION_KEY);
    const parsed = JSON.parse(raw) as PendingRegistrationProfile;
    if (typeof parsed?.fullName !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Auth helpers exposed to the UI.
// ---------------------------------------------------------------------------
export async function signInWithGoogle(): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo:
        typeof window !== 'undefined'
          ? `${window.location.origin}/auth`
          : undefined,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
}

export async function registerWithEmail(
  email: string,
  password: string,
  fullName: string
): Promise<AuthUser | null> {
  // Account creation goes through our server, which confirms the email address
  // with the Supabase admin API. This avoids the confirmation email entirely,
  // so sign-up is never blocked by the auth email rate limit.
  const response = await fetch('/api/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: email.trim(),
      password,
      fullName: fullName.trim(),
    }),
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(
      payload?.error || 'Could not create your account. Please try again.'
    );
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  return mapSupabaseUser(data.user);
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo:
      typeof window !== 'undefined'
        ? `${window.location.origin}/auth`
        : undefined,
  });
  if (error) throw error;
}

export async function changeAccountPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const { data, error: userError } = await supabase.auth.getUser();
  const user = data.user;
  if (userError || !user?.email) {
    throw new Error('No signed-in email account found.');
  }
  // Re-authenticate by verifying the current password before rotating it.
  const { error: reauthError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  });
  if (reauthError) {
    throw new Error('Current password is incorrect.');
  }
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

export const logOut = (): Promise<{ error: unknown }> =>
  supabase.auth.signOut() as unknown as Promise<{ error: unknown }>;

export async function getAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function getSession(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession();
  return data.session ?? null;
}

export async function authFetch(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Authentication required.');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

// ---------------------------------------------------------------------------
// Error helpers (replaces the former Firestore error handling).
// ---------------------------------------------------------------------------
export interface SupabaseErrorInfo {
  error: string;
  operation: string;
  path: string | null;
  userId: string | null;
  email: string | null;
}

function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object') {
    const obj = error as Record<string, unknown>;
    const message = typeof obj['message'] === 'string' ? obj['message'] : '';
    const parts: string[] = [];
    if (message) parts.push(message);
    if (typeof obj['details'] === 'string' && obj['details']) {
      parts.push(obj['details']);
    }
    if (typeof obj['hint'] === 'string' && obj['hint']) {
      parts.push(`Hint: ${obj['hint']}`);
    }
    if (typeof obj['code'] === 'string' && obj['code']) {
      parts.push(`(code ${obj['code']})`);
    }
    if (parts.length > 0) return parts.join(' ');
    try {
      return JSON.stringify(error);
    } catch {
      return String(error);
    }
  }
  return String(error);
}

export function handleSupabaseError(
  error: unknown,
  operation: string,
  path: string | null
): never {
  const message = extractErrorMessage(error);
  const errInfo: SupabaseErrorInfo = {
    error: message,
    operation,
    path,
    userId: null,
    email: null,
  };
  console.error('Supabase Error:', JSON.stringify(errInfo));
  throw new Error(message);
}
