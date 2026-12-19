import { Router } from 'express';
import { getServerConfig } from '../config/env.ts';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  const config = getServerConfig();
  res.json({
    ok: true,
    service: 'payoza-core',
    defaultCurrency: 'USD',
    developmentMode: config.mockPaymentMode,
    realMoneyOperationsEnabled: !config.mockPaymentMode && config.legalAuthorizationConfirmed,
    timestampUtc: new Date().toISOString(),
  });
});
