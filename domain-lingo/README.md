# Domain Lingo

A mobile-first spaced-repetition swipe PWA for turning YouTube talks and transcripts into active speaking flashcards.

## Why Domain Lingo? (Pain Points & Landscape)

Several mature tools already turn videos into flashcards—**Language Reactor**, **Migaku**, **Trancy**, **LingQ**, **VoiceTube**, and AI-to-Anki pipelines (**asbplayer**, **CardBunny**, **LingoFuse**). Domain Lingo exists for a narrower set of pain points that those tools often leave unresolved:

| Pain Point in Existing Tools | How Domain Lingo Approaches It |
|---|---|
| **Passive recognition ≠ active speaking**: Most subtitle miners optimize for *understanding* words while watching, not recalling natural domain phrasing in real meetings. | **Output-first cards**: Front shows the speaking scenario (intent) + uniform cloze, contrasting plain English vs. the idiomatic target phrase (`Learn → 4-Choice Quiz → Cloze Recall`). |
| **Subscription fatigue & Anki admin**: Paid extensions/apps ($3.5–$15/mo), paid iOS Anki ($25), or exporting CSVs that turn study into file management. | **Bring-Your-Own-AI, $0 server AI cost**: Copy a structured prompt into your own Gemini/ChatGPT/AI Studio (or run the `/domain-lingo-deck` agent skill), paste the JSON, and drill immediately in a mobile PWA. |
| **Desktop-extension lock-in & brittle scraping**: Many tools require Chrome extensions or rely on fragile YouTube transcript scrapers. | **Mobile-first & ToS-friendly**: Zero browser extensions and zero YouTube scraping; every card stays linked to an inline `±3s` `youtube-nocookie.com` shadowing clip. |
| **Curated libraries don't match niche work domains**: Apps like VoiceTube restrict shadowing to their catalog rather than the specific engineering talks or podcasts you watch. | **Any topic, uniform decks**: Turn any talk, interview, or personal notes into a topic-tagged deck in seconds. |

> **Honest trade-off (when to use something else)**: If you want real-time dual subtitles on Netflix/YouTube desktop, AI pronunciation scoring, or huge pre-built community decks, **Trancy**, **Language Reactor**, or **Migaku + Anki** will serve you better.

## Zero-GCP Quick Try (Mobile & Desktop)

Try Domain Lingo immediately with **zero GCP setup, zero backend, and zero sign-in**:

1. **Public Local Player (recommended for mobile & desktop)**: Open [`https://dongclin.github.io/ai-slop/domain-lingo/`](https://dongclin.github.io/ai-slop/domain-lingo/). Cards and review state stay **strictly in-memory for the current tab** (no `localStorage` persistence; clears on reload/close, with one-click JSON backup export) and support full inline `±3s` YouTube clip shadowing.
2. **Generate cards with your own AI or Agent Skill**:
   - Tap **＋ 新增教材** in the Local Player to pick a topic tag and card count, copy the formatted prompt into Gemini / ChatGPT, and paste the JSON back, **or**
   - Install [`skills/domain-lingo-deck/SKILL.md`](./skills/domain-lingo-deck/SKILL.md) (`/domain-lingo-deck`) in your AI agent to turn a YouTube link (via your own Google AI Studio key) or transcript into an importable JSON pack or standalone HTML deck. *(Note: Google AI Studio Free Tier inputs may be used by Google to improve products; use Paid Tier or manual notes for private content.)*

## Local Full-Stack Staging (Contributors — No GCP Needed)

Run the full React PWA and Express backend locally with an in-memory Firestore fake—no GCP project, Firebase config, or `.env.local` required:

```bash
bun install
bun run dev:local
```

Open `http://localhost:5173`. Use the top staging bar to switch between `Owner` (seeded starter deck), `Friend` (empty isolated account), and `Stranger (403)` (live allowlist rejection).

Run the full verification suite (identical to CI):

```bash
bun run prepush
```

## What It Does

- **Adaptive output drills**: Leitner SRS with mastery weights routes cards through `Learn → 4-Choice Quiz → Cloze Recall`, with swipe undo, Web Speech TTS, and uniform blanks.
- **Inline `±3s` clip shadowing**: Embedded `youtube-nocookie.com` player (enforced `>= 200×200px` viewport) plays `start - 3s` to `end + 3s` and auto-pauses via origin-pinned `postMessage`.
- **Bring-your-own-AI import (zero server AI cost, no scraping)**: Pick a topic tag and card count (`AI 決定` / `10` / `15` / `20` / `30`), copy the formatted prompt into Gemini / ChatGPT, and paste the JSON output directly into the app.
- **Optional personal automation inbox & background YouTube queue (Self-Host)**: Connect your own scheduled agent (e.g., Antigravity `/automation`) via fail-closed Bearer endpoints (`/api/automation/config`, `/api/automation/queue/:id`, `/api/automation/inbox`) to process queued YouTube links (`Pending → Processing… → Inbox`) and review recommendations (`收進詞庫` / `略過`) before they enter your active deck.
- **Material management & Light / Dark mode**: Rename, archive (keeps cards, reviews, and bookmarks), restore, or delete sources (with origin & date metadata), plus one-click Light / Dark mode (follows OS `prefers-color-scheme`, saved in `localStorage`).
- **No-webapp standalone deck skill**: Use [`skills/domain-lingo-deck/SKILL.md`](./skills/domain-lingo-deck/SKILL.md) (or `node scripts/build-sandbox.mjs --cards <cards.json> <output.html>`) to compile custom cards into a single offline HTML file without deploying a backend.

## Architecture

Domain Lingo supports two runtime modes from the same React PWA codebase, with **zero backend AI cost** (cards are generated externally via your own Gemini / ChatGPT prompt, `/domain-lingo-deck` skill, or personal `/automation` agent):

- **Zero-GCP Local Player (GitHub Pages / Offline HTML)**: Runs 100% in the browser with strictly in-memory state per tab (no backend, no sign-in, no `localStorage` card persistence).
- **Self-Host Cloud Run (Zero-Trust BFF)**: All database reads and writes go through the Express BFF using Firebase Admin SDK; direct client Firestore access is denied (`firestore.rules` is `allow read, write: if false;`). API access requires a verified Google Firebase ID token on `ALLOWLIST_EMAILS`, while optional `/api/automation/*` endpoints stay fail-closed `404` unless explicitly configured for the owner UID.

```mermaid
flowchart LR
    subgraph BYOAI["1. Content Creation (BYO-AI)"]
      AI["Gemini / ChatGPT / AI Studio"]
      Skill["/domain-lingo-deck Skill"]
      Agent["Personal /automation Agent"]
    end

    subgraph Client["2. PWA Client (React 19 + Vite)"]
      UI["Home · Inbox · Study · Vocab"] --> Hooks["useStudyApp + Leitner SRS"]
      UI -. "youtube-nocookie (±3s)" .-> YT["YouTube Embed"]
      Hooks -->|"Zero-GCP Mode"| Mem[("In-Memory Tab State + JSON Backup")]
    end

    subgraph BFF["3. Optional Self-Host (Cloud Run BFF)"]
      MW["Security · Rate Limit · Auth"] --> Routes["study · source · automation Routes"]
      Routes --> Services["config · validators"]
    end

    subgraph Cloud["Google Cloud (Self-Host)"]
      FBAuth["Firebase Auth"]
      FS[("Firestore (Deny-All Client Rules)")]
    end

    AI -->|"Copy Prompt → Paste JSON"| UI
    Skill -->|"JSON Pack / Offline HTML"| UI
    Agent -->|"Fail-Closed Bearer (/api/automation/*)"| MW
    Hooks -->|"Self-Host (Bearer ID Token)"| MW
    MW -. "verifyIdToken" .-> FBAuth
    Routes -->|"Admin SDK (ownerId)"| FS
```

### Directory Layout

```text
domain-lingo/
├── server.js          # Production Express entry point (Firebase Admin SDK)
├── server/            # BFF composition root, middleware, routes, services, devServer & tests
├── src/               # React PWA: domain logic, SRS, quiz, TTS, API client, hooks, UI
├── scripts/           # dev-local runner, dist hygiene check, standalone HTML deck builder
├── skills/            # Portable AI agent skill (`domain-lingo-deck`) for no-webapp decks
├── firestore.rules    # Client deny-all security rules
├── AGENTS.md          # Engineering playbook, invariants, TDD & deploy SOP
└── LICENSE            # MIT
```

## Development & Release Workflow

Every change progresses through isolated zero-GCP local verification before touching GitHub Pages or production Cloud Run traffic:

```mermaid
flowchart LR
    subgraph Local["1. Local Dev (Zero-GCP)"]
      SB["Small Sandbox (build:sandbox)"]
      STG["Local Staging (dev:local)"]
    end

    Gate["2. Pre-Push Gate (bun run prepush)"]

    subgraph Git["3. Push to main (GitHub Actions)"]
      CI["CI Verification (domain-lingo-ci.yml)"]
      Pages["GitHub Pages Auto-Deploy (Local Player)"]
    end

    subgraph Release["4. Cloud Run Two-Stage Release"]
      Prev["Stage 1: Preview Tag (0% Traffic)"]
      Verify["Mobile & Desktop Verification"]
      Prod["Stage 2: Production Release (100% Traffic)"]
    end

    SB --> Gate
    STG --> Gate
    Gate -->|"Pass"| CI
    Gate -->|"Pass"| Pages
    CI -->|"Green"| Prev
    Prev --> Verify
    Verify -->|"Sign-off"| Prod
```

| Stage | Command / Trigger | Purpose | Needs GCP? |
|---|---|---|---|
| **Small Sandbox** | `bun run build:sandbox` | Single-file offline HTML UI / deck preview | No |
| **Local Staging** | `bun run dev:local` | Full-stack React + Express BFF + `InMemoryFirestore` (`Owner` / `Friend` / `Stranger 403`) | No |
| **Pre-Push Gate** | `bun run prepush` | Vitest (unit / E2E / red-team / DAG guards), `tsc`, `eslint firestore.rules`, `vite build`, `verify:dist` | No |
| **GitHub Pages** | Auto on push to `main` | Public Zero-GCP Local Player (`dongclin.github.io/ai-slop/domain-lingo/`) | No |
| **Cloud Run Preview** | `gcloud alpha run deploy ... --no-traffic --tag=preview` | 0% traffic mobile & desktop verification with real Firebase Auth + Firestore | Yes |
| **Production Release** | `gcloud run services update-traffic ... --to-revisions=<rev>=100` | Promote verified revision to 100% traffic + verify `/` (`200`) and `/api/me` (`401`) | Yes |

## Self-Host Deployment (Two-Stage Cloud Run)

1. **Create gitignored local config**: `cp .env.example .env.local` and `cp .firebaserc.example .firebaserc`.
2. **Deploy deny-all Firestore rules**: `firebase deploy --only firestore:rules`.
3. **Grant IAM roles** to your Cloud Run service account: `roles/datastore.user` and `roles/firebaseauth.viewer`. Restrict the Firebase Web API key to `identitytoolkit.googleapis.com` and `securetoken.googleapis.com`.
4. **Run the two-stage release SOP** (0% traffic `preview` tag → mobile/desktop verification → 100% promotion) documented in [`AGENTS.md §5`](./AGENTS.md#5-versioning--two-stage-cloud-run-deploy).

> **Compliance note**: Intended for personal study and small allowlisted deployments. Users are responsible for respecting content copyrights and third-party terms ([YouTube Terms of Service](https://www.youtube.com/t/terms), [Google Privacy Policy](https://policies.google.com/privacy)).

## License

[MIT](./LICENSE)
