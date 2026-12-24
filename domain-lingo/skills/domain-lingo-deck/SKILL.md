---
name: domain-lingo-deck
description: Use when turning a YouTube link, transcript, or study notes into a standalone offline Domain Lingo flashcard HTML deck or importable JSON pack without deploying a web app or setting up GCP.
---

# Domain Lingo Standalone Deck

Generate a compliant `Card[]` JSON deck (pasteable into Domain Lingo's Import Drawer) and compile it into a self-contained single-file Domain Lingo HTML app (60fps swipe, Leitner SRS, 4-choice quiz, EN/JA workspaces, Light/Dark mode, and `±3s` YouTube clip shadowing)—with zero GCP setup and zero deployment.

## Non-Negotiable Rules

1. **No YouTube scraping — ever.** Never run `yt-dlp`, `youtube-transcript-api`, `/youtubei/v1`, or `/watch` HTML scrapers—even under time pressure or when the user says "pull the captions."
   - **Allowed**: Official YouTube oEmbed (`https://www.youtube.com/oembed?url=<encoded_url>&format=json`) for video title lookup, and official Google AI Studio Gemini API (`generativelanguage.googleapis.com`) using `file_data.file_uri` when `GEMINI_API_KEY` is configured.
   - Never reproduce full copyrighted song lyrics or long verbatim text; keep `fullSentenceEn` to a concise single spoken sentence.
2. **Never hand-code a custom flashcard HTML UI.** Always compile the real React app with `scripts/build-sandbox.mjs --cards`.
   - If `domain-lingo/` is not present in the workspace, output the validated `Card[]` JSON inside a single ```` ```json ```` block (pasteable into Domain Lingo's Import Drawer) and give the exact `build-sandbox.mjs --cards` command—never write a substitute vanilla HTML/CSS/JS flashcard app.
3. **Zero PII, zero leaked secrets, clean repo.** Never print `GEMINI_API_KEY` or pass it in URL query strings (use the `x-goog-api-key` header). Write intermediate JSON outside Git (e.g. `/tmp/` or scratch dir) and remove `dist-sandbox/` after building.

## Input Routing (Check AI Studio First)

Always resolve the video title via official oEmbed first when a YouTube URL is provided:

```bash
curl -fsS --max-time 5 "https://www.youtube.com/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D<VIDEO_ID>&format=json" | jq -r '.title // empty'
```

Then pick the first matching route:

1. **User supplied transcript, notes, or JSON**: Generate/validate `Card[]` JSON directly from their input. (If `< 4` lines, build immediately and note that 4-choice quiz needs `>= 4` cards in the same language.)
2. **YouTube URL only + AI Studio key is set** (verify via `test -n "${GEMINI_API_KEY_DIRECT:-}${GEMINI_API_KEY:-}" && echo set || echo unset`):
   - Call official Google AI Studio (`https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent`) trying `gemini-3.5-flash` first (fallback to `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` on HTTP `503`/`404`). Pass `x-goog-api-key: ${GEMINI_API_KEY_DIRECT:-$GEMINI_API_KEY}`, `contents[0].parts` containing `{ "file_data": { "file_uri": "https://www.youtube.com/watch?v=<VIDEO_ID>" } }` plus the Card JSON Contract prompt, and `generationConfig: { temperature: 0.3, responseMimeType: "application/json" }`.
   - Normalize and validate the returned `Card[]` JSON (ensure canonical `sourceUrl`, uniform `topic`/`sourceTitle`, single contiguous `answerPhrase`, and `"____"` in `clozeEn`).
   - If the API returns `API_KEY_INVALID`, report it clearly and ask the user to save their AI Studio `AQ.` key via a `raw_secret` credential card (`env-var="GEMINI_API_KEY_DIRECT"`; never ask them to paste secrets in chat).
3. **YouTube URL only + no AI Studio key is set**:
   - Offer the secure `raw_secret` credential card (`env-var="GEMINI_API_KEY_DIRECT"`) **and** immediately provide a ready-to-copy External AI Prompt (pre-filled with the oEmbed `sourceTitle`, unified `topic`, `language`, and Card JSON Contract) so the user can paste it into Gemini / AI Studio and paste the returned JSON back here or into Domain Lingo's Import Drawer.

## Card JSON Contract

All cards in one deck share **one unified `topic`** and **one unified `sourceTitle`**.

| Field | Rule |
|---|---|
| `id` | Unique, `^[a-zA-Z0-9._-]{1,100}$` (no `..` or `__`), e.g. `yt-<videoId>-01` |
| `topic` | **Single uniform tag** for every card in the batch (e.g. `AI Engineering`, `日常口語`) |
| `language` | `"en"` or `"ja"` (JA-only decks auto-open in the Japanese workspace) |
| `sourceTitle` | Clean video/material title (from oEmbed or user) |
| `sourceUrl` | Canonical `https://youtu.be/<11-char-id>?t=<startSec>` (or `""` if no video) |
| `timestamp` / `endTimestamp` | `MM:SS` start and end of the sentence (drives `±3s` clip shadowing; default `+6s` if end omitted) |
| `scenarioZh` | Concise Taiwan Traditional Chinese **speaking context / intent** (not a literal translation) |
| `answerPhrase` | **One contiguous phrase** appearing verbatim in `fullSentenceEn`; never join phrases with `/` |
| `fullSentenceEn` | Concise, natural single spoken sentence (filler words removed) |
| `clozeEn` | `fullSentenceEn` with `answerPhrase` replaced by a single uniform `"____"` |
| `plainEn` | EN: simpler plain-English paraphrase. JA: `"平假名讀音｜較白話日文說法"` |
| `nuanceZh` | Register, tone, and when native speakers use it (Taiwan Traditional Chinese) |
| `cardType` | `"term"` \| `"metaphor"` \| `"frame"` |

## Build & Deliver

1. Write validated `Card[]` JSON to a scratch path outside Git (e.g. `/tmp/deck-cards.json`).
2. If `domain-lingo/` is present, compile the standalone HTML and clean up:
   ```bash
   test -d node_modules || bun install
   node scripts/build-sandbox.mjs --cards /tmp/deck-cards.json /path/to/deck.html
   rm -rf dist-sandbox
   ```
3. Verify output HTML contains `window.__DOMAIN_LINGO_SANDBOX__ = true` and `window.__DOMAIN_LINGO_INITIAL_CARDS__`, has zero external `<script src=` tags, and `git status` is clean.
4. **Deliver for Mobile & Desktop (with full YouTube `±3s` clip playback)**:
   - **Mobile users / zero-terminal path**: Give the user the validated `Card[]` JSON block to paste into the public zero-GCP Local Player (`https://dongclin.github.io/ai-slop/domain-lingo/`). It runs **strictly in-memory per tab** (zero `localStorage` card persistence—clears on reload or tab close; users can tap **匯出 JSON 備份** to save a deck) and supports full `±3s` YouTube clip shadowing.
   - **Desktop local machine**: Serve the compiled HTML via `http://localhost` so YouTube embeds have a valid HTTP origin (not `origin = null` / Error 150/153):
     ```bash
     python3 -m http.server 8765 --directory /path/to/output_dir
     ```
   - **Remote cloud VM**: Deliver the standalone `.html` Artifact (swipe, quiz, Light/Dark mode, TTS, and direct `原片` YouTube links work immediately) plus the JSON block for the public Local Player or local `http.server` command.
   - *(Privacy note: Google AI Studio Free Tier inputs may be used by Google to improve products; advise Paid Tier or manual text for private notes.)*

## Red Flags — STOP

| Rationalization | Rule |
|---|---|
| "Quick `yt-dlp` / `youtube-transcript-api` fetch" | Prohibited. Use `GEMINI_API_KEY_DIRECT` (AI Studio), user text, or the copy-paste Prompt. |
| "Hand-write a lightweight HTML file so it's faster" | Never rebuild the wheel. Always run `scripts/build-sandbox.mjs --cards` (or emit JSON if repo is absent). |
| "Just double-click the `.html` file (`file://`) to play YouTube clips" | `file://` and opaque iframes have `origin = null` and trigger YouTube Error 150/153. Serve via `http://localhost` locally (or use `YT ↗` deep-link). |
| "Combine idioms with `/` in `answerPhrase`" | Breaks cloze matching and quiz highlights. Keep one contiguous phrase verbatim in `fullSentenceEn`. |
| "Put `GEMINI_API_KEY` in `?key=` or echo it to debug" | Never print secrets; always pass via `x-goog-api-key` header and check with boolean `test -n`. |
