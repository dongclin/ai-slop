# AGENTS.md — `ai-slop` Monorepo Master Guide

This repository (`ai-slop`) hosts multiple **independent** AI-built applications, each in its own top-level directory.

Read this root guide first, then immediately read the target app's own `<app-name>/AGENTS.md` before modifying code or running deploy commands.

---

## 1. Repository Map

| Directory | App | Playbook | CI Workflow |
|---|---|---|---|
| `domain-lingo/` | Domain Lingo (EN/JA Zero-Trust Flashcard PWA) | [`domain-lingo/AGENTS.md`](./domain-lingo/AGENTS.md) | [`.github/workflows/domain-lingo-ci.yml`](./.github/workflows/domain-lingo-ci.yml) |

---

## 2. Global Rules (Apply to Every Project)

1. **Strict Folder Isolation**:
   - Treat each top-level app directory as a standalone codebase with its own runtime, dependencies, and tests.
   - **Never** modify files outside the app directory the user asked to work on (except updating root `README.md`, root `AGENTS.md`, or `.github/workflows/<app>-ci.yml` when adding/renaming an app).
   - **Do not** introduce root-level `package.json` workspaces or shared lockfiles across heterogeneous apps.
2. **Zero PII & Zero Secrets (Public Repository)**:
   - NEVER commit personal emails, real GCP project IDs/numbers, Firebase API keys, real Google Sheet/Doc IDs, service account keys, `.env.local`, `.firebaserc`, or `firebase-applet-config.json`.
   - Always use `.env.example` / `.firebaserc.example` placeholders and inject real values at build or deploy time only.
3. **Path-Filtered GitHub Actions**:
   - Put each app's CI in `.github/workflows/<app-name>-ci.yml` with `paths: ['<app-name>/**', '.github/workflows/<app-name>-ci.yml']` and `defaults.run.working-directory: <app-name>` so changes to one app never break or trigger another.
4. **Adding a New App**:
   - Create `<new-app>/` at the repo root with its own `README.md` and `AGENTS.md`.
   - Add a row to root `README.md` and root `AGENTS.md`.
   - Add a path-scoped workflow in `.github/workflows/<new-app>-ci.yml`.
5. **Cloud Operations (`/bro` Rule)**:
   - Before running any cloud deployment or infrastructure command (`gcloud`, `wrangler`, etc.), briefly explain to the user in friendly Traditional Chinese what the command does and its impact.
6. **TDD & Mandatory Pre-Push Verification**:
   - Before modifying code or running `git push`, follow the target app's `<app-name>/AGENTS.md` TDD guidelines (minimal, high-signal tests first) and run its mandatory pre-push verification command (e.g., `bun run prepush`) until 100% green.
