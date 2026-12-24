# Domain Lingo

A mobile-first **English & Japanese** spaced-repetition swipe PWA for turning YouTube talks and transcripts into active speaking flashcards.

## Zero-GCP Quick Try (Mobile & Desktop)

Try Domain Lingo immediately with **zero GCP setup, zero backend, and zero sign-in**:

1. **Public Local Player (recommended for mobile & desktop)**: Open [`https://dongclin.github.io/ai-slop/domain-lingo/`](https://dongclin.github.io/ai-slop/domain-lingo/). Cards and review state stay **strictly in-memory for the current tab** (no `localStorage` persistence; clears on reload/close, with one-click JSON backup export) and support full inline `±3s` YouTube clip shadowing.
2. **Generate cards with your own AI or Agent Skill**:
   - Tap **新增教材** in the Local Player to copy the formatted prompt into Gemini / ChatGPT and paste the JSON back, **or**
   - Install [`skills/domain-lingo-deck/SKILL.md`](./skills/domain-lingo-deck/SKILL.md) (`/domain-lingo-deck`) in your AI agent to turn a YouTube link (via your own Google AI Studio key) or transcript into an importable JSON pack or standalone HTML deck. *(Note: Google AI Studio Free Tier inputs may be used by Google to improve products; use Paid Tier or manual notes for private content.)*

## Local Full-Stack Staging (Contributors — No GCP Needed)

Run the full React PWA and Express backend locally with an in-memory Firestore fake and mocked AI responses—no GCP project, Firebase config, or `.env.local` required:

```bash
bun install
bun run dev:local
```

Open `http://localhost:5173`. Use the top staging bar to switch between `Owner` (seeded EN/JA deck), `Friend` (empty isolated account), and `Stranger (403)` (live allowlist rejection).

Run the full verification suite (identical to CI):

```bash
bun run prepush
```

## What It Does

- **Separated EN / JA workspaces**: Independent topic filters, material lists, language-isolated 4-choice quizzes, Web Speech TTS (`en-US` / `ja-JP`), and Japanese reading hints.
- **Adaptive output drills**: Leitner SRS with mastery weights routes cards through `Learn → 4-Choice Quiz → Cloze Recall`, with swipe undo and uniform blanks.
- **Inline `±3s` clip shadowing**: Embedded `youtube-nocookie.com` player (enforced `>= 200×200px` viewport) plays `start - 3s` to `end + 3s` and auto-pauses via origin-pinned `postMessage`.
- **Two compliant import paths (no scraping)**:
  - **Free external AI**: Pick a topic tag, copy the formatted prompt into any LLM, and paste the JSON output.
  - **Cloud AI (Vertex AI)**: Paste a transcript (optional title lookup via official YouTube oEmbed) or opt in to Vertex AI's official public YouTube URL analysis with conservative pre-reserved budget limits.
- **Material management & Light / Dark mode**: Rename, archive (keeps cards, reviews, and bookmarks), restore, or delete sources, plus one-click Light / Dark mode (follows OS `prefers-color-scheme`, saved in `localStorage`).
- **No-webapp standalone deck skill**: Use [`skills/domain-lingo-deck/SKILL.md`](./skills/domain-lingo-deck/SKILL.md) (or `node scripts/build-sandbox.mjs --cards <cards.json> <output.html>`) to compile custom cards into a single offline HTML file without deploying a backend.

## Architecture

All database reads and writes go through the Express BFF using Firebase Admin SDK; direct client Firestore access is denied (`firestore.rules` is `allow read, write: if false;`). Vertex AI authenticates via Cloud Run IAM ADC (no static AI keys), and API access requires a verified Google Firebase ID token on `ALLOWLIST_EMAILS`.

```mermaid
flowchart LR
    subgraph Client["PWA (React + Vite)"]
      UI["Home / Study / Vocab"] --> Hooks["useStudyApp + SRS"]
      UI -. "youtube-nocookie (±3s)" .-> YT["YouTube"]
    end

    subgraph BFF["Cloud Run · Express BFF"]
      MW["Security · Rate Limit · Auth"] --> Routes["study · source · ingest"]
      Routes --> Services["quota · validators · youtubeIngest"]
    end

    subgraph Cloud["Google Cloud"]
      FBAuth["Firebase Auth"]
      FS[("Firestore (Deny-All Rules)")]
      Vertex["Vertex AI Gemini (IAM ADC)"]
    end

    Hooks -->|"Bearer ID Token"| MW
    MW -. "verifyIdToken" .-> FBAuth
    Services -->|"Admin SDK (ownerId)"| FS
    Services -->|"IAM ADC"| Vertex
    Services -. "oEmbed Title Only" .-> YT
```

### Directory Layout

```text
domain-lingo/
├── server.js          # Production Express entry point (Firebase Admin + ADC)
├── server/            # BFF composition root, middleware, routes, services, devServer & tests
├── src/               # React PWA: domain logic, SRS, quiz, TTS, API client, hooks, UI
├── scripts/           # dev-local runner, dist hygiene check, standalone HTML deck builder
├── skills/            # Portable AI agent skill (`domain-lingo-deck`) for no-webapp decks
├── firestore.rules    # Client deny-all security rules
├── AGENTS.md          # Engineering playbook, invariants, TDD & deploy SOP
└── LICENSE            # MIT
```

## Self-Host Deployment (Two-Stage Cloud Run)

1. **Create local config files** (gitignored; never commit):
   ```bash
   cp .env.example .env.local
   cp .firebaserc.example .firebaserc
   ```
2. **Deploy deny-all Firestore rules**:
   ```bash
   firebase deploy --only firestore:rules
   ```
3. **Grant IAM roles to the Cloud Run service account**:
   - `roles/aiplatform.user`
   - `roles/datastore.user` (scoped to your Firestore database)
   - `roles/firebaseauth.viewer`
4. **Restrict the Firebase Web API key** to `identitytoolkit.googleapis.com` and `securetoken.googleapis.com`.
5. **Stage 1 — Deploy to a 0% traffic `preview` tag**:
   ```bash
   bun run prepush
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
   Add the `preview---*.run.app` hostname to Firebase Auth **Authorized Domains** once, verify on desktop/mobile, then promote:
6. **Stage 2 — Promote to 100% traffic**:
   ```bash
   gcloud run services update-traffic <SERVICE_NAME> \
     --to-revisions="<VERIFIED_PREVIEW_REVISION>=100" \
     --region=asia-southeast1 \
     --project="<YOUR_GCP_PROJECT_ID>"
   ```

> **Compliance note**: Intended for personal study and small allowlisted deployments. Users are responsible for respecting content copyrights and third-party terms ([YouTube Terms of Service](https://www.youtube.com/t/terms), [Google Privacy Policy](https://policies.google.com/privacy)). Public deployments serving >100 users with optional Google Sheets sync (`spreadsheets.readonly`) require Google OAuth App Verification and a public Privacy Policy.

## License

[MIT](./LICENSE)
