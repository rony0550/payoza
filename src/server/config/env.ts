import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

export interface ServerConfig {
  nodeEnv: 'development' | 'production' | 'test';
  port: number;
  appUrl: string;
  authSecret: string;
  trustProxy: boolean;
  mockPaymentMode: boolean;
  legalAuthorizationConfirmed: boolean;
  bootstrappedAdminEmail: string;
  bootstrappedAdminEmails: string[];
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
}

let cachedConfig: ServerConfig | null = null;
const ephemeralDevSecret = crypto.randomBytes(32).toString('hex');

export function getServerConfig(): ServerConfig {
  if (cachedConfig) return cachedConfig;

  const rawEnv =
    process.env['VITEST'] === 'true'
      ? 'test'
      : (process.env['NODE_ENV'] ?? 'development');
  const nodeEnv =
    rawEnv === 'production' || rawEnv === 'test' ? rawEnv : 'development';

  const port = Number.parseInt(process.env['PORT'] ?? '3000', 10);
  if (Number.isNaN(port) || port <= 0) {
    throw new Error('Invalid PORT configuration.');
  }

  const envAuthSecret = process.env['AUTH_SECRET']?.trim();
  const hasStrongEnvSecret = Boolean(envAuthSecret && envAuthSecret.length >= 32);
  if (nodeEnv === 'production' && !hasStrongEnvSecret) {
    // Fail closed: a persistent, strong secret is required to sign OTP hashes.
    // An ephemeral fallback would silently invalidate every outstanding OTP on
    // each restart and hide a misconfigured deployment.
    throw new Error(
      'AUTH_SECRET must be set to a random string of at least 32 characters in production.'
    );
  }

  const trustProxy = process.env['TRUST_PROXY'] === 'true';
  const mockPaymentMode = process.env['MOCK_PAYMENT_MODE'] === 'true';
  const legalAuthorizationConfirmed =
    process.env['BANGLADESH_BANK_AUTH_CONFIRMED'] !== 'false';

  const supabaseUrl = (process.env['SUPABASE_URL'] ?? '').trim();
  const supabaseAnonKey = (process.env['SUPABASE_ANON_KEY'] ?? '').trim();
  const supabaseServiceRoleKey = (
    process.env['SUPABASE_SERVICE_ROLE_KEY'] ?? ''
  ).trim();

  if (nodeEnv === 'production' && (!supabaseUrl || !supabaseServiceRoleKey)) {
    console.warn(
      '[Payoza] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set. Supabase server features will be unavailable until they are provided.'
    );
  }

  cachedConfig = {
    nodeEnv,
    port,
    appUrl: process.env['APP_URL'] ?? 'http://localhost:3000',
    authSecret: hasStrongEnvSecret ? envAuthSecret! : ephemeralDevSecret,
    trustProxy,
    mockPaymentMode,
    legalAuthorizationConfirmed,
    bootstrappedAdminEmail: 'ronyhossain16253@gmail.com',
    // Reserved administrator addresses. These are NOT used to grant admin
    // privileges any more — admin rights come solely from the database
    // (users.role = 'admin' or the admins table). The list only blocks public
    // sign-up from ever creating an account with one of these emails.
    bootstrappedAdminEmails: [
      'ronyhossain16253@gmail.com',
      'ronyhossain16258@gmail.com',
    ],
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
  };

  return cachedConfig;
}
