import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { isAutomationConfigured, loadServerConfig } from './services/config.mjs';
import { createAuthMiddleware, defaultAuditLog } from './middleware/auth.mjs';
import { createAutomationAuthMiddleware } from './middleware/automationAuth.mjs';
import {
  apiErrorMiddleware,
  createApiRateLimiter,
  createAutomationRateLimiter,
  createSecurityHeadersMiddleware,
} from './middleware/security.mjs';
import { createAutomationRoutes } from './routes/automationRoutes.mjs';
import { createSourceRoutes } from './routes/sourceRoutes.mjs';
import { createStudyRoutes } from './routes/studyRoutes.mjs';

const PREVIEW_HOST_RE = /^preview---[a-z0-9-]+\.[a-z0-9-]+\.run\.app(?::\d+)?$/i;

/**
 * Zero-Trust Express BFF Composition Root (Thin MVC Wiring):
 * - Middleware: security headers (CSP, X-Frame-Options, HSTS), rate limit, Firebase ID token + allowlist gate
 * - Automation Router (/api/automation): fail-closed Bearer secret + pinned UID for daily inbox pushes
 * - Routes: studyRoutes (/me, /bootstrap, /queue, cards, reviews, bookmarks, preferences), sourceRoutes
 * - Static SPA: serves prebuilt Vite dist/ assets with immutable caching
 */
export function createServerApp({
  db,
  verifyIdToken,
  distDir,
  config = loadServerConfig(),
  auditLog = defaultAuditLog,
  disableRateLimit = false,
  resolveYoutubeTitle,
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

  // Fail-closed Daily Automation Router (separate from Firebase Auth user routes)
  const automationApi = express.Router();
  automationApi.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Vary', 'Authorization');
    if (!isAutomationConfigured(config)) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Not found.' });
      return;
    }
    next();
  });
  if (!disableRateLimit) {
    automationApi.use(createAutomationRateLimiter());
  }
  automationApi.use(express.json({ limit: '64kb' }));
  automationApi.use(createAutomationAuthMiddleware({ config, auditLog }));
  automationApi.use(createAutomationRoutes({ db, config }));
  automationApi.use(apiErrorMiddleware);
  app.use('/api/automation', automationApi);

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

  api.use(createStudyRoutes({ db, config, resolveYoutubeTitle }));
  api.use(createSourceRoutes({ db }));

  api.use(apiErrorMiddleware);
  app.use('/api', api);

  // Static PWA assets (only if distDir provided)
  if (distDir && fs.existsSync(distDir)) {
    // On Cloud Run preview---*.run.app hosts, neutralize SW registration so new Preview builds appear immediately without stale PWA cache.
    app.get('/registerSW.js', (req, res, next) => {
      res.setHeader('Vary', 'Host');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      const rawHost = String(req.headers.host || '').trim();
      if (PREVIEW_HOST_RE.test(rawHost)) {
        res.setHeader('Content-Type', 'application/javascript; charset=UTF-8');
        res.send(
          "if('serviceWorker' in navigator){navigator.serviceWorker.getRegistrations().then(function(rs){rs.forEach(function(r){r.unregister();});});}if('caches' in window){caches.keys().then(function(ks){ks.forEach(function(k){caches.delete(k);});});}"
        );
        return;
      }
      next();
    });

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
            filePath.endsWith('registerSW.js') ||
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
