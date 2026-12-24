import crypto from 'node:crypto';

export function hashUidForAudit(uid) {
  if (!uid) return 'anon';
  return crypto.createHash('sha256').update(String(uid)).digest('hex').slice(0, 12);
}

export function defaultAuditLog(event, fields = {}) {
  console.log(
    JSON.stringify({
      type: 'SECURITY_AUDIT',
      event,
      timestamp: new Date().toISOString(),
      ...fields,
    })
  );
}

export function createAuthMiddleware({ verifyIdToken, config, auditLog = defaultAuditLog }) {
  return async (req, res, next) => {
    const authHeader = String(req.headers.authorization || '');
    const match = authHeader.match(/^Bearer\s+([^\s]+)$/);
    if (!match) {
      res.status(401).json({
        error: 'UNAUTHENTICATED',
        message: '請先登入 Google 帳號。',
      });
      return;
    }

    let decoded;
    try {
      decoded = await verifyIdToken(match[1], true);
    } catch {
      auditLog('auth_failed', {
        requestId: req.requestId,
        reason: 'invalid_or_revoked_token',
      });
      res.status(401).json({
        error: 'INVALID_TOKEN',
        message: '登入憑證無效或已過期，請重新登入。',
      });
      return;
    }

    const email = String(decoded?.email || '').trim().toLowerCase();
    const emailVerified = decoded?.email_verified === true;
    const provider = decoded?.firebase?.sign_in_provider;

    if (!decoded?.uid || !email || !emailVerified || provider !== 'google.com') {
      auditLog('auth_rejected_provider', {
        requestId: req.requestId,
        uidHash: hashUidForAudit(decoded?.uid),
        emailVerified,
        provider: provider || 'unknown',
      });
      res.status(403).json({
        error: 'FORBIDDEN_PROVIDER',
        message: '僅允許已驗證的 Google 帳號登入。',
      });
      return;
    }

    if (!config.allowlist.has(email)) {
      auditLog('allowlist_denied', {
        requestId: req.requestId,
        uidHash: hashUidForAudit(decoded.uid),
      });
      res.status(403).json({
        error: 'NOT_ALLOWLISTED',
        message: '此帳號尚未加入授權白名單，無法存取個人詞庫與 AI 功能。',
      });
      return;
    }

    req.auth = {
      uid: String(decoded.uid),
      email,
    };
    next();
  };
}
