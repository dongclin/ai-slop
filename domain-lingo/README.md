# Domain Lingo (EN / JA PWA)

A mobile-first, output-focused **English & Japanese** spaced-repetition flashcard PWA powered by a **Zero-Trust Express BFF**, **Firestore Enterprise**, and **Vertex AI Gemini** (with **zero static AI API keys**).

![Domain Lingo Zero-Trust System Architecture](docs/architecture.png)

## Key Features
- **Strict English (`🇺🇸`) & Japanese (`🇯🇵`) Workspaces**: Separate topic filters, source lists, language-isolated 4-choice quiz pools, Web Speech TTS (`en-US` / `ja-JP`), and Japanese hiragana reading hints.
- **Output-First Adaptive Learning**: Leitner SRS + Mastery Weight/Trend auto-dispatches `Learn → 4-Choice Quiz → Cloze Recall`, with progressive red/green swipe glow, undo support, and anti-leak uniform blanks.
- **Inline Shadowing Clip Player (`±3s` Auto-Stop)**: Privacy-enhanced `youtube-nocookie.com` inline player automatically plays `start - 3s` to `end + 3s` and auto-pauses via strict origin-pinned `postMessage` (works on mobile Safari).
- **Zero-Cost External AI Workflow + Policy-Compliant Vertex AI**:
  - **\$0 Path**: Pick a unified topic tag → 1-click copy the formatted AI Prompt → paste into any AI (Gemini / ChatGPT / Claude) → import the JSON pack directly.
  - **Cloud AI Path (Zero Scraping)**: User-supplied transcript text (50–100× cheaper than video) + optional official YouTube oEmbed title lookup, or explicit opt-in to official Vertex AI Gemini YouTube URL analysis (public videos, conservative pre-reserved budget guardrail).
- **Zero-GCP Local Staging for Contributors (`bun run dev:local`)**:
  - Boot the full React PWA + real Express BFF + atomic `InMemoryFirestore` + 1-click persona switcher (`Owner` / `Friend` / `Stranger 403`) locally with zero GCP setup, zero `.env.local`, and zero AI cost.
- **Source Material Lifecycle**: Rename, Archive (preserves cards, reviews & Vocab Book), Restore, or Permanently Delete materials.
- **Zero-Trust Security**:
  - `firestore.rules` locked to `allow read, write: if false;` (backend-only DB access; frontend does not bundle Firestore SDK).
  - Firebase ID Token revocation check + env-driven Email Allowlist (`ALLOWLIST_EMAILS`).
  - Zero static AI API keys — Vertex AI authenticates via Cloud Run IAM ADC (`roles/aiplatform.user`).
  - Atomic Reserve-First quotas (`35 videos/week` per user, `50 videos` or `US$2/month` global hard-stop, with conservative direct-video pre-reservation).

---

## System Architecture (Mermaid)

```mermaid
flowchart LR
    subgraph Client["Mobile PWA (React + Vite)"]
      UI["Views (Home / Study / Vocab)"] --> Hooks["useStudyApp (5 Hooks) + SRS"]
      UI -. "youtube-nocookie (±3s · >=200px)" .-> YT["YouTube"]
    end

    subgraph BFF["Cloud Run · Zero-Trust Express BFF (0-Cycle DAG)"]
      MW["Middleware (CSP · HSTS · RateLimit · Allowlist)"] --> Routes["Routes (study · source · ingest)"]
      Routes --> Services["Services (quota · validators · youtubeIngest)"]
    end

    subgraph Cloud["Google Cloud & External"]
      FBAuth["Firebase Auth (Revoke Check)"]
      FS[("Firestore Enterprise (Client Deny-All)")]
      Vertex["Vertex AI Gemini (IAM ADC)"]
    end

    Hooks -->|"Bearer ID Token"| MW
    MW -. "verifyIdToken" .-> FBAuth
    Services -->|"Admin SDK (ownerId)"| FS
    Services -->|"IAM ADC (0 Static Keys)"| Vertex
    Services -. "Official oEmbed Title Only" .-> YT
```

## Project Structure (0-Cycle DAG)

```text
├── AGENTS.md                    # Main Agent handoff & deployment SOP for AI sessions
├── LICENSE                      # MIT License
├── scripts/
│   ├── dev-local.mjs            # Zero-GCP 1-command local staging runner (Vite + devServer)
│   └── build-sandbox.mjs        # Optional standalone offline HTML preview builder
├── server/
│   ├── app.mjs                  # Thin Express composition root
│   ├── devServer.mjs            # Zero-GCP local staging BFF (refuses to run on Cloud Run)
│   ├── dev/
│   │   └── inMemoryFirestore.mjs# Shared atomic in-memory Firestore fake (tests + devServer)
│   ├── middleware/
│   │   ├── auth.mjs             # Zero-Trust Firebase token + allowlist gate
│   │   └── security.mjs         # CSP, X-Frame-Options, HSTS, rate limit, error handler
│   ├── routes/
│   │   ├── studyRoutes.mjs      # /me, /bootstrap, cards, reviews, bookmarks, preferences
│   │   ├── sourceRoutes.mjs     # /sources/archive, /delete, /rename
│   │   └── ingestRoutes.mjs     # /ingest/youtube (zero-scraping, atomic quota + Vertex AI)
│   ├── services/
│   │   ├── config.mjs           # Env-driven configuration (zero hardcoded PII)
│   │   ├── quota.mjs            # Atomic Reserve-First weekly/monthly transactions
│   │   ├── validators.mjs       # Strict field allowlist & Zero-SSRF URL validation
│   │   └── youtubeIngest.mjs    # Official oEmbed + Vertex AI ADC + crypto nonce prompt fence
│   ├── security.redteam.test.ts # 9 automated Zero-Trust Red-Team & compliance suites
│   ├── guards.tdd.test.ts       # High-signal DAG, Zero-PII/YT compliance & core boundary guards
│   └── staging.e2e.test.ts      # Real TCP full-stack Express BFF + React App E2E suite
├── src/
│   ├── domain/                  # Pure functions (cloze, scaffolding, types, validation)
│   ├── scheduler/               # Leitner SRS + mastery weight/trend engine
│   ├── quiz/                    # Language-isolated anti-leak 4-choice generator
│   ├── audio/                   # Web Speech TTS (en-US / ja-JP)
│   ├── services/                # Zero-Trust API client, Firebase Auth, Local Staging personas
│   ├── app/
│   │   ├── useStudyApp.ts       # Thin app composition root
│   │   └── hooks/               # useAuthBootstrap, useDeckSelectors, useStudySession, usePreferencesAndImport, useSourceActions
│   └── ui/                      # Modular React Views, home/, hooks/useSwipeGesture, SwipeCardFaces, YouTubeClipPlayer
├── firestore.rules              # Zero-Trust deny-all rules
└── ../.github/workflows/domain-lingo-ci.yml # Path-scoped CI (runs `bun run prepush`)
```

---

## Testing & Staging Workflow (Zero-GCP Local E2E + 0% Traffic Preview)

### 1. Zero-GCP Local Full-Stack Playaround (Recommended for Contributors)
No GCP project, Firebase config, `.env.local`, or API keys are required:

```bash
bun install
bun run dev:local     # Starts real Express BFF (:8787, InMemoryFirestore + mock AI) + Vite HMR (:5173)
```

Open `http://localhost:5173` and use the top **Local Staging** bar to switch between `Owner` (seeded EN/JA deck), `Friend` (isolated empty tenant), and `Stranger (403)` (live allowlist rejection).

### 2. Full Pre-Push Verification Gate (1:1 Identical to CI)
```bash
bun run prepush       # test + typecheck + lint:rules + vite build + syntax check + dist audit
bun run test:e2e      # Standalone real TCP local staging full-stack E2E test
```

### 3. Zero-Risk Staging via Cloud Run Preview Tag (0% Production Traffic)
Before shipping any change to production users, deploy to a tagged **0% traffic Preview URL** (use your own `<SERVICE_NAME>`, e.g. `domain-lingo` or `domain-english-swipe`):

```bash
rm -rf node_modules && bun install --production

gcloud alpha run deploy <SERVICE_NAME> \
  --source . \
  --no-build \
  --base-image=nodejs22 \
  --run-upload \
  --region=asia-southeast1 \
  --project="<YOUR_GCP_PROJECT_ID>" \
  --service-account="<YOUR_RUNNER_SA>" \
  --set-env-vars="^|^GCP_PROJECT_ID=<YOUR_GCP_PROJECT_ID>|ALLOWLIST_EMAILS=you@example.com" \
  --allow-unauthenticated \
  --max=1 \
  --no-cpu-boost \
  --no-traffic \
  --tag=preview
```

> The preview hostname (`https://preview---...run.app`) automatically shows a **`preview`** badge next to the version number and unregisters stale Service Workers so every test build loads immediately. Add the preview hostname to Firebase Auth **Authorized Domains** once to enable Google Sign-In on staging.

---

## Public Self-Host Deployment (Production)

1. **Configure Environment Files** (never commit `.env.local` or `.firebaserc`):
   ```bash
   cp .env.example .env.local
   cp .firebaserc.example .firebaserc
   # Fill in your own Firebase Web Config (VITE_FIREBASE_*) and GCP_PROJECT_ID
   ```
2. **Lock Firestore Client Rules**:
   ```bash
   firebase deploy --only firestore:rules
   ```
3. **Grant Least-Privilege IAM Roles** to your Cloud Run Runtime Service Account:
   - `roles/aiplatform.user` (Vertex AI Gemini via IAM ADC — zero static API keys)
   - `roles/datastore.user` (conditioned to your Firestore database)
   - `roles/firebaseauth.viewer` (ID token revocation checks)
4. **Restrict Firebase Web API Key**:
   - Limit API targets strictly to `identitytoolkit.googleapis.com` and `securetoken.googleapis.com`.
5. **Build & Promote Verified Preview Revision to 100% Production Traffic**:
   ```bash
   gcloud run services update-traffic <SERVICE_NAME> \
     --to-revisions="<VERIFIED_PREVIEW_REVISION>=100" \
     --region=asia-southeast1 \
     --project="<YOUR_GCP_PROJECT_ID>"
   ```

> **Compliance & Usage Note**: Domain Lingo is intended for personal language study and self-hosted allowlisted deployments. Users are solely responsible for respecting content copyrights and third-party platform terms (including [YouTube Terms of Service](https://www.youtube.com/t/terms) and [Google Privacy Policy](https://policies.google.com/privacy)). If you deploy publicly for >100 users with optional Google Sheets sync (`spreadsheets.readonly`), Google OAuth App Verification and a public Privacy Policy are required.

## License
[MIT](./LICENSE)
