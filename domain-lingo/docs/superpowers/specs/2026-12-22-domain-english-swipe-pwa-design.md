# Design Document: Domain English Output Swipe PWA (v1)

> **Historical Notice (v1 Spec):** This document records the original v1 design. The current production architecture (v2.3+) has evolved into a bilingual **English & Japanese** PWA powered by a **Zero-Trust Express BFF** (`firestore.rules` client deny-all), Vertex AI IAM ADC, and a Zero-GCP Local E2E staging workflow. See [`2026-12-24-local-e2e-and-yt-compliance-design.md`](./2026-12-24-local-e2e-and-yt-compliance-design.md) and [`AGENTS.md`](../../../AGENTS.md) for the current architecture.

**Date:** 2026-12-22
**Status:** Superseded by v2.x (Kept for Historical Reference)
**Size:** Project (Mobile-first PWA + Modular Architecture + Google Cloud Run / Firebase Auth / Firestore + Google Sheets Card Bank)

---

## 1. Intent & The Why

The user wants to continuously feed domain-specific English materials (such as technical podcasts, YouTube videos, and articles—starting with AI Engineering / Software Architecture) and build **active output fluency (輸出表達)** during very short, fragmented spare moments on their **mobile phone** (1–3 minute windows like commuting or waiting).

Standard vocabulary flashcards ("English word → Chinese definition") fail this goal because they train shallow passive recognition, strip expressions of conversational framing, and invite mindless swiping. Instead, this app turns domain materials into **output-first, scenario-driven swipe cards** with an instant **Compact / Detail mode toggle**, backed by a **private, human-editable Google Sheet** in v1 and deployed as a **live mobile PWA on Google Cloud**, with **strictly decoupled module boundaries** so v2 features (such as pasting a YouTube URL on the home screen for automatic AI extraction and topic classification) plug in cleanly without rewriting core logic or UI.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **One-handed mobile output training:** Each card takes ~10–15 seconds with zero typing: read a Chinese real-world speaking intent + cloze blank → recall mentally (with optional progressive hint) → tap to flip & listen → swipe Left ("想不起來") or Right ("講得出來").
- **Compact vs. Detail mode toggle (`精簡模式` / `詳細模式`):** Persistent pill switch in the study header so the same deck works for 30-second speed drills and 5-minute deep nuance study.
- **Live mobile PWA on Google Cloud:** Deployed to Cloud Run with HTTPS (installable via iOS/Android "Add to Home Screen"), Firebase Auth (Google Sign-In), and Firestore Enterprise so cards, review progress, and preferences sync seamlessly across phone and desktop.
- **Private Google Sheet as the v1 editorial card bank:** A new private spreadsheet (`Domain English Card Bank`) created via `gsheets` CLI and pre-populated with output-first cards distilled from *Syntax #1064: Poteto's secret to quality AI Code*. The user can edit cards in Sheets anytime and pull updates into the app via client-side Google Identity Services (GSI) with least-privilege `spreadsheets.readonly` scope.
- **Clean modular extensibility:** Strict separation across 7 TypeScript modules (`domain`, `scheduler`, `sources`, `storage`, `ingestors`, `audio`, `ui`) so v2 features (e.g., Approach A's YouTube URL → Gemini auto-ingestor, FSRS scheduler, Cloud TTS) drop in as new adapters.

### Non-Goals (v1)
- In-app automatic YouTube transcript fetching + LLM card generation (deferred to v2; the `MaterialIngestor` interface and `+ 新增教材` UI entry point are built in v1 with a JSON-pack paste/import adapter).
- Typing tests, speech-to-text pronunciation grading, or multi-user social/leaderboards.
- Native iOS/Android App Store binaries.

### Anti-Goals (What Would Make This a Failure)
- **Passive dictionary cards:** Isolated English words on the front without speaking intent/context.
- **High friction on mobile:** Typing requirements, small tap targets, laggy drag physics, or hourly OAuth re-auth popups during routine daily swiping.
- **Publicly exposing the user's private Google Sheet:** Sharing the sheet via a public link is forbidden.
- **Tangled architecture:** Coupling Google Sheets API calls, Firestore SDKs, or SRS math inside UI components.
- **Tech-stack clutter in UI copy:** User-facing text must focus purely on English learning (no "Powered by Firestore/Cloud Run" banners).

---

## 3. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
| :--- | :--- | :--- | :--- |
| **A: Fully Automated Cloud PWA (YouTube + Gemini API)** | Hosted PWA + Firestore + backend that fetches YouTube transcripts and calls Gemini API when a link is pasted on the home screen. | Best 1-tap automation, but requires user-managed Gemini API key/billing and transcript fallback handling upfront. | Deferred to v2 (enabled by `MaterialIngestor` seam) |
| **B: Google Sheets Card Bank + Modular Cloud PWA** | Live Cloud Run PWA + Firebase Auth + Firestore; reads curated cards from a private Google Sheet via GSI `spreadsheets.readonly` and caches/merges them in Firestore alongside in-app imported cards. | Zero external LLM API key; highest card quality curated in chat; human-editable spreadsheet; zero hourly OAuth friction during daily swiping; clean path to v2. | **Selected for v1** |
| **C: Static Local-Only Prototype** | Zero-backend static page with `localStorage` state and manual paste import. | Fastest throwaway build, but no cross-device phone sync or live Google Sheets integration. | Rejected |

**Why Approach B won:** The user chose Approach B to avoid external LLM API overhead while leveraging Google Sheets as an inspectable card bank, confirmed Google Cloud deployment for live mobile access, and explicitly prioritized clean module boundaries for future expansion.

---

## 4. User Experience & Functional Design

### 4.1 Card Interaction Loop (Output-First)
1. **Front of Card (Recall Prompt):**
   - Header metadata: Domain Topic badge (e.g., `AI Engineering`) + session counter (`3 / 12`).
   - **Chinese Speaking Intent (`scenario_zh`)**: Concrete real-world situation (e.g., *"開會提醒團隊：別在產品還沒定型前，就把架構規則定死。"*).
   - **Cloze Sentence (`cloze_en`)**: Target English sentence with the core domain phrase blanked out (`"We don't want to ____ ____ on something that isn't ready to be so rigid."`).
   - **Progressive Hint Button (`💡 首字母提示`)**: Optional tap reveals first letters / word lengths (`p___ c_______ o_`) without flipping.
2. **Flip (Tap Card Body or `Space`):**
   - Smooth 3D flip (or clean crossfade respecting `prefers-reduced-motion`).
   - **Compact Mode (`精簡模式`) Back:**
     - Highlighted core expression (`answer_phrase`)
     - Complete natural sentence (`full_sentence_en`) with the expression emphasized
     - One-tap **Audio button (`🔊`)** with speed toggle (`1.0x` / `0.85x`) for shadowing
   - **Detail Mode (`詳細模式`) Back** (includes everything in Compact Mode, plus):
     - **Contrast Box (`🆚 一般講法 vs. 領域內行講法`)**: Side-by-side comparison against `plain_en`.
     - **Nuance & Register Note (`💡 語氣與使用時機`)**: `nuance_zh`.
     - **Source Reference (`📌 來源`)**: `source_title` + clickable timestamp link (`source_url`) to jump straight to that moment in the YouTube video.
3. **Swipe / Rate:**
   - **Swipe Left (or `✕` / Left Arrow):** *"想不起來"* — card flies left with warm coral stamp, re-queues 3–5 cards later within the same session, and resets its SRS interval.
   - **Swipe Right (or `✓` / Right Arrow):** *"講得出來"* — card flies right with emerald stamp, records recall, and advances the card's next review interval.
   - **Undo (`↩`)**: Reverts the previous swipe within the active session.

### 4.2 Compact / Detail Toggle (`精簡 / 詳細`)
- Persistent segmented toggle (`精簡` | `詳細`) in the top bar of the study screen.
- Updates the visible card immediately without resetting card position or session state.
- Saved in user preferences (Firestore `userPreferences/{uid}`).

### 4.3 Home, Sync & Deck Selection
- **First-Visit / No Login Wall:** Renders the full interactive home and study experience immediately using the bundled *Syntax #1064* preview deck; prompts Google Sign-In on first save/swipe-persist, sync, or import (and automatically seeds the user's Firestore `cards` collection on first sign-in if empty).
- **Quick Start CTA:** `"開始今日複習 (N 張待複習)"` — 1 tap to enter the due/unmastered queue.
- **Domain Topic Chips & Source Filter:** Filter by `topic` (e.g., `全部`, `AI Engineering`) or by `source_title` (e.g., `Syntax #1064`), showing due vs. mastered counts.
- **Sync from Google Sheet Button (`🔄 同步 Google 試算表`):** Triggers client-side GSI (`spreadsheets.readonly`) on demand, fetches the user's private `Domain English Card Bank` spreadsheet by configured Spreadsheet ID, upserts rows into Firestore `cards` (keyed by deterministic `card.id`), and shows last-synced timestamp.
- **`+ 新增教材` Entry (v2 Extension Seam):** Opens a drawer where v1 supports pasting a structured JSON card pack (validated by `JsonPasteIngestor` and persisted to Firestore `cards`). In v2, adding a YouTube URL tab drops into the exact same drawer using a new `YouTubeAiIngestor` adapter.

---

## 5. Modular System Architecture

The application is strictly divided into 7 decoupled layers with TypeScript interfaces so any provider can be swapped or added independently:

```text
src/
├── domain/          # Pure types, validation & cloze-hint helpers (zero external deps)
│   └── types.ts     # Card, ReviewRecord, UserPreferences, DisplayMode, SwipeOutcome, CardOrigin
├── scheduler/       # Pure spaced-repetition & in-session queue engine
│   ├── interface.ts # ReviewScheduler { buildSessionQueue, recordReview }
│   └── leitner.ts   # v1: in-session re-queue + Leitner intervals (1d/3d/7d/14d/30d)
├── sources/         # Read-only external card loaders
│   ├── interface.ts # CardSource { id, fetchCards }
│   ├── sheets.ts    # v1: Google Sheets REST v4 adapter (dynamic tab lookup, canonical parser)
│   └── seed.ts      # Syntax #1064 initial output-first card deck (18–24 cards)
├── storage/         # Persistent app repositories (Firestore-backed)
│   ├── interface.ts # CardRepository & ProgressRepository interfaces
│   └── firestore.ts # Named Firestore Enterprise DB implementation + structured error info
├── ingestors/       # Extension seam for Approach A (material -> CardDraft[])
│   ├── interface.ts # MaterialIngestor { id, label, canHandle, ingest }
│   └── jsonPaste.ts # v1: JSON card-pack validator & parser
│                    # v2 (future): youtubeGemini.ts plugs in here without UI/storage rewrites
├── audio/           # Speech/TTS abstraction
│   ├── interface.ts # SpeechService { speak, stop, isSupported }
│   └── webSpeech.ts # v1: Browser Web Speech API (en-US, rate control)
├── services/        # Auth & Workspace token coordination
│   ├── firebase.ts  # Firebase App, Auth (GoogleAuthProvider), named Firestore DB
│   └── googleAuth.ts# Browser GSI token manager (in-memory cache only, 5-min buffer, spreadsheets.readonly)
└── ui/              # Mobile-first PWA views (depend ONLY on interfaces via container)
    ├── HomeView.tsx
    ├── StudyView.tsx
    ├── SwipeCard.tsx
    ├── ModeToggle.tsx
    └── ImportDrawer.tsx
```

### Architectural Calls Settled During Design Review
1. **Single-user personal scope with clean owner-scoped Firestore rules:** Each user's documents in Firestore (`cards`, `reviews`, `userPreferences`) are strictly scoped to `ownerId == request.auth.uid`, ensuring privacy without hardcoding a single email into client code.
2. **Firestore as the daily runtime store + On-Demand Google Sheets Sync (solves 1-hour mobile OAuth expiry):**
   - Daily mobile swiping reads cards and review records directly from Firestore under Firebase Auth's persistent session—no hourly Google Sheets OAuth popups on iOS/Android.
   - Syncing new/edited cards from the private Google Sheet happens on demand via client-side GSI (`spreadsheets.readonly`, in-memory token cache only, fixed Spreadsheet ID stored in `userPreferences` with the newly created Sheet ID as default).
3. **Unified Card Persistence for Sheets + `+ 新增教材` (Prepares v2):**
   - Both Google Sheets sync (`origin: 'sheets'`) and `+ 新增教材` JSON imports (`origin: 'json_import'`) upsert into the unified Firestore `cards` collection keyed by `${uid}_${card.id}` (with deterministic `card.id` so editing text in Google Sheets updates card content while preserving review history in `reviews`).
   - Keeps `GoogleSheetsSource` strictly read-only (`spreadsheets.readonly`), requires zero write permissions on the spreadsheet, and matches the exact write path future v2 `YouTubeAiIngestor` will use.
4. **Initial Sheet & Dataset Creation Included in Build Scope:**
   - The `Domain English Card Bank` Google Sheet does not exist yet. Implementation will create it via the connected `gsheets` CLI, set up the `Cards` and `Sources` tabs, and populate it (alongside `src/sources/seed.ts`) with ~20 curated, output-first cards distilled from the *Syntax #1064* transcript already collected in this conversation.

---

## 6. Data Schemas

### 6.1 Google Sheets Canonical Schema (`Domain English Card Bank`)

**Tab 1: `Cards`** (Single source of truth across all domains; avoid hardcoding `'Sheet1'` in the Sheets API client—resolve tab title dynamically or target `'Cards'!A1:N500` after metadata check.)

| Col | Header | Required | Example |
| :-: | :--- | :-: | :--- |
| A | `id` | Yes | `syntax1064-01` |
| B | `topic` | Yes | `AI Engineering` |
| C | `source_title` | Yes | `Syntax #1064 - Poteto's secret to quality AI Code` |
| D | `source_url` | No | `https://youtu.be/oUxt3qG3QvE?t=715` |
| E | `timestamp` | No | `11:55` |
| F | `scenario_zh` | Yes | `開會提醒團隊：別在產品還沒定型前，就把架構規則定死` |
| G | `cloze_en` | Yes | `We don't want to ____ ____ on something that isn't ready to be so rigid.` |
| H | `answer_phrase` | Yes | `pour concrete on` |
| I | `full_sentence_en` | Yes | `We don't want to pour concrete on something that isn't ready to be so rigid.` |
| J | `plain_en` | No | `make the architecture too fixed too early` |
| K | `nuance_zh` | No | `比喻「澆水泥定型」，常用於架構或流程設計，語氣生動且不帶指責感。` |
| L | `card_type` | No | `metaphor` (`term` \| `metaphor` \| `frame`) |
| M | `status` | Yes | `active` (`active` \| `archived`) |
| N | `created_at` | Yes | `2026-12-22` |

**Tab 2: `Sources`**
Columns: `source_slug`, `topic`, `title`, `url`, `card_count`, `added_at`.

### 6.2 Firestore Enterprise Collections (Flat Top-Level, `ownerId`-Scoped)
- **`cards/{docId}`** (`docId = ${ownerId}_${cardId}`): stores normalized card fields + `ownerId`, `cardId`, `origin` (`'seed' | 'sheets' | 'json_import'`), `updatedAt`.
- **`reviews/{docId}`** (`docId = ${ownerId}_${cardId}`): stores `ownerId`, `cardId`, `box` (0..5), `streak`, `lapses`, `nextReviewAt`, `lastReviewedAt`.
- **`userPreferences/{uid}`**: stores `ownerId`, `displayMode` (`'compact' | 'detail'`), `speechRate` (`0.85 | 1.0`), `spreadsheetId`, `lastSyncedAt`.

Security rules (`firestore.rules`) enforce `request.auth != null && resource.data.ownerId == request.auth.uid` (and `request.resource.data.ownerId == request.auth.uid` on create/update) across all three collections, audited to >= 4/5 before deployment.

---

## 7. Deployment & Google Cloud Architecture

- **Platform:** Google Cloud Starter Tier (or user's active GCP project) — **Cloud Run** (Node.js static + Express server serving the built Vite PWA, listening on `process.env.PORT || 8080`, no custom `Dockerfile`), **Firebase Auth** (Google Sign-In), **Firestore Enterprise** (named database with `--free-tier-limited` on Starter Tier), and **Google Sheets API** (pre-enabled on Starter Tier, accessed client-side via GSI `spreadsheets.readonly` using `VITE_GOOGLE_CLIENT_ID`).
- **Authorized Domains:** Cloud Run service URL(s) and `http://localhost` registered in Firebase Auth providers before handing over the live URL.
- **Offline Resilience:** Firestore Web SDK handles local state/caching while PWA service worker caches app shell assets so cards remain swipeable during brief subway dead zones.

---

## 8. Constraints & Open Decisions Left to Builder

### Constraints
- Mobile viewport primary target: 375px–430px width, 60fps swipe drag physics (`touch-action: none` on active card, pointer capture, safe-area inset padding for iOS notch/home indicator).
- Traditional Chinese (`zh-TW`) UI copy for controls/explanations; crisp high-legibility typography for English sentences.
- Zero hardcoded mock/guest persistence fallbacks when unauthenticated; prompt Google Sign-In cleanly on save/sync actions.
- All Workspace OAuth tokens strictly cached in memory only (never `localStorage`/`sessionStorage`/IndexedDB).

### Explicitly Left to the Builder
- Specific React UI/styling libraries (e.g., React + Vite + TypeScript + Tailwind CSS + pointer-event swipe engine) and test runner (Vitest), provided strict TypeScript and the 7-module interface architecture are honored.
- Exact visual color palette, typography pairing, card shadow/tilt math, and swipe velocity/distance thresholds.
- Exact PWA icon artwork generation and Vite PWA manifest configuration.
- Exact Leitner interval multipliers beyond the `1d / 3d / 7d / 14d / 30d` baseline.
