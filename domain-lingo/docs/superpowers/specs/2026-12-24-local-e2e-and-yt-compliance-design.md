# Design Document: Zero-GCP Local E2E Staging & YouTube Policy Compliance (v2.3)

> **Historical Notice (v2.3 Spec):** Backend Vertex AI ingestion and quota endpoints described here were removed in v2.6.0. See [`README.md`](../../../README.md) and [`AGENTS.md`](../../../AGENTS.md) for the current architecture.

**Date:** 2026-12-24
**Status:** Approved & Implemented
**Scope:** `domain-lingo/`

---

## 1. Intent & The Why

1. **Contributor Onboarding Without GCP Friction:** Previously, running `domain-lingo/` end-to-end required a personal GCP project, Firestore Enterprise database, Firebase Auth Web Config (`.env.local`), Authorized Domains, and IAM ADC credentials. The single-file `build:sandbox` HTML preview bypassed Express middleware, auth, validators, and quota transactions entirely.
2. **Strict YouTube & Copyright Compliance:** An independent compliance audit identified four red lines and a hidden cost-reservation bug in the v2.2.1 YouTube ingestion & playback stack.

---

## 2. Approaches Considered for Local Staging

| Approach | Summary | Trade-offs | Decision |
|---|---|---|---|
| **A. Zero-GCP Full-Stack Local Staging (`bun run dev:local` + `test:e2e`)** | Extract `InMemoryFirestore` to `server/dev/inMemoryFirestore.mjs`; add `server/devServer.mjs` wiring real `createServerApp()` with mock auth personas (`owner` / `friend` / `stranger`) + offline deterministic Vertex AI/oEmbed mocks; proxy `/api` from Vite; run real TCP full-stack E2E tests in CI. | Zero GCP, zero `.env.local`, zero Java/Emulator install; exercises 100% of Express routes, validators, auth allowlist, and atomic quota transactions. Production `server.js` remains untouched. | **Selected** |
| **B. Firebase Local Emulator Suite** | Run Auth + Firestore emulators locally alongside Express. | Closer to Firebase SDK internals, but requires Java JDK + `firebase-tools` and slower startup — too heavy for quick contributor play-around. | Rejected |
| **C. Frontend-Only Single-File Sandbox** | Keep `build:sandbox` as the only local mode. | Does not test Express BFF, API contracts, auth, or quota transactions. | Kept optional only |

---

## 3. Compliance Hardening Design (All Red Lines Resolved)

1. **Eliminate Server-Side YouTube Scraping (R1):**
   - Delete `fetchYouTubeTranscript` (undocumented `/youtubei/v1/player` Android impersonation, `/watch?v=` HTML scraping, and hardcoded legacy domain User-Agent).
   - Replace with official public **YouTube oEmbed** (`https://www.youtube.com/oembed?url=...&format=json`) for optional title lookup only.
   - Supported ingestion paths are strictly: (a) user-supplied transcript text, (b) `$0` external AI prompt + JSON paste, or (c) opt-in official Vertex AI Gemini `fileData` for public YouTube URLs.
2. **Fix Direct Video Quota Pre-Reservation Bypass (M1):**
   - When `allowDirectVideo === true` and no transcript is provided, reserve a conservative multimodal token budget (`directVideoReserveInputTokens = 360_000`, ~20 min @ 300 tokens/sec) before invoking Vertex AI so a single long video cannot breach the monthly USD hard-stop prior to reconciliation.
   - Surface Vertex AI 4xx direct-video errors (private/unlisted/over-length videos) as actionable `422` responses.
3. **YouTube IFrame Minimum Viewport & Anti-Overlay Compliance (R2) + Disclosures (R3):**
   - Enforce `min-h-[200px] min-w-[200px]` on the embedded YouTube iframe container so mobile viewports (375px+) never fall below YouTube's `200px × 200px` minimum.
   - Add `relative z-20` to `SwipeCardBack` and `relative z-30` to the expanded player container so swipe wash/stamps never occlude the embedded player.
   - Remove deprecated `modestbranding=1` and pass explicit `origin` parameter alongside `enablejsapi=1`.
   - Add an unobtrusive footer in `HomeView` linking to YouTube Terms of Service and Google Privacy Policy with personal-study copyright notice.
4. **Copyright & Prompt Hygiene (R4 & M5):**
   - Remove "MV / 歌詞" verbatim extraction prompts/presets; focus presets on workplace, technical, and everyday spoken expressions.
   - Replace third-party podcast quotes in `src/sources/seed.ts` and `src/storage/sandboxRepo.ts` with 100% original examples.
   - Generate prompt fence nonces via `crypto.randomBytes(6).toString('hex')` and align the system instruction's fence tag with the exact runtime nonce tag.

---

## 4. Verification & Delivered Follow-Ups

- **High-signal guard suite (`server/guards.tdd.test.ts`)**: Enforces 0-cycle DAG, no frontend Firestore imports, static YouTube/Zero-PII rules, Asia/Taipei quota rollover boundaries, Zero-SSRF validators, oEmbed 64KB cap, and CSP/HSTS contracts.
- **React-to-BFF E2E (`server/staging.e2e.test.ts`)**: Caught and TDD-fixed a bug in `src/app/hooks/useAuthBootstrap.ts` where automatic sign-out after a `403 NOT_ALLOWLISTED` response cleared `accessDenied` immediately.
- **Single pre-push gate (`bun run prepush`)**: Runs tests, typecheck, Firestore rules lint, production Vite build, server syntax checks, and `scripts/verify-dist.mjs` (1:1 parity with GitHub Actions CI).
