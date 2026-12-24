# AGENTS.md — Main Agent Handoff & Engineering Playbook

This file is the source of truth for any AI coding agent continuing work on **Domain Lingo** in a new conversation. Read this completely before making code changes or running deploy commands.

> **Monorepo Working Directory**: Inside `ai-slop`, all build, test, and `gcloud run deploy --source .` commands below MUST be executed with working directory set to `domain-lingo/` (never the repo root). See also the root [`../AGENTS.md`](../AGENTS.md).

---

## 1. Product Overview
**Domain Lingo** is a mobile-first, output-oriented **English (`en`) & Japanese (`ja`)** spaced-repetition swipe PWA designed for learning natural domain-specific expressions from YouTube videos.

- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 + Vite PWA (`src/`)
- **Backend (Zero-Trust BFF)**: Node.js 22 + Express (`server.js` + `server/`)
- **Cloud Stack**: Google Cloud Run (`nodejs22`), Firestore Enterprise (client deny-all), Firebase Auth (Google Sign-In), Vertex AI Gemini (`gemini-3-flash-preview` via IAM ADC — **zero static AI API keys**).

---

## 2. Architecture & Strict DAG Rules (0 Cycles)
The repository maintains **0 file cycles and 0 package cycles** (verified via Archify Code Analysis):

```text
server.js (production only) / server/devServer.mjs (Zero-GCP local staging only; refuses K_SERVICE)
  └── server/app.mjs (thin composition root)
        ├── server/middleware/  (auth.mjs, security.mjs)
        ├── server/routes/      (studyRoutes.mjs, sourceRoutes.mjs, ingestRoutes.mjs)
        └── server/services/    (config.mjs, quota.mjs, validators.mjs, youtubeIngest.mjs)
```

**Rules:**
- `server/routes/*` and `server/middleware/*` may ONLY import from `../services/*` (never from `../app.mjs` or sibling routes).
- `src/app/hooks/*` may NEVER import from `../useStudyApp` or `../container` (use interfaces from `../../storage/interface`, `../../scheduler/interface`, etc.).
- Frontend **MUST NOT** bundle `firebase/firestore` — all DB reads/writes flow strictly through `src/services/apiClient.ts` → Express BFF → Firestore Admin SDK.

---

## 3. Security, Privacy & YouTube Compliance Invariants (Never Violate)
1. **Zero PII in Git**: NEVER commit personal emails, real Google Spreadsheet IDs, personal GCP project IDs/numbers, `.env*` (except `.env.example`), `.firebaserc`, or `firebase-applet-config.json`.
2. **Zero Static AI API Keys**: Vertex AI MUST authenticate via Cloud Run IAM Application Default Credentials (`roles/aiplatform.user`).
3. **Firestore Deny-All**: `firestore.rules` MUST stay `allow read, write: if false;`. Every backend query/write MUST scope by verified `req.auth.uid`.
4. **Env-Driven Allowlist**: `ALLOWLIST_EMAILS` is injected exclusively at Cloud Run deploy time via `--set-env-vars="^|^ALLOWLIST_EMAILS=..."`. Never hardcode personal emails in source or tests.
5. **Zero YouTube Scraping**: NEVER call undocumented YouTube endpoints (`/youtubei/*`) or scrape `/watch` HTML on the server. Only official public YouTube oEmbed (`https://www.youtube.com/oembed`), user-supplied transcripts, `$0` JSON import, or opt-in official Vertex AI Gemini YouTube URL (`fileData`) are permitted.
6. **YouTube Embed Policy & Origin-Pinned `postMessage`**: `src/ui/YouTubeClipPlayer.tsx` MUST pin `targetOrigin`, pass `origin`, verify both `event.origin === 'https://www.youtube-nocookie.com'` and `event.source === iframe.contentWindow`, keep viewport `>= 200px × 200px` (`min-h-[200px]`), and ensure no swipe wash/stamps overlay the player. Never loosen CSP `script-src`.
7. **Cost Guardrail**: Direct multimodal YouTube video (`allowDirectVideo`) MUST remain opt-in (`false` by default) AND reserve a conservative multimodal token budget (`directVideoReserveInputTokens`) before calling Vertex AI so long videos cannot slip past the monthly USD hard-stop.

---

## 4. Standard Development, Versioning & Deploy Workflow

### A. Before Running Any Cloud Command (`/bro` Rule)
Always briefly explain in friendly Traditional Chinese what the `gcloud` command will do and its impact **before** executing it.

### B. Zero-GCP Local Full-Stack Staging (`bun run dev:local`)
Contributors and AI agents can boot the full frontend + real Express BFF + atomic `InMemoryFirestore` without any GCP project, Firebase config, or `.env.local`:
```bash
bun install
bun run dev:local     # Launches Express BFF (http://127.0.0.1:8787) + Vite HMR (http://localhost:5173)
```
- **Persona Switcher (Top Amber Bar)**: Switch live between `Owner` (seeded EN/JA deck), `Friend` (empty isolated tenant), and `Stranger (403)` (live Zero-Trust allowlist block screen).
- **Reset In-Memory State**: `curl -X POST http://127.0.0.1:8787/dev/reset` restores seeded staging data cleanly.
- **Offline Single-File UI Preview (Optional)**: `bun run build:sandbox <output.html>` compiles the real React + Tailwind app into a standalone single-file HTML artifact (frontend sandbox only; does not exercise Express).
- **Safety Invariant**: `server/devServer.mjs` refuses to start when `K_SERVICE` is set, and `__LOCAL_DEV_AUTH__` is tree-shaken out of production `dist/` builds.

### C. TDD & Mandatory Pre-Push Verification Gate (`bun run prepush`)
1. **Strict Minimal TDD (Red-Green-Refactor)**:
   - Every new feature, bugfix, or compliance rule MUST start with a minimal failing test (watch it fail RED first), then write minimal code to make it GREEN, then refactor.
   - **No test blast**: Keep tests minimal, fast, and high-signal. Every test file and `it(...)` MUST include a concise high-level comment stating **why the guard exists and what real production/security/compliance break it catches**.
   - Key guard suites:
     - `server/guards.tdd.test.ts` — 0-cycle DAG & no frontend Firestore, static YouTube/Zero-PII compliance scan, Taipei timezone quota rollover, Zero-SSRF validators, official oEmbed ceiling, CSP/HSTS contract.
     - `server/security.redteam.test.ts` — 9 Zero-Trust Red-Team & direct-video budget guardrails.
     - `server/staging.e2e.test.ts` — Real TCP Express BFF + React `<App />` full-stack integration E2E.
2. **Mandatory Before ANY `git push` or Deploy** (1:1 identical to GitHub Actions CI):
   ```bash
   bun run prepush
   ```
   This single command runs and MUST pass 100% green:
   - `bun run test` (all unit, UI, Red-Team, high-signal guards, and real TCP E2E suites)
   - `bun run typecheck` (`tsc --noEmit`)
   - `bun run lint:rules` (`eslint firestore.rules`)
   - `bun run build` (production Vite PWA build)
   - `node --check server.js && node --check server/devServer.mjs && node --check scripts/dev-local.mjs`
   - `bun run verify:dist` (audits `dist/` for zero leaked dev tokens, `Local Staging`, `youtubei`, API keys, or PII)

### D. Versioning (SemVer Single Source of Truth)
- Bump `"version"` in `package.json` (`MAJOR.MINOR.PATCH`):
  - `MAJOR`: architecture / breaking change
  - `MINOR`: new user-facing feature
  - `PATCH`: bug fix / polish
- `vite.config.ts` automatically injects `__APP_VERSION__` into the UI header. On `preview---*` hostnames, the UI automatically displays a `preview` badge and unregisters stale Service Workers.

### E. Two-Stage Cloud Run Deploy (NEVER Deploy Directly to 100% Prod Without User Verification)
1. Prune devDependencies before Cloud Run source upload:
   ```bash
   rm -rf node_modules && bun install --production
   ```
2. **Stage 1 — Deploy to 0% Traffic Preview Tag** (replace `<PROJECT_ID>`, `<SERVICE_ACCOUNT>`, `<EMAILS>`):
   ```bash
   gcloud alpha run deploy domain-english-swipe \
     --source . \
     --no-build \
     --base-image=nodejs22 \
     --run-upload \
     --region=asia-southeast1 \
     --project="<PROJECT_ID>" \
     --service-account="<SERVICE_ACCOUNT>" \
     --set-env-vars="^|^GCP_PROJECT_ID=<PROJECT_ID>|ALLOWLIST_EMAILS=<EMAILS>" \
     --allow-unauthenticated \
     --max=1 \
     --no-cpu-boost \
     --no-traffic \
     --tag=preview \
     --labels=managed-by=antigravity \
     --quiet
   ```
3. Share the `https://preview---...run.app` URL for the user to test on mobile/desktop.
4. **Stage 2 — Promote to 100% Production Traffic ONLY AFTER User Confirms**:
   ```bash
   gcloud run services update-traffic domain-english-swipe \
     --to-revisions="<PREVIEW_REVISION>=100" \
     --region=asia-southeast1 \
     --project="<PROJECT_ID>" \
     --quiet
   ```
5. Verify live health (`/` returns `200`, unauthenticated `/api/me` returns `401`).
