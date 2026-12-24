# AGENTS.md — `ai-slop` Monorepo Guide

This repository hosts independent applications, each in its own top-level directory. Read this file first, then read `<app-name>/AGENTS.md` before changing code or deploying.

## Repository Map

| Directory | App | Playbook | CI Workflow |
|---|---|---|---|
| `domain-lingo/` | Domain Lingo (EN / JA Flashcard PWA) | [`domain-lingo/AGENTS.md`](./domain-lingo/AGENTS.md) | [`.github/workflows/domain-lingo-ci.yml`](./.github/workflows/domain-lingo-ci.yml) |

## Global Rules

1. **Folder isolation**: Treat each top-level app as a standalone codebase. Never edit files outside the target app directory (except updating root `README.md`, root `AGENTS.md`, or `.github/workflows/<app>-ci.yml` when adding/renaming an app). Do not add root-level workspaces or shared lockfiles.
2. **No PII or secrets**: Never commit personal emails, GCP project IDs/numbers, Firebase API keys, private Sheet/Doc IDs, service account keys, `.env.local`, `.firebaserc`, or `firebase-applet-config.json`. Keep only `.example` templates in Git and inject real values at build/deploy time.
3. **Path-scoped CI**: Put each app's CI in `.github/workflows/<app-name>-ci.yml` with `paths: ['<app-name>/**', '.github/workflows/<app-name>-ci.yml']` and `defaults.run.working-directory: <app-name>`.
4. **Adding a new app**: Create `<new-app>/` with its own `README.md` and `AGENTS.md`, add a row to root `README.md` and `AGENTS.md`, and add `.github/workflows/<new-app>-ci.yml`.
5. **Cloud operations (`/bro` rule)**: Before running any cloud deploy or infra command (`gcloud`, `wrangler`, etc.), briefly explain in friendly Traditional Chinese what the command does and its impact.
6. **TDD and pre-push verification**: Follow the target app's `<app-name>/AGENTS.md` TDD rules (minimal, high-signal tests first) and pass its mandatory pre-push command (e.g. `bun run prepush`) before every `git push`.
