# AGENTS.md — `ai-slop` Monorepo Guide

This repository hosts independent applications, each in its own top-level directory. Read this file first, then read `<app-name>/AGENTS.md` before changing code or deploying.

## Repository Map

| Directory | App | Playbook | CI Workflow |
|---|---|---|---|
| `domain-lingo/` | Domain Lingo (Domain English Flashcard PWA) | [`domain-lingo/AGENTS.md`](./domain-lingo/AGENTS.md) | [`.github/workflows/domain-lingo-ci.yml`](./.github/workflows/domain-lingo-ci.yml) |

## Global Rules

1. **Folder isolation**: Treat each top-level app as a standalone codebase. Never edit files outside the target app directory (except updating root `README.md`, root `AGENTS.md`, `.agents/skills.json`, or `.github/workflows/<app>-ci.yml` when adding/renaming an app, registering workspace skills, or syncing its version). Do not add root-level workspaces or shared lockfiles.
2. **No PII or secrets**: Never commit personal emails, GCP project IDs/numbers, Firebase API keys, private Sheet/Doc IDs, service account keys, `.env.local`, `.firebaserc`, or `firebase-applet-config.json`. Keep only `.example` templates in Git and inject real values at build/deploy time.
3. **Path-scoped CI**: Put each app's CI in `.github/workflows/<app-name>-ci.yml` with `paths: ['<app-name>/**', '.github/workflows/<app-name>-ci.yml']` and `defaults.run.working-directory: <app-name>`.
4. **Adding a new app**: Create `<new-app>/` with its own `README.md` and `AGENTS.md`, add a row to root `README.md` and `AGENTS.md`, and add `.github/workflows/<new-app>-ci.yml`.
5. **TDD and pre-push verification**: Follow the target app's `<app-name>/AGENTS.md` TDD rules (minimal, high-signal tests first) and pass its mandatory pre-push command (e.g. `bun run prepush`) before every `git push`.
6. **Doc sync before pushing/merging to `main`**: Whenever code changes alter user-facing capabilities, architecture, stack, or app version, check whether root `README.md`, `<app-name>/README.md` (including its high-level architecture diagram), and `<app-name>/AGENTS.md` need a concise, high-level update before pushing or merging to `main`. Skip doc edits for purely internal refactors or bug fixes that do not change high-level behavior or version.
