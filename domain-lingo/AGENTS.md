# AGENTS.md — Domain Lingo Engineering Playbook

Read this file completely before modifying code or deploying **Domain Lingo**.

> **Working directory**: Run all build, test, and `gcloud` commands inside `domain-lingo/` (never the repo root). See also [`../AGENTS.md`](../AGENTS.md).

## 1. Stack Overview

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite PWA, FSRS (`ts-fsrs`) (`src/`)
- **Backend**: Node.js 22, Express BFF (`server.js` + `server/`)
- **Cloud**: Google Cloud Run (`nodejs22`), Firestore Enterprise (deny-all rules), Firebase Auth (Google Sign-In)

## 2. Architecture & DAG Rules

Import structure must stay acyclic (enforced automatically by `server/guards.tdd.test.ts`):

```text
server.js (prod) / server/devServer.mjs (local staging only; refuses K_SERVICE)
  └── server/app.mjs
        ├── server/middleware/  (auth.mjs, automationAuth.mjs, security.mjs)
        ├── server/routes/      (studyRoutes.mjs, sourceRoutes.mjs, automationRoutes.mjs)
        └── server/services/    (config.mjs, validators.mjs)
```

- `server/routes/*` and `server/middleware/*` may only import from `../services/*` (never `../app.mjs` or sibling routes).
- `src/app/hooks/*` may never import from `../useStudyApp` or `../container` (depend on interfaces only).
- `src/` must never import `firebase/firestore` — all persistence flows through `src/services/apiClient.ts` → Express BFF → Admin SDK.

## 3. Non-Negotiable Invariants

1. **No PII or secrets in Git**: Never commit personal emails, real Sheet IDs, GCP project IDs/numbers, `.env*` (except `.env.example`), `.firebaserc`, or `firebase-applet-config.json`.
2. **Firestore deny-all**: `firestore.rules` must remain `allow read, write: if false;`. Every backend query/write must scope by verified `req.auth.uid`.
3. **Env-driven allowlist & fail-closed automation**: Inject `ALLOWLIST_EMAILS` at deploy time only (`--set-env-vars`). Optional personal automation (`/api/automation/*` & `/api/queue`) stays fail-closed `404` unless `AUTOMATION_API_KEY` (`>= 32` chars) and `AUTOMATION_TARGET_UID` are both set; pushed cards are always server-forced to `status: 'inbox'` and `origin: 'automation'`, never overwriting existing `active`/`archived` cards (`409 CARD_ID_CONFLICT`).
4. **No YouTube scraping**: Never call undocumented endpoints (`/youtubei/*`) or scrape `/watch` HTML. Card generation happens client-side / externally via AI Prompt + JSON import (or the `/domain-lingo-deck` skill / external `/automation` agent).
5. **YouTube embed & `postMessage` policy**: `src/ui/YouTubeClipPlayer.tsx` must pin `targetOrigin`, pass `origin`, verify `event.origin === 'https://www.youtube-nocookie.com'` and `event.source === iframe.contentWindow`, keep viewport `>= 200×200px` (`min-h-[200px]`), and avoid overlays covering the player. Never loosen CSP `script-src` or re-add `modestbranding=1`.
6. **Local Player is strictly in-memory**: Do not persist cards, reviews, bookmarks, or preferences to `localStorage` in `src/storage/sandboxRepo.ts`.

## 4. Local Staging, TDD & Pre-Push Workflow

### Local Staging (`bun run dev:local`)
Boot the full React PWA + real Express BFF + `InMemoryFirestore` without GCP or `.env.local`:
```bash
bun install
bun run dev:local     # Express BFF (127.0.0.1:8787) + Vite HMR (localhost:5173)
```
- Switch personas via the top bar: `Owner` (seeded starter deck), `Friend` (isolated empty tenant), `Stranger (403)` (allowlist block screen).
- Reset in-memory state anytime: `curl -X POST http://127.0.0.1:8787/dev/reset`.
- `server/devServer.mjs` refuses to start when `K_SERVICE` is set; `__LOCAL_DEV_AUTH__` is tree-shaken out of production `dist/`.
- Optional offline single-file UI preview: `bun run build:sandbox <output.html>` (frontend sandbox only; does not exercise Express).

### TDD Rules (Minimal & High-Signal)
- Write a minimal failing test first (verify RED), write minimal code to pass (verify GREEN), then refactor.
- Avoid test bloat. Every test file and `it(...)` must state in a brief comment **why it exists and what real failure mode it guards against**.
- Core suites: `server/guards.tdd.test.ts` (DAG, compliance, validator/CSP boundaries), `server/security.redteam.test.ts` (Zero-Trust auth, IDOR, deny-all rules, source lifecycle), `server/automation.tdd.test.ts` (fail-closed automation auth, inbox caps/conflicts, personal queue lifecycle), `server/staging.e2e.test.ts` (real TCP Express BFF + React `<App />` E2E).

### Mandatory Pre-Push Gate (`bun run prepush`)
Run and pass before every `git push` or deploy (runs identically in GitHub Actions CI):
```bash
bun run prepush
```
Runs `test` → `typecheck` → `lint:rules` → `build` → `node --check` (`server.js`, `server/devServer.mjs`, `scripts/dev-local.mjs`) → `verify:dist` (ensures `dist/` contains no dev tokens, `Local Staging`, `youtubei`, API keys, or PII).

## 5. Versioning & Two-Stage Cloud Run Deploy

- **SemVer**: Bump `"version"` in `package.json` (`MAJOR` breaking, `MINOR` feature, `PATCH` fix). `vite.config.ts` injects `__APP_VERSION__` into the footer; `preview---*.run.app` hosts show a `preview` badge in the header and neutralize `/registerSW.js`.
- **Doc sync check (before merging/pushing to `main`)**: Whenever changes affect user-facing capabilities, architecture, stack, or `package.json` version, check whether root `README.md` (version table), `domain-lingo/README.md` (keep copy & Mermaid diagram high-level), and `domain-lingo/AGENTS.md` need updates before landing on `main`.
- **Never deploy directly to 100% production traffic without user verification**:
  1. Prune devDependencies before upload:
     ```bash
     rm -rf node_modules && bun install --production
     ```
  2. **Stage 1 — 0% traffic `preview` tag** (replace `<SERVICE_NAME>`, `<PROJECT_ID>`, `<SERVICE_ACCOUNT>`, `<EMAILS>`; if personal automation is enabled, also include `AUTOMATION_API_KEY` & `AUTOMATION_TARGET_UID` or use `--update-env-vars` so `--set-env-vars` does not clear them):
     ```bash
     gcloud alpha run deploy <SERVICE_NAME> \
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
  3. Share `https://preview---...run.app` for verification.
  4. **Stage 2 — Promote to 100% only after user confirms**:
     ```bash
     gcloud run services update-traffic <SERVICE_NAME> \
       --to-revisions="<PREVIEW_REVISION>=100" \
       --region=asia-southeast1 \
       --project="<PROJECT_ID>" \
       --quiet
     ```
  5. Verify live health (`/` returns `200`, unauthenticated `/api/me` returns `401`).
