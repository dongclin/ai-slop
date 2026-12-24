# ai-slop

A monorepo of standalone AI-assisted apps and tools. Each top-level directory is an independent project with its own runtime, dependencies, tests, and CI workflow.

## Projects

| App | Description | Stack | Version | Docs |
|---|---|---|---|---|
| [`domain-lingo`](./domain-lingo/) | Bilingual (EN / JA) spaced-repetition swipe PWA for learning spoken domain expressions from YouTube clips and transcripts. | React 19 · TypeScript · Tailwind v4 · Express · Firestore · Vertex AI | `v2.5.0` | [Live Local Player](https://dongclin.github.io/ai-slop/domain-lingo/) · [README](./domain-lingo/README.md) · [Skill](./domain-lingo/skills/domain-lingo-deck/SKILL.md) |

## Repository Conventions

- **Folder isolation**: Every app lives in `<app-name>/` with its own lockfile, tests, and docs. No shared root `package.json`.
- **Path-scoped CI**: Workflows in [`.github/workflows/`](./.github/workflows/) trigger only on changes inside their target app folder.
- **Two-layer `AGENTS.md`**: Root [`AGENTS.md`](./AGENTS.md) sets repo-wide rules; each `<app-name>/AGENTS.md` defines app-specific invariants, TDD rules, and deploy steps.
- **No secrets or PII**: Never commit personal emails, GCP project IDs/numbers, Firebase keys, or private document IDs.
- **License**: [MIT](./LICENSE)
