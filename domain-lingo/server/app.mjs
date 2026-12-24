import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { loadServerConfig } from './services/config.mjs';
import { createAuthMiddleware, defaultAuditLog } from './middleware/auth.mjs';
import {
  apiErrorMiddleware,
  createApiRateLimiter,
  createSecurityHeadersMiddleware,
} from './middleware/security.mjs';
import { createIngestRoutes } from './routes/ingestRoutes.mjs';
import { createSourceRoutes } from './routes/sourceRoutes.mjs';
import { createStudyRoutes } from './routes/studyRoutes.mjs';

/**
 * Zero-Trust Express BFF Composition Root (Thin MVC Wiring):
 * - Middleware: security headers (CSP, X-Frame-Options, HSTS), rate limit, Firebase ID token + allowlist gate
 * - Routes: studyRoutes (/me, /bootstrap, cards, reviews, bookmarks, preferences), sourceRoutes, ingestRoutes
 * - Static SPA: serves prebuilt Vite dist/ assets with immutable caching
 */
export function createServerApp({
  db,
  verifyIdToken,
  getAccessToken,
  distDir,
  config = loadServerConfig(),
  fetchImpl = fetch,
  onMonthlyExceeded,
  auditLog = defaultAuditLog,
  disableRateLimit = false,
}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Global security headers + request ID
  app.use((req, res, next) => {
    req.requestId = crypto.randomUUID().slice(0, 12);
    next();
  });
  app.use(createSecurityHeadersMiddleware(config));

  // Public health check
  app.get('/healthz', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // Zero-Trust API Router
  const api = express.Router();
  api.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Vary', 'Authorization');
    next();
  });

  if (!disableRateLimit) {
    api.use(createApiRateLimiter());
  }

  api.use(express.json({ limit: '64kb' }));
  api.use(createAuthMiddleware({ verifyIdToken, config, auditLog }));

  api.use(createStudyRoutes({ db, config }));
  api.use(createSourceRoutes({ db }));
  api.use(
    createIngestRoutes({
      db,
      config,
      getAccessToken,
      fetchImpl,
      onMonthlyExceeded,
      auditLog,
    })
  );

  api.use(apiErrorMiddleware);
  app.use('/api', api);

  // Static PWA assets (only if distDir provided)
  if (distDir && fs.existsSync(distDir)) {
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        immutable: true,
        maxAge: '1y',
      })
    );

    app.use(
      express.static(distDir, {
        index: false,
        setHeaders(res, filePath) {
          if (
            filePath.endsWith('.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );

    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}
