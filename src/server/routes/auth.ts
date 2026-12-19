import { Router } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { authRateLimiter } from '../middleware/rateLimit.ts';
import { getServerConfig } from '../config/env.ts';
import {
  isSupabaseAdminConfigured,
  supabaseAdmin,
} from '../../lib/supabase-admin.ts';

export const authRouter = Router();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Creates the account directly through the Supabase admin API with the email
// pre-confirmed. This bypasses the built-in email confirmation flow entirely,
// so no confirmation mail is sent and the auth email rate limit is never hit.
authRouter.post('/register', authRateLimiter, async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const email =
    typeof body['email'] === 'string' ? body['email'].trim().toLowerCase() : '';
  const password = typeof body['password'] === 'string' ? body['password'] : '';
  const fullName =
    typeof body['fullName'] === 'string' ? body['fullName'].trim() : '';

  if (!EMAIL_PATTERN.test(email)) {
    res.status(400).json({ error: 'A valid email address is required.' });
    return;
  }
  // Never let the public sign-up route create an account using a reserved
  // administrator email address (privilege-escalation guard).
  if (getServerConfig().bootstrappedAdminEmails.includes(email)) {
    res.status(403).json({
      error: 'Registration with this email address is not permitted.',
    });
    return;
  }
  if (password.length < 8) {
    res
      .status(400)
      .json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  if (!isSupabaseAdminConfigured) {
    res.status(503).json({
      error:
        'Registration is temporarily unavailable. Supabase admin credentials are not configured on the server.',
    });
    return;
  }

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName || email.split('@')[0] },
  });

  if (error) {
    const message = (error.message ?? '').toLowerCase();
    if (
      message.includes('already') ||
      message.includes('exists') ||
      message.includes('registered')
    ) {
      res.status(409).json({
        error:
          'An account already exists with this email address. Please sign in instead.',
      });
      return;
    }
    res
      .status(400)
      .json({ error: error.message || 'Could not create the account.' });
    return;
  }

  res.status(201).json({ uid: data.user?.id ?? null });
});

authRouter.post(
  '/verify',
  authRateLimiter,
  requireAuth,
  (req: AuthRequest, res) => {
    const user = req.authUser!;
    const config = getServerConfig();

    res.json({
      verified: true,
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      role: user.isAdmin ? 'admin' : 'customer',
      adminTier: user.isAdmin ? 'super_admin' : 'none',
      developmentMode: config.mockPaymentMode,
      verifiedAtUtc: new Date().toISOString(),
    });
  }
);
