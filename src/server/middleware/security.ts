import type { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import { getServerConfig } from '../config/env.ts';

const config = getServerConfig();

const supabaseOrigin = (() => {
  try {
    return config.supabaseUrl ? new URL(config.supabaseUrl).origin : '';
  } catch {
    return '';
  }
})();

const connectSrc = ["'self'"];
if (supabaseOrigin) {
  connectSrc.push(supabaseOrigin, supabaseOrigin.replace(/^http/, 'ws'));
}

export const securityHeaders = helmet({
  // A strict Content-Security-Policy is only applied in production builds;
  // Vite's dev server (HMR, inline scripts) needs a looser policy.
  contentSecurityPolicy:
    config.nodeEnv === 'production'
      ? {
          useDefaults: false,
          directives: {
            defaultSrc: ["'self'"],
            baseUri: ["'self'"],
            objectSrc: ["'none'"],
            frameAncestors: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", 'data:', 'https:'],
            fontSrc: ["'self'", 'data:', 'https:'],
            connectSrc,
            formAction: ["'self'"],
            upgradeInsecureRequests: [],
          },
        }
      : false,
  // Block the app from being framed by other origins (clickjacking).
  frameguard: { action: 'sameorigin' },
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
});

const PUBLIC_EXTERNAL_CHECKOUT_PATTERNS = [
  /^\/api\/v1\/checkout\/websites$/,
  /^\/api\/v1\/checkout\/requests$/,
  /^\/api\/v1\/checkout\/requests\/chk_[a-zA-Z0-9_]{6,64}$/,
  /^\/api\/v1\/checkout\/requests\/chk_[a-zA-Z0-9_]{6,64}\/verify-otp$/,
];

function isPublicExternalCheckoutRoute(req: Request): boolean {
  return PUBLIC_EXTERNAL_CHECKOUT_PATTERNS.some((re) => re.test(req.path));
}

export function strictCors(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }

  // Credential-less external checkout API endpoints allow browser calls from connected websites
  if (
    isPublicExternalCheckoutRoute(req) &&
    (req.method === 'GET' || req.method === 'POST' || req.method === 'OPTIONS')
  ) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, X-Payoza-Key'
    );
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
    return;
  }

  const allowedOrigins = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);

  if (config.appUrl) {
    try {
      allowedOrigins.add(new URL(config.appUrl).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }

  // In development only, also accept the request's own host so LAN devices
  // (phones, other machines) can reach the dev server. Never trust a
  // client-supplied Host header in production.
  if (config.nodeEnv === 'development') {
    const hostHeader = req.headers['x-forwarded-host'] ?? req.headers.host;
    if (typeof hostHeader === 'string' && hostHeader.length > 0) {
      const cleanHost = hostHeader.split(',')[0].trim();
      allowedOrigins.add(`https://${cleanHost}`);
      allowedOrigins.add(`http://${cleanHost}`);
    }
  }

  if (allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET, POST, PUT, PATCH, DELETE, OPTIONS'
    );
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Requested-With, X-Payoza-Key'
    );
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  next();
}
