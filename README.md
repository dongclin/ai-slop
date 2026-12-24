# ai-slop

A personal collection of AI-assisted apps, weekend experiments, and practical tools.  
Each top-level folder is a **fully independent project** (no cross-folder workspace coupling, so React/Node, Python, Cloudflare Workers, or static apps can coexist cleanly).

---

## Projects

| App | What it does | Stack | Version | Docs |
|---|---|---|---|---|
| **[`domain-lingo`](./domain-lingo/)** | Mobile-first **English & Japanese** spaced-repetition swipe PWA with inline `±3s` YouTube shadowing, anti-leak 4-choice quizzes, `$0` external AI prompt workflow, and Zero-Trust Cloud Run + Firestore + Vertex AI IAM architecture | React 19 · TypeScript · Tailwind v4 · Express BFF · Firestore · Vertex AI | `v2.2.1` | [README](./domain-lingo/README.md) · [AGENTS.md](./domain-lingo/AGENTS.md) |

---

### Featured: [`domain-lingo`](./domain-lingo/)

![Domain Lingo Zero-Trust System Architecture](./domain-lingo/docs/architecture.png)

> Jump into [`domain-lingo/README.md`](./domain-lingo/README.md) for the full architecture breakdown, local/staging testing workflow, and self-hosting deployment guide.

---

## Repo Conventions

- **Zero Coupling**: Every app lives in its own top-level directory (`<app-name>/`) with its own `README.md`, `AGENTS.md`, lockfile, and tests.
- **Path-Scoped CI**: GitHub Actions workflows live in [`.github/workflows/`](./.github/workflows/) and trigger only when files inside the corresponding app directory change.
- **Two-Layer `AGENTS.md`**:
  - Root [`AGENTS.md`](./AGENTS.md) defines global repository rules (Zero PII, folder isolation, CI conventions).
  - Each app's `<app-name>/AGENTS.md` defines its own architecture invariants, test commands, and deployment SOP.
- **Zero PII**: No personal emails, real GCP project IDs/numbers, Firebase keys, or private IDs are ever committed to this repository.
