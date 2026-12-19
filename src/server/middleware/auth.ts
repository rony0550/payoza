import type { Request, Response, NextFunction } from 'express';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import {
  isSupabaseAdminConfigured,
  supabaseAdmin,
} from '../../lib/supabase-admin.ts';

export interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
  token: SupabaseUser;
}

export interface AuthRequest extends Request {
  authUser?: VerifiedAuthUser;
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing bearer token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty bearer token' });
    return;
  }

  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data.user) {
      res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
      return;
    }

    const user = data.user;
    const email = user.email ?? '';
    const emailVerified = Boolean(user.email_confirmed_at);

    // Admin status is decided ONLY by the database (a users.role = 'admin' row
    // or a row in the admins table), mirroring public.is_admin(). Email address
    // is never trusted for privilege, because sign-ups are not email-verified.
    let isAdmin = false;
    if (isSupabaseAdminConfigured) {
      const [profileRes, adminRes] = await Promise.all([
        supabaseAdmin
          .from('users')
          .select('role')
          .eq('uid', user.id)
          .maybeSingle(),
        supabaseAdmin
          .from('admins')
          .select('uid')
          .eq('uid', user.id)
          .maybeSingle(),
      ]);
      isAdmin =
        (profileRes.data as { role?: string } | null)?.role === 'admin' ||
        Boolean(adminRes.data);
    }

    req.authUser = {
      uid: user.id,
      email,
      emailVerified,
      isAdmin,
      token: user,
    };
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
  }
}

export function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  if (!req.authUser.isAdmin) {
    res.status(403).json({ error: 'Forbidden: Administrator access required' });
    return;
  }
  next();
}
