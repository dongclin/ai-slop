import rateLimit from 'express-rate-limit';

export function buildCspHeader(projectId = '') {
  const safeProject =
    typeof projectId === 'string' && /^[a-z0-9-]+$/i.test(projectId.trim())
      ? projectId.trim()
      : '';
  const firebaseOrigin = safeProject ? ` https://${safeProject}.firebaseapp.com` : '';

  return [
    "default-src 'self'",
    `script-src 'self' https://accounts.google.com https://apis.google.com https://www.gstatic.com${firebaseOrigin}`,
    "style-src 'self' 'unsafe-inline' https://accounts.google.com",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://accounts.google.com https://apis.google.com https://www.googleapis.com",
    `frame-src 'self' https://accounts.google.com https://apis.google.com${firebaseOrigin} https://www.youtube-nocookie.com`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

export function createSecurityHeadersMiddleware(config) {
  const csp = buildCspHeader(config?.projectId);
  const isCloudRun = Boolean(process.env.K_SERVICE);

  return (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', csp);
    if (isCloudRun) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  };
}

export function createApiRateLimiter() {
  return rateLimit({
    windowMs: 60_000,
    limit: 120,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: 'RATE_LIMITED',
      message: '請求過於頻繁，請稍候再試。',
    },
  });
}

export function createAutomationRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60_000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: 'RATE_LIMITED',
      message: 'Automation rate limit exceeded.',
    },
  });
}

export function apiErrorMiddleware(err, _req, res, next) {
  if (!err) {
    next();
    return;
  }
  if (err.type === 'entity.too.large' || err.status === 413) {
    res.status(413).json({
      error: 'PAYLOAD_TOO_LARGE',
      message: '傳送內容超過大小上限。',
    });
    return;
  }
  if (err.type === 'entity.parse.failed' || err.status === 400) {
    res.status(400).json({
      error: 'INVALID_JSON',
      message: '請求 JSON 格式錯誤。',
    });
    return;
  }
  res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: '伺服器處理失敗，請稍後再試。',
  });
}
