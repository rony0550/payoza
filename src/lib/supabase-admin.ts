import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getServerConfig } from '../server/config/env.ts';

/**
 * Server-side Supabase admin client (service role).
 *
 * Configuration is supplied through environment variables — the operator
 * provides the connection manually:
 *   SUPABASE_URL=https://<project-ref>.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
 */
const config = getServerConfig();

export const isSupabaseAdminConfigured = Boolean(
  config.supabaseUrl && config.supabaseServiceRoleKey
);

export const supabaseAdmin: SupabaseClient = createClient(
  config.supabaseUrl || 'http://localhost:54321',
  config.supabaseServiceRoleKey || 'service-role-key',
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);

/**
 * Resolve a Payoza account uid from an email address (case-insensitive).
 *
 * Used to bind incoming checkout requests to the registered user at creation
 * time, so ownership never depends on a (never verified) email address alone.
 * Returns null when the email does not belong to a registered user.
 */
export async function lookupUidByEmail(email: string): Promise<string | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !isSupabaseAdminConfigured) return null;
  const pattern = normalized.replace(/([\\%_])/g, '\\$1');
  const { data } = await supabaseAdmin
    .from('user_private_info')
    .select('uid')
    .ilike('email', pattern)
    .maybeSingle();
  const uid = (data as { uid?: string } | null)?.uid;
  return typeof uid === 'string' && uid.length > 0 ? uid : null;
}
