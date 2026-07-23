# Runnable foundation and guest drafts

> **Status:** Implemented on 2026-07-23

## Outcome and boundaries

- **Problem and target:** Turn the dependency-only repository into a runnable NoteApp slice where a visitor can create and edit rich-text drafts that remain entirely in that browser.
- **In scope:** React/Vite client, Bun/Hono API and production static serving, Tiptap 3.28 editor, multiple versioned local drafts, debounced browser autosave with visible status, responsive note-list/editor states, and focused automated tests.
- **Out of scope:** Better Auth, PostgreSQL schema or connections, persisted-note APIs, guest-to-account conversion, server autosave, search, trash, sharing, and deployment hardening. These remain in later `NOTEAPP.md` delivery items.
- **Approach:** Keep one package and one source tree. Store a small versioned draft document in `localStorage`; each draft has a separate title, Tiptap JSON, content schema version, and timestamps. Hono exposes health only during this slice and never receives guest content.

## Key files, evidence, and decisions

| File or source | Why it matters | Decision or plan impact |
|---|---|---|
| `NOTEAPP.md` | Product authority and delivery order | Bounds this milestone to delivery items 1–2 and preserves browser-only guest privacy |
| `package.json` | Existing pinned stack and commands | Add only Tiptap and the tooling needed to run and validate this slice |
| `.progress/base-project-setup.md` | Verified setup baseline | Build on Bun 1.3.14, pnpm 11.17.0, React/Vite, Hono, and Drizzle without re-scaffolding |
| [Tiptap React installation](https://tiptap.dev/docs/editor/getting-started/install/react) | Version-matched integration pattern | Use `useEditor`, `EditorContent`, `@tiptap/pm`, and StarterKit |
| `@tiptap/starter-kit@3.28.0` package metadata | Exact extension composition | StarterKit already supplies headings, marks including underline, lists, links, code, rules, and history |
| [Hono Bun guide](https://hono.dev/docs/getting-started/bun) | Bun entrypoint and static-serving contract | Export Hono's fetch handler and use `hono/bun` static serving for `dist` |

No open implementation gate remains for this milestone.

## Tasks

#### T1 — Make the foundation runnable

- **Change:**
  - Add the minimal Vite HTML/TypeScript configuration and React entrypoint.
  - Add a Bun/Hono server with `/api/health`, JSON API 404s, production static assets, and SPA fallback.
  - Add pnpm scripts for paired development servers, typecheck, tests, build, and production start; proxy `/api` from Vite to Hono.
- **Starts at:** `package.json`, `index.html`, `vite.config.ts`, `tsconfig.json`, `src/server/index.ts`, `src/client/main.tsx`
- **Depends on:** Verified base setup.
- **Verify:**
  - Run `pnpm typecheck`; expect exit 0 with no TypeScript diagnostics.
  - Run `pnpm build`; expect Vite to produce `dist/index.html` and bundled assets.
  - Start with `PORT=4174 pnpm start`, request `/api/health` and `/`; expect HTTP 200 JSON and built HTML respectively.
- **Risk/recovery:** Keep server routes read-only; if SPA fallback masks an API error, preserve an explicit `/api/*` 404 before static routes.

#### T2 — Add a versioned guest-draft store

- **Change:**
  - Define browser draft/state types with separate title, canonical Tiptap JSON, schema/storage versions, active ID, and timestamps.
  - Implement create, load, and save operations against a narrow Storage contract.
  - Reject malformed or unknown-version data instead of silently overwriting it.
  - Test empty load, round-trip, multiple drafts, malformed data, and storage write failure.
- **Starts at:** `src/client/drafts.ts`, `src/client/drafts.test.ts`
- **Depends on:** T1.
- **Verify:**
  - Run `pnpm exec vitest run src/client/drafts.test.ts`; expect all storage tests to pass.
- **Risk/recovery:** On unreadable data, stop normal editing and offer explicit retry/reset controls so existing browser data is not replaced implicitly.

#### T3 — Build the local rich-text workspace

- **Change:**
  - Build draft create/select/rename/delete flows and a note-list/editor layout.
  - Configure Tiptap StarterKit for the planned text-only controls, undo/redo, keyboard behavior, and links restricted to HTTP(S) and email.
  - Debounce writes to browser storage and show Saving, Saved locally, and Error states with retry.
  - Explain visibly that local drafts are best-effort, device-specific, and never sent to the server.
  - Add UI tests for draft creation, title/content persistence, deletion, and unreadable-storage recovery.
- **Starts at:** `src/client/App.tsx`, `src/client/App.test.tsx`, `src/client/test-setup.ts`
- **Depends on:** T2.
- **Verify:**
  - Run `pnpm test`; expect storage, UI, and API tests to pass without external services.
- **Risk/recovery:** Remount the editor when selecting a different draft to avoid writing one document into another; retain unsaved in-memory content after a storage failure and expose retry.

#### T4 — Add a responsive, accessible initial presentation

- **Change:**
  - Style the workspace for desktop and narrow screens without external assets or a component framework.
  - Provide visible focus, labeled controls, pressed formatting state, empty state, and readable status/error treatments.
  - Keep the toolbar text-only and horizontally usable on narrow screens.
- **Starts at:** `src/client/styles.css`, `src/client/App.tsx`
- **Depends on:** T3.
- **Verify:**
  - Run `pnpm test` and `pnpm build`; expect accessible role-based UI tests and a successful production bundle.
  - Inspect the built app at desktop and narrow viewport when browser automation is available; otherwise record the visual-validation limitation.
- **Risk/recovery:** Prefer CSS layout changes over introducing a UI dependency; do not add placeholder routes or empty component directories.

#### T5 — Close the milestone

- **Change:**
  - Run the full check suite and dependency audit.
  - Smoke-test Hono health, API 404 behavior, SPA fallback, and static assets from the production build.
  - Review the diff against this plan and `NOTEAPP.md`, removing unrelated scaffolding or server persistence.
- **Starts at:** `package.json`, all milestone files, `.progress/foundation-guest-drafts.md`
- **Depends on:** T1–T4.
- **Verify:**
  - Run `pnpm check`; expect typecheck, all tests, and build to exit 0.
  - Run `pnpm install --frozen-lockfile`; expect no lockfile changes.
  - Run `pnpm audit --audit-level high`; expect no high or critical advisory failures.
- **Risk/recovery:** A moderate advisory in the latest stable Drizzle Kit transitive development dependency is a known baseline; do not add unsafe overrides without compatibility evidence.

## Final acceptance

- **Checks:** `pnpm check`, clean frozen install, high-severity audit gate, Bun/Hono production HTTP smoke test, and plan-backed diff review.
- **End state:** `pnpm dev` runs the client and API; a visitor can manage multiple rich-text drafts with local autosave and honest storage status; production Hono serves the built SPA; no guest content crosses the API boundary.
- **Deferrals or blockers:** Auth, database-backed notes, conversion, server autosave, search, trash, and sharing remain explicitly deferred. Visual browser automation is unavailable in the current toolset and must be reported rather than fabricated.
