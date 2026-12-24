import fs from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { JsonPasteIngestor } from '../ingestors/jsonPaste';
import {
  clearAccessToken,
  hasValidAccessToken,
  SCOPES,
  setAccessToken,
} from '../services/googleAuth';
import { parseSheetRowsToCards, sanitizeExternalUrl } from '../sources/sheets';
// @ts-expect-error ESM server module without .d.ts
import { buildOwnerDocId, sanitizeCardInput } from '../../server/services/validators.mjs';
import { SwipeCard } from '../ui/SwipeCard';

describe('Security Test Suite', () => {
  describe('1. XSS & Malicious URL Injection Prevention', () => {
    const dangerousUrls = [
      'javascript:alert(document.cookie)',
      'JAVASCRIPT:void(0)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
    ];

    it('rejects all non-http(s) URL schemes in sanitizeExternalUrl', () => {
      for (const bad of dangerousUrls) {
        expect(sanitizeExternalUrl(bad)).toBe('');
      }
      expect(sanitizeExternalUrl('https://youtu.be/oUxt3qG3QvE?t=10')).toBe(
        'https://youtu.be/oUxt3qG3QvE?t=10'
      );
    });

    it('neutralizes dangerous source_url in both Google Sheets rows and JSON imports', async () => {
      const sheetCards = parseSheetRowsToCards([
        [
          'id',
          'topic',
          'source_title',
          'source_url',
          'scenario_zh',
          'cloze_en',
          'answer_phrase',
          'full_sentence_en',
        ],
        [
          'sec-sheet-1',
          'Security',
          'Sheet',
          'javascript:alert(1)',
          '情境',
          'Test ____.',
          'safe',
          'Test safe.',
        ],
      ]);
      expect(sheetCards[0].sourceUrl).toBe('');

      const ingestor = new JsonPasteIngestor();
      const imported = await ingestor.ingest(
        JSON.stringify([
          {
            id: 'sec-json-1',
            topic: 'Security',
            sourceTitle: 'JSON',
            sourceUrl: 'javascript:fetch("https://evil.test")',
            scenarioZh: '情境',
            clozeEn: 'Test ____.',
            answerPhrase: 'safe',
            fullSentenceEn: 'Test safe.',
          },
        ])
      );
      expect(imported.cards[0].sourceUrl).toBe('');
    });

    it('renders card content as plain text (never innerHTML) and suppresses empty/sanitized links', () => {
      const xssPayload = '<img src=x onerror=alert(1)>';
      render(
        <SwipeCard
          card={{
            id: 'xss-render-1',
            topic: xssPayload,
            sourceTitle: xssPayload,
            sourceUrl: '',
            timestamp: '00:01',
            scenarioZh: xssPayload,
            clozeEn: `${xssPayload} ____`,
            answerPhrase: 'safe',
            fullSentenceEn: `${xssPayload} safe`,
            plainEn: xssPayload,
            nuanceZh: xssPayload,
            cardType: 'term',
            status: 'active',
            createdAt: '2026-12-22',
            origin: 'json_import',
          }}
          displayMode="detail"
          speechRate={1.0}
          speechSupported={false}
          flipped={true}
          onFlipToggle={vi.fn()}
          onSwipe={vi.fn()}
          onSpeak={vi.fn()}
          onToggleSpeechRate={vi.fn()}
        />
      );

      expect(document.querySelector('img')).toBeNull();
      expect(screen.queryByRole('link')).toBeNull();
    });
  });

  describe('2. Firestore Key Path Traversal & Identity Spoofing Guards', () => {
    it('blocks path traversal, slash injection, and blank UIDs in buildOwnerDocId', () => {
      expect(() => buildOwnerDocId('uid1', '../uid2__card')).toThrow();
      expect(() => buildOwnerDocId('uid1/cards', 'card1')).toThrow();
      expect(() => buildOwnerDocId('uid1', 'card/../../secret')).toThrow();
      expect(() => buildOwnerDocId('uid1', 'card with spaces')).toThrow();
      expect(() => buildOwnerDocId('', 'card1')).toThrow();
      expect(buildOwnerDocId('user_abc123', 'syntax1064-01')).toBe(
        'user_abc123__syntax1064-01'
      );
    });

    it('rejects card IDs with path-traversal characters in JsonPasteIngestor', async () => {
      const ingestor = new JsonPasteIngestor();
      await expect(
        ingestor.ingest(
          JSON.stringify([
            {
              id: '../steal',
              topic: 'Sec',
              scenarioZh: '情境',
              clozeEn: 'Test ____',
              answerPhrase: 'x',
              fullSentenceEn: 'Test x',
            },
          ])
        )
      ).rejects.toThrow(/不允許字元/);
    });
  });

  describe('3. OAuth Least-Privilege & In-Memory Token Hygiene', () => {
    it('uses spreadsheets.readonly only and never persists tokens to browser Web Storage', () => {
      localStorage.clear();
      sessionStorage.clear();

      expect(SCOPES).toEqual([
        'https://www.googleapis.com/auth/spreadsheets.readonly',
      ]);
      expect(SCOPES.some((s) => !s.endsWith('.readonly'))).toBe(false);

      setAccessToken('sensitive-oauth-token', 3600);
      expect(hasValidAccessToken()).toBe(true);
      expect(JSON.stringify(localStorage)).not.toContain('sensitive-oauth-token');
      expect(JSON.stringify(sessionStorage)).not.toContain('sensitive-oauth-token');

      clearAccessToken();
      expect(hasValidAccessToken()).toBe(false);
    });
  });

  describe('4. Firestore Security Rules & Server Hardening Verification', () => {
    it('verifies firestore.rules enforces Zero-Trust deny-all (backend-only DB access)', () => {
      const rules = fs.readFileSync(
        path.resolve(process.cwd(), 'firestore.rules'),
        'utf8'
      );
      expect(rules.startsWith("rules_version = '2';")).toBe(true);
      expect(rules).not.toMatch(/allow\s+(read|write|get|list|create|update|delete)\s*:\s*if\s+(true|isAuthenticated|isOwner)/);
      expect(rules).toContain('match /{document=**}');
      expect(rules).toContain('allow read, write: if false;');
    });

    it('verifies server security middleware disables x-powered-by and sets CSP, frame-ancestors, X-Frame-Options, COOP, HSTS, Permissions-Policy, no-store, and immutable headers', () => {
      const appSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'server/app.mjs'),
        'utf8'
      );
      const secSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'server/middleware/security.mjs'),
        'utf8'
      );
      const combined = `${appSrc}\n${secSrc}`;
      expect(combined).toContain("app.disable('x-powered-by')");
      expect(combined).toContain('X-Content-Type-Options');
      expect(combined).toContain('X-Frame-Options');
      expect(combined).toContain("frame-ancestors 'none'");
      expect(combined).toContain('Strict-Transport-Security');
      expect(combined).toContain('Referrer-Policy');
      expect(combined).toContain('Content-Security-Policy');
      expect(combined).toContain('https://www.youtube-nocookie.com');
      expect(combined).toContain('Cross-Origin-Opener-Policy');
      expect(combined).toContain('Permissions-Policy');
      expect(combined).toContain('no-store, private');
      expect(combined).toContain('immutable');
    });

    it('ensures firebase.ts strips user PII from errors, does not bundle Firestore client SDK, and UI hides internal env vars', () => {
      const firebaseSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'src/services/firebase.ts'),
        'utf8'
      );
      expect(firebaseSrc).not.toContain('firebase/firestore');
      expect(firebaseSrc).not.toContain('setAccessToken(');
      expect(firebaseSrc).not.toContain('providerData');
      expect(firebaseSrc).not.toContain('u?.email');
      expect(firebaseSrc).toContain('revokeAccessToken()');

      const hookSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'src/app/useStudyApp.ts'),
        'utf8'
      );
      const sessionHookSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'src/app/hooks/useStudySession.ts'),
        'utf8'
      );
      expect(hookSrc).not.toContain('VITE_GOOGLE_CLIENT_ID');
      expect(sessionHookSrc).toContain('deleteReview(');
    });

    it('sanitizes whitespace-only fields and dangerous URLs in server sanitizeCardInput', () => {
      const doc = sanitizeCardInput(
        {
          id: 'safe-1',
          topic: '   ',
          sourceTitle: '   ',
          sourceUrl: 'javascript:alert(1)',
          timestamp: '',
          scenarioZh: '情境',
          clozeEn: 'Test ____',
          answerPhrase: 'ok',
          fullSentenceEn: 'Test ok',
          plainEn: '',
          nuanceZh: '',
          cardType: 'frame',
          status: 'active',
          createdAt: '   ',
          origin: 'json_import',
        },
        'uid_1',
        123456
      );
      expect(doc.topic).toBe('General');
      expect(doc.sourceTitle).toBe('Deck');
      expect(doc.sourceUrl).toBe('');
      expect(doc.createdAt.length).toBeGreaterThan(0);
    });
  });
});
