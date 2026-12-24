/**
 * Architecture, Compliance & Core Boundary Guard Suite
 *
 * High-level purpose:
 * Keep domain-lingo minimal, secure, Zero-PII, and YouTube-policy-compliant as features evolve.
 * Every test below targets a concrete production, security, or legal failure mode:
 *   1. Architecture DAG & Zero-Trust boundary (0 circular imports, no frontend Firestore SDK)
 *   2. Static YouTube compliance & Zero-PII/Secret guard (blocks scraping & credential leaks)
 *   3. Asia/Taipei quota rollover boundaries (Monday 00:00 & month-end UTC+8 transitions)
 *   4. Zero-SSRF URL extraction, safe document IDs, and strict card field allowlist
 *   5. Official YouTube oEmbed metadata lookup (oEmbed-only + 64KB OOM guard)
 *   6. HTTP Security Headers & CSP contract (anti-clickjacking, safe projectId, Cloud Run HSTS)
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  buildCspHeader,
  createSecurityHeadersMiddleware,
} from './middleware/security.mjs';
import { getTaipeiDateKeys } from './services/quota.mjs';
import {
  buildCanonicalYouTubeUrl,
  buildOwnerDocId,
  extractYouTubeVideoId,
  isSafeCardId,
  parseTimestampToSeconds,
  sanitizeCardInput,
} from './services/validators.mjs';
import { fetchYouTubeMetadata } from './services/youtubeIngest.mjs';

const ROOT_DIR = process.cwd();
const CODE_EXTS = new Set(['.ts', '.tsx', '.mjs', '.js']);

function listProductionFiles(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listProductionFiles(full));
    } else if (
      CODE_EXTS.has(path.extname(entry.name)) &&
      !entry.name.includes('.test.')
    ) {
      out.push(full);
    }
  }
  return out;
}

function extractImportSpecifiers(source: string): string[] {
  const specs: string[] = [];
  const re = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(source)) !== null) {
    specs.push(match[1]);
  }
  return specs;
}

function resolveLocalImport(fromFile: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null;
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.mjs`,
    `${base}.js`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
    path.join(base, 'index.mjs'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return c;
    }
  }
  return null;
}

describe('Domain Lingo High-Signal Architecture, Compliance & Boundary Guards', () => {
  /**
   * High-level purpose:
   * Enforce the 0-cycle DAG and Zero-Trust data-plane boundary documented in AGENTS.md.
   * Catches circular imports, reverse route/hook dependencies, or accidental bundling
   * of `firebase/firestore` in the browser client.
   */
  it('1. Enforces 0-cycle import DAG across server/ & src/ and blocks frontend firebase/firestore imports', () => {
    const prodFiles = [
      ...listProductionFiles(path.join(ROOT_DIR, 'server')),
      ...listProductionFiles(path.join(ROOT_DIR, 'src')),
    ];
    const adj = new Map<string, string[]>();

    for (const file of prodFiles) {
      const src = fs.readFileSync(file, 'utf8');
      const specs = extractImportSpecifiers(src);
      const rel = path.relative(ROOT_DIR, file).replace(/\\/g, '/');
      const deps: string[] = [];

      for (const spec of specs) {
        // Zero-Trust rule: frontend MUST never import firebase/firestore
        if (rel.startsWith('src/') && spec.startsWith('firebase/firestore')) {
          throw new Error(`Forbidden frontend Firestore import in ${rel}: ${spec}`);
        }
        const resolved = resolveLocalImport(file, spec);
        if (!resolved) continue;
        deps.push(resolved);
        const resolvedRel = path.relative(ROOT_DIR, resolved).replace(/\\/g, '/');

        // Backend layer rule: routes/ and middleware/ never import app.mjs or sibling routes
        if (rel.startsWith('server/routes/') || rel.startsWith('server/middleware/')) {
          expect(resolvedRel).not.toBe('server/app.mjs');
          if (rel.startsWith('server/routes/')) {
            expect(resolvedRel.startsWith('server/routes/')).toBe(false);
          }
        }
        // Frontend hooks rule: src/app/hooks/* never imports useStudyApp or container
        if (rel.startsWith('src/app/hooks/')) {
          expect(resolvedRel).not.toBe('src/app/useStudyApp.ts');
          expect(resolvedRel).not.toBe('src/app/container.ts');
        }
      }
      adj.set(file, deps);
    }

    // Standard 3-color DFS cycle detection (0=unvisited, 1=visiting, 2=done)
    const color = new Map<string, number>();
    const dfs = (node: string, stack: string[]) => {
      color.set(node, 1);
      for (const next of adj.get(node) ?? []) {
        const state = color.get(next) ?? 0;
        if (state === 1) {
          const cycle = [...stack, path.relative(ROOT_DIR, next)].join(' -> ');
          throw new Error(`Circular dependency detected: ${cycle}`);
        }
        if (state === 0) {
          dfs(next, [...stack, path.relative(ROOT_DIR, next)]);
        }
      }
      color.set(node, 2);
    };

    for (const file of prodFiles) {
      if ((color.get(file) ?? 0) === 0) {
        dfs(file, [path.relative(ROOT_DIR, file)]);
      }
    }
  });

  /**
   * High-level purpose:
   * Prevent YouTube ToS violations, deprecated embed params, hardcoded credentials,
   * or personal PII from sneaking back into production code in a public repo.
   */
  it('2. Blocks YouTube scraping patterns, deprecated embed flags, static API keys, and personal PII in production code', () => {
    const prodFiles = [
      ...listProductionFiles(path.join(ROOT_DIR, 'server')),
      ...listProductionFiles(path.join(ROOT_DIR, 'src')),
    ];

    const forbiddenPatterns: Array<{ label: string; regex: RegExp }> = [
      { label: 'Undocumented YouTube InnerTube API', regex: /youtubei\/v1/i },
      { label: 'Scraped YouTube captionTracks JSON', regex: /captionTracks/ },
      { label: 'Deprecated YouTube modestbranding param', regex: /modestbranding=/i },
      { label: 'Hardcoded legacy Cloud Run host', regex: /domain-english-swipe\.run\.app/i },
      { label: 'Static Google API Key literal', regex: /AIza[0-9A-Za-z_-]{35}/ },
      { label: 'Personal Gmail address (Zero-PII)', regex: /[a-z0-9._%+-]+@gmail\.com/i },
    ];

    for (const file of prodFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(ROOT_DIR, file);
      for (const rule of forbiddenPatterns) {
        expect(rule.regex.test(content), `${rule.label} found in ${rel}`).toBe(false);
      }
    }
  });

  /**
   * High-level purpose:
   * Protect Asia/Taipei (UTC+8) weekly Monday 00:00 and monthly 1st 00:00 quota rollovers.
   * A UTC off-by-one bug would lock users out on Monday mornings or miscount monthly spend.
   */
  it('3. Computes exact Asia/Taipei weekly Monday and monthly rollover keys at midnight boundaries', () => {
    // 2026-12-27 23:59:59 Asia/Taipei (Sunday) == 2026-12-27T15:59:59Z
    const sundayEnd = getTaipeiDateKeys(Date.parse('2026-12-27T15:59:59Z'));
    expect(sundayEnd).toEqual({
      dayKey: '2026-12-27',
      weekKey: 'week-2026-12-21',
      monthKey: '2026-12',
    });

    // 2026-12-28 00:00:00 Asia/Taipei (Monday) == 2026-12-27T16:00:00Z
    const mondayStart = getTaipeiDateKeys(Date.parse('2026-12-27T16:00:00Z'));
    expect(mondayStart).toEqual({
      dayKey: '2026-12-28',
      weekKey: 'week-2026-12-28',
      monthKey: '2026-12',
    });

    // Year + Month rollover: 2027-01-01 00:00:00 Asia/Taipei == 2026-12-31T16:00:00Z
    const newYearTaipei = getTaipeiDateKeys(Date.parse('2026-12-31T16:00:00Z'));
    expect(newYearTaipei).toEqual({
      dayKey: '2027-01-01',
      weekKey: 'week-2026-12-28',
      monthKey: '2027-01',
    });
  });

  /**
   * High-level purpose:
   * Verify server input validators reject SSRF URL tricks, traversal IDs, and
   * unknown/injected fields while normalizing all supported YouTube URL formats.
   */
  it('4. Enforces Zero-SSRF YouTube URL extraction, safe document IDs, and strict card allowlist validation', () => {
    // Valid YouTube URL formats -> exact 11-char ID
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=42')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://m.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://youtube.com/live/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');

    // SSRF & malformed URLs -> strictly rejected (null)
    expect(extractYouTubeVideoId('https://youtube.com@169.254.169.254/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(extractYouTubeVideoId('https://evil-youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(extractYouTubeVideoId('javascript:alert(1)')).toBeNull();

    // Canonical URL + timestamp parser edge cases
    expect(parseTimestampToSeconds('01:02:03')).toBe(3723);
    expect(parseTimestampToSeconds('04:60')).toBe(0); // invalid seconds rejected
    expect(buildCanonicalYouTubeUrl('dQw4w9WgXcQ', '01:30')).toBe('https://youtu.be/dQw4w9WgXcQ?t=90');

    // Document ID traversal & ownerId injection guards
    expect(isSafeCardId('sample-en-01')).toBe(true);
    expect(isSafeCardId('../ingestMonthly')).toBe(false);
    expect(isSafeCardId('other__card')).toBe(false);
    expect(() => buildOwnerDocId('uid_1', 'card-1')).not.toThrow();
    expect(() => buildOwnerDocId('../evil', 'card-1')).toThrow('INVALID_OWNER_ID');

    expect(() =>
      sanitizeCardInput(
        {
          id: 'card-1',
          ownerId: 'spoofed_uid',
          scenarioZh: '情境',
          answerPhrase: 'phrase',
          fullSentenceEn: 'Test phrase.',
        },
        'real_uid',
        1700000000000
      )
    ).toThrow('DISALLOWED_FIELD:ownerId');
  });

  /**
   * High-level purpose:
   * Guarantee server-side YouTube title lookup strictly uses official public oEmbed,
   * rejects invalid IDs before network I/O, and refuses oversized (>64KB) payloads.
   */
  it('5. Restricts fetchYouTubeMetadata to official YouTube oEmbed and enforces the 64KB response ceiling', async () => {
    const fetchSpy = vi.fn();

    await expect(fetchYouTubeMetadata('../bad-id', fetchSpy)).rejects.toThrow('INVALID_VIDEO_ID');
    expect(fetchSpy).not.toHaveBeenCalled();

    // Normal official oEmbed response
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ title: 'Clean Engineering Talk' }),
    });
    const okMeta = await fetchYouTubeMetadata('dQw4w9WgXcQ', fetchSpy);
    expect(okMeta).toEqual({ title: 'Clean Engineering Talk' });
    expect(String(fetchSpy.mock.calls[0][0])).toBe(
      'https://www.youtube.com/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DdQw4w9WgXcQ&format=json'
    );

    // Oversized stream (>64KB) must abort cleanly and return null instead of buffering unbounded memory
    const bigChunk = new Uint8Array(70 * 1024).fill(65);
    let sent = false;
    const cancelSpy = vi.fn(async () => undefined);
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      body: {
        getReader: () => ({
          read: async () => {
            if (!sent) {
              sent = true;
              return { done: false, value: bigChunk };
            }
            return { done: true, value: undefined };
          },
          cancel: cancelSpy,
        }),
      },
    });
    const oversizedMeta = await fetchYouTubeMetadata('dQw4w9WgXcQ', fetchSpy);
    expect(oversizedMeta).toBeNull();
    expect(cancelSpy).toHaveBeenCalledTimes(1);
  });

  /**
   * High-level purpose:
   * Lock down CSP clickjacking/XSS invariants and ensure HSTS is active on Cloud Run
   * (`K_SERVICE` set) while omitted on local HTTP dev servers.
   */
  it('6. Builds strict CSP headers (sanitizing projectId) and toggles HSTS strictly on Cloud Run', () => {
    // Malicious projectId containing CSP injection characters must be ignored
    const poisonedCsp = buildCspHeader("bad; script-src 'unsafe-inline'");
    expect(poisonedCsp).not.toContain('unsafe-inline;');
    expect(poisonedCsp).not.toContain('bad');
    expect(poisonedCsp).toContain("frame-ancestors 'none'");
    expect(poisonedCsp).toContain("object-src 'none'");
    expect(poisonedCsp).toContain('https://www.youtube-nocookie.com');

    const prevKService = process.env.K_SERVICE;
    try {
      delete process.env.K_SERVICE;
      const localHeaders = new Map<string, string>();
      const localMw = createSecurityHeadersMiddleware({ projectId: 'demo-proj' });
      localMw({}, { setHeader: (k: string, v: string) => localHeaders.set(k, v) }, () => {});
      expect(localHeaders.get('X-Frame-Options')).toBe('DENY');
      expect(localHeaders.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
      expect(localHeaders.has('Strict-Transport-Security')).toBe(false);

      process.env.K_SERVICE = 'domain-lingo-prod';
      const cloudHeaders = new Map<string, string>();
      const cloudMw = createSecurityHeadersMiddleware({ projectId: 'demo-proj' });
      cloudMw({}, { setHeader: (k: string, v: string) => cloudHeaders.set(k, v) }, () => {});
      expect(cloudHeaders.get('Strict-Transport-Security')).toContain('max-age=31536000');
    } finally {
      if (prevKService === undefined) delete process.env.K_SERVICE;
      else process.env.K_SERVICE = prevKService;
    }
  });
});
