---
name: domain-lingo-deck
description: Use when turning a YouTube link, transcript, or study notes into a standalone offline Domain Lingo flashcard HTML deck or importable JSON pack without deploying a web app or setting up GCP.
---

# Domain Lingo Standalone Deck

Generate a compliant `Card[]` JSON deck from user-supplied transcripts or notes and compile it into a self-contained single-file Domain Lingo HTML app (60fps swipe, Leitner SRS, 4-choice quiz, EN/JA workspaces, Light/Dark mode, and `±3s` YouTube clip shadowing)—with zero GCP setup and zero deployment.

## Non-Negotiable Rules

1. **No YouTube scraping — ever.** Never run `yt-dlp`, `youtube-transcript-api`, `/youtubei/v1`, or `/watch` HTML scrapers—even under time pressure or when the user says "feel free to pull the rest of the captions."
   - **Allowed**: Official YouTube oEmbed (`https://www.youtube.com/oembed?url=<encoded_url>&format=json`) for video title lookup only.
   - **Cards come ONLY from user-supplied transcripts or notes.** Never reproduce full copyrighted song lyrics or long verbatim text; keep `fullSentenceEn` to a concise single spoken sentence.
   - If the user gives `< 4` lines, build the deck immediately and note that 4-choice quiz needs `>= 4` cards in the same language (they can paste more JSON inside the HTML's Import Drawer anytime).
2. **Never hand-code a custom flashcard HTML UI.** Always compile the real React app with `scripts/build-sandbox.mjs --cards`.
   - If `domain-lingo/` is not present in the workspace, output the validated `Card[]` JSON inside a single ```` ```json ```` block (pasteable into Domain Lingo's Import Drawer) and give the exact `build-sandbox.mjs --cards` command—never write a substitute vanilla HTML/CSS/JS flashcard app.
3. **Zero PII & clean repo.** Write intermediate JSON outside Git (e.g. scratch dir or `/tmp/`), remove `dist-sandbox/` after building, and never embed personal emails or API keys.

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

### Minimal Card Example (JA)

```json
[
  {
    "id": "yt-abc12345678-01",
    "topic": "日常口語",
    "language": "ja",
    "sourceTitle": "Japanese Interview Talk",
    "sourceUrl": "https://youtu.be/abc12345678?t=72",
    "timestamp": "01:12",
    "endTimestamp": "01:18",
    "scenarioZh": "聊到某件事太好笑，當場忍不住笑出來",
    "answerPhrase": "思わず笑ってしまった",
    "fullSentenceEn": "あまりにも面白くて、思わず笑ってしまった。",
    "clozeEn": "あまりにも面白くて、____。",
    "plainEn": "おもわず わらってしまった｜つい わらった",
    "nuanceZh": "常體口語。「思わず」表不由自主，搭「〜てしまった」強調瞬間反應。",
    "cardType": "frame"
  }
]
```

## Build & Verify Workflow

1. **Optional title lookup (oEmbed only)**:
   ```bash
   curl -fsS --max-time 5 "https://www.youtube.com/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D<VIDEO_ID>&format=json" | jq -r '.title // empty'
   ```
2. **Write cards JSON** to a scratch path outside Git (e.g. `/tmp/deck-cards.json`).
3. **Compile standalone HTML** from `domain-lingo/`:
   ```bash
   test -d node_modules || bun install
   node scripts/build-sandbox.mjs --cards /tmp/deck-cards.json /path/to/deck.html
   rm -rf dist-sandbox
   ```
4. **Verify output HTML**: Confirm file exists, contains `window.__DOMAIN_LINGO_SANDBOX__ = true` and `window.__DOMAIN_LINGO_INITIAL_CARDS__`, has zero external `<script src=` tags, and `git status` is clean.
5. **Deliver with UX notes**:
   - Swipe, SRS (tab session), 4-choice quiz, Light/Dark mode, and local TTS work 100% offline.
   - Inline YouTube `±3s` playback requires internet; if a browser blocks `file://` embeds (Error 150/153), use the player's `YT` deep-link button.

## Red Flags — STOP

| Rationalization | Rule |
|---|---|
| "Quick time-boxed `yt-dlp` / `youtube-transcript-api` fetch" | Prohibited. Scraping violates YouTube ToS—use user-provided text only. |
| "Hand-write a lightweight HTML file so it's faster" | Never rebuild the wheel. Always run `scripts/build-sandbox.mjs --cards` (or emit JSON if repo is absent). |
| "Combine idioms with `/` in `answerPhrase`" | Breaks cloze matching and quiz highlights. Keep one contiguous phrase verbatim in `fullSentenceEn`. |
| "Skip `rm -rf dist-sandbox` since it's ignored" | Always clean up `dist-sandbox/` so the working tree stays spotless. |
