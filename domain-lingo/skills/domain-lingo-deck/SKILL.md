---
name: domain-lingo-deck
description: Use when turning a YouTube link, transcript, or study notes into a standalone offline Domain Lingo flashcard HTML deck or importable JSON pack without deploying a web app or setting up GCP.
---

# Domain Lingo Standalone Deck

Generate a compliant `Card[]` JSON deck (pasteable into Domain Lingo's Import Drawer) and optionally compile it into a self-contained single-file Domain Lingo HTML app (60fps swipe, FSRS spaced repetition across `Learn → Quiz → Cloze → Free Recall`, Light/Dark mode, and `±3s` YouTube clip shadowing)—with zero GCP setup and zero deployment.

## Non-Negotiable Rules

1. **No YouTube scraping — ever.** Never run `yt-dlp`, `youtube-transcript-api`, `/youtubei/v1`, or `/watch` HTML scrapers.
   - **Allowed**: Official YouTube oEmbed (`https://www.youtube.com/oembed?url=<encoded_url>&format=json`) for video title lookup, and official Google AI Studio Gemini API (`generativelanguage.googleapis.com`) using `file_data.file_uri` when `GEMINI_API_KEY_DIRECT` (or `GEMINI_API_KEY`) is set.
   - Never reproduce full copyrighted song lyrics or long verbatim text; keep `fullSentenceEn` to a concise single spoken sentence.
2. **Never hand-code a custom flashcard HTML UI.** Always compile the real React app with `scripts/build-sandbox.mjs --cards`. If `domain-lingo/` is absent, output the validated `Card[]` JSON inside one ```` ```json ```` block plus the `build-sandbox.mjs --cards` command.
3. **Zero PII, zero leaked secrets, clean repo.** Never print API keys or pass them in URL query strings (always use the `x-goog-api-key` header). Write intermediate JSON outside Git (e.g. `/tmp/`) and remove `dist-sandbox/` after building.

## Input Routing (Check AI Studio First)

Resolve the video title via official oEmbed first when a YouTube URL is provided:

```bash
curl -fsS --max-time 5 "https://www.youtube.com/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D<VIDEO_ID>&format=json" | jq -r '.title // empty'
```

Pick the first matching route:

1. **User supplied transcript, notes, or JSON**: Generate/validate `Card[]` JSON directly. (If `< 4` items, build immediately and note that 4-choice quiz needs `>= 4` cards.)
2. **YouTube URL only + AI Studio key is set** (`test -n "${GEMINI_API_KEY_DIRECT:-}${GEMINI_API_KEY:-}" && echo set || echo unset`):
   - Call `https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent` trying `gemini-3.5-flash` first (fallback `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` on HTTP `503`/`404`). Pass `x-goog-api-key: ${GEMINI_API_KEY_DIRECT:-$GEMINI_API_KEY}`, `contents[0].parts` with `{ "file_data": { "file_uri": "https://www.youtube.com/watch?v=<VIDEO_ID>" } }` + the Card JSON Contract prompt, and `generationConfig: { temperature: 0.3, responseMimeType: "application/json" }`.
   - Normalize and validate the returned `Card[]` JSON (canonical `sourceUrl`, uniform `topic`/`sourceTitle`, single contiguous `answerPhrase`, `"____"` in `clozeEn`).
   - On `API_KEY_INVALID`, report clearly and offer a `raw_secret` credential card (`env-var="GEMINI_API_KEY_DIRECT"`; never ask for secrets in chat).
3. **YouTube URL only + no AI Studio key**:
   - Offer the `raw_secret` credential card (`env-var="GEMINI_API_KEY_DIRECT"`) **and** immediately provide a ready-to-copy External AI Prompt pre-filled with the oEmbed `sourceTitle`, unified `topic`, and Card JSON Contract.

## Card JSON Contract

All cards in one deck share **one unified `topic`** and **one unified `sourceTitle`**.

| Field | Rule |
|---|---|
| `id` | Unique, `^[a-zA-Z0-9._-]{1,100}$` (no `..` or `__`), e.g. `yt-<videoId>-01` |
| `topic` | **Single uniform tag** for every card in the batch (e.g. `AI Engineering`) |
| `language` | `"en"` |
| `sourceTitle` | Clean video/material title (from oEmbed or user) |
| `sourceUrl` | Canonical `https://youtu.be/<11-char-id>?t=<startSec>` (or `""` if no video) |
| `timestamp` / `endTimestamp` | `MM:SS` start and end of the sentence (drives `±3s` clip shadowing; default `+6s` if end omitted) |
| `scenarioZh` | Concise Taiwan Traditional Chinese **speaking context / intent** (not a literal translation) |
| `answerPhrase` | **One contiguous phrase** appearing verbatim in `fullSentenceEn`; never join phrases with `/` |
| `fullSentenceEn` | Concise, natural single spoken sentence (filler words removed) |
| `clozeEn` | `fullSentenceEn` with `answerPhrase` replaced by a single uniform `"____"` |
| `plainEn` | Simpler plain-English paraphrase |
| `nuanceZh` | Register, tone, and when native speakers use it (Taiwan Traditional Chinese) |
| `cardType` | `"term"` \| `"metaphor"` \| `"frame"` |

## Build & Deliver

1. Write validated `Card[]` JSON outside Git (e.g. `/tmp/deck-cards.json`).
2. If `domain-lingo/` is present, compile and clean up:
   ```bash
   test -d node_modules || bun install --frozen-lockfile
   node scripts/build-sandbox.mjs --cards /tmp/deck-cards.json /path/to/deck.html
   rm -rf dist-sandbox
   ```
3. Verify output HTML contains `window.__DOMAIN_LINGO_SANDBOX__ = true` and `window.__DOMAIN_LINGO_INITIAL_CARDS__`, zero external `<script src=` tags, and clean `git status`.
4. **Deliver for Mobile & Desktop**:
   - **Mobile / zero-terminal**: Give the validated `Card[]` JSON block to paste into the public zero-GCP Local Player (`https://dongclin.github.io/ai-slop/domain-lingo/`). State stays **strictly in-memory per tab** (zero `localStorage` card persistence; tap **匯出目前詞庫（JSON）** to save) with full `±3s` YouTube clip playback.
   - **Desktop local**: Serve the compiled HTML over loopback `http://127.0.0.1` so YouTube embeds have a valid HTTP origin without exposing files to your LAN (`python3 -m http.server 8765 --bind 127.0.0.1 --directory /path/to/output_dir`).
   - **Remote VM**: Deliver the `.html` Artifact plus the JSON block for the public Local Player. *(Note: Google AI Studio Free Tier inputs may be used by Google to improve products; advise Paid Tier or manual notes for private content.)*

## Red Flags — STOP

| Rationalization | Rule |
|---|---|
| "Quick `yt-dlp` / `youtube-transcript-api` fetch" | Prohibited. Use `GEMINI_API_KEY_DIRECT`, user text, or the copy-paste Prompt. |
| "Hand-write a lightweight HTML file" | Never rebuild the wheel. Always run `scripts/build-sandbox.mjs --cards` (or emit JSON if repo is absent). |
| "Open `file://` directly for YouTube clips" | `file://` / opaque iframes have `origin = null` (YouTube Error 150/153). Serve over `http://localhost` or use the Local Player. |
| "Combine idioms with `/` in `answerPhrase`" | Breaks cloze matching. Keep one contiguous phrase verbatim in `fullSentenceEn`. |
| "Put API key in `?key=` or echo it" | Never print secrets; always pass via `x-goog-api-key` header and check with boolean `test -n`. |
