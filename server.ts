import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getServerConfig } from './src/server/config/env.ts';
import { securityHeaders, strictCors } from './src/server/middleware/security.ts';
import { apiRateLimiter } from './src/server/middleware/rateLimit.ts';
import { healthRouter } from './src/server/routes/health.ts';
import { authRouter } from './src/server/routes/auth.ts';
import { uploadsRouter } from './src/server/routes/uploads.ts';
import { checkoutRouter } from './src/server/routes/checkout.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function createApp() {
  const config = getServerConfig();
  const app = express();
  const defaultJsonParser = express.json({ limit: '64kb' });
  let httpServer: import('node:http').Server | undefined;

  // Only trust forwarded headers when explicitly enabled (TRUST_PROXY=true).
  // Trusting them blindly lets a client spoof X-Forwarded-For and evade the
  // per-IP rate limiters.
  app.set('trust proxy', config.trustProxy);
  app.use(securityHeaders);
  app.use(strictCors);

  // Skip the 64kb global JSON cap on /api/v1/uploads so its 3mb file parser runs uninterrupted
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/v1/uploads')) {
      next();
      return;
    }
    defaultJsonParser(req, res, next);
  });

  app.use('/api', apiRateLimiter);
  app.use('/api', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/uploads', uploadsRouter);
  app.use('/api/v1/checkout', checkoutRouter);

  // Guard unknown /api routes with clean JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  if (config.nodeEnv === 'development') {
    const { createServer: createViteServer } = await import('vite');
    // Attach Vite's HMR WebSocket to the app's own HTTP server so it shares the
    // app origin/port. Default middleware mode opens a separate 24678 port whose
    // connection breaks when the page is restored from the Back-Forward Cache.
    httpServer = http.createServer(app);
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (config.nodeEnv === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { maxAge: '1h', index: false }));
    app.get('*', (_req, res) => {
      if (!fs.existsSync(indexHtmlPath)) {
        res.status(503).send('Application bundle is not built yet.');
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  }

  // Global sanitized JSON error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const errObj = err as { type?: string; status?: number; message?: string };
    if (errObj?.type === 'entity.too.large' || errObj?.status === 413) {
      res.status(413).json({ error: 'Uploaded payload exceeds the allowed size limit.' });
      return;
    }
    if (err instanceof SyntaxError && errObj?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    console.error('Unhandled server error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error.' });
    }
  });

  return { app, config, httpServer };
}

const isDirectEntry =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === __filename;

if (
  isDirectEntry &&
  process.env['VITEST'] !== 'true' &&
  process.env['NODE_ENV'] !== 'test'
) {
  createApp()
    .then(({ app, config, httpServer }) => {
      const server = httpServer ?? http.createServer(app);
      server.listen(config.port, '0.0.0.0', () => {
        console.log(
          `Payoza server listening on http://0.0.0.0:${config.port}`
        );
      });

      const shutdown = (signal: string) => {
        console.log(`Received ${signal}, shutting down Payoza server gracefully...`);
        server.close(() => {
          process.exit(0);
        });
        setTimeout(() => process.exit(1), 5000).unref();
      };

      process.on('SIGTERM', () => shutdown('SIGTERM'));
      process.on('SIGINT', () => shutdown('SIGINT'));
    })
    .catch((err) => {
      console.error('Payoza server failed to start:', err);
      process.exit(1);
    });
}
