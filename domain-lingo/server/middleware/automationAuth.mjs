import crypto from 'node:crypto';
import { isAutomationConfigured } from '../services/config.mjs';
import { hashUidForAudit } from '../services/validators.mjs';

function sha256Digest(value) {
  return crypto.createHash('sha256').update(String(value)).digest();
}

export function createAutomationAuthMiddleware({ config, auditLog }) {
  return (req, res, next) => {
    const configuredKey = String(config?.automationApiKey ?? '');
    const targetUid = String(config?.automationTargetUid ?? '');

    // Fail-closed: completely hide /api/automation/* unless both a strong key (>=32 chars) and safe target UID are set.
    if (!isAutomationConfigured(config)) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Not found.' });
      return;
    }

    const authHeader = String(req.headers.authorization || '');
    const match = authHeader.match(/^Bearer\s+([^\s]+)$/);
    if (!match) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Missing automation bearer token.',
      });
      return;
    }

    const expected = sha256Digest(configuredKey);
    const provided = sha256Digest(match[1]);
    if (!crypto.timingSafeEqual(expected, provided)) {
      auditLog?.('automation_auth_failed', {
        requestId: req.requestId,
        targetUidHash: hashUidForAudit(targetUid),
      });
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Invalid automation credentials.',
      });
      return;
    }

    req.automation = { targetUid };
    next();
  };
}
