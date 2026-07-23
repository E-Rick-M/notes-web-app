# Note web app technology research

## Question
Research a practical note-taking web app using Bun, Tiptap, and Better Auth. Cover editor/library fit, authentication, private/shared/editable note permissions, persistence, architecture, security, trade-offs, and a sensible delivery path. No implementation/code yet.

## Constraints
- Current date: 2026-07-23.
- Prefer current, primary sources and exact versions where available.
- User has limited familiarity with note-editor libraries.
- Keep the first version understandable and avoid premature real-time collaboration.

## Evidence bar
- Official documentation, package registries, release notes, and source repositories.
- Independently verify security-sensitive authorization/session conclusions where possible.
- Clearly separate documented facts from architectural recommendation.

## Technical context
- Repository is effectively empty (only `skills-lock.json`); there is no existing runtime/framework/version to preserve.
- Requested: Bun, Better Auth; Tiptap is a candidate.

## Research angles
1. Current status/version/licensing and capabilities of Tiptap.
2. Better Auth setup, Bun/framework/database adapters, session/cookie/CSRF behavior.
3. Bun framework/runtime options and deployment implications.
4. Storage format, schema, access-control semantics, sharing, versioning, autosave.
5. Real-time collaboration boundaries and when to defer it.
6. Security, testing, operational and product requirements.

## Delegation
Pi RPC delegation was considered for parallel research, but launcher preflight failed: installed Pi 0.80.6; adapter requires 0.81.1+. Parent will perform research directly.

## Sources and findings

### Current package context (2026-07-23)
- Bun latest GitHub release: 1.3.14 (2026-05-13).
- Better Auth: 1.6.25, MIT; current official docs are v1.6.
- Tiptap core/react/starter-kit: 3.28.0, MIT.
- Hono: 4.12.31, MIT.
- Drizzle ORM: 0.45.2, Apache-2.0; current Better Auth adapter peer range is ^0.45.2.
- Next.js: 16.2.11; Bun officially documents running Next development and production servers.

### Editor findings
- Tiptap is a headless ProseMirror-based editor toolkit, not a finished note UI. StarterKit v3 covers paragraphs, headings, blockquote, code block, lists, bold/italic/strike/code/link/underline, history and cursor helpers. Task lists need separate extensions.
- Tiptap officially recommends JSON rather than HTML as canonical persistence because it is more flexible and parseable. PostgreSQL `jsonb` is appropriate; retain extracted plain text for previews and full-text search.
- Tiptap schemas strictly define allowed nodes/attributes. JSON content validation is described as accurate when `enableContentCheck` is enabled. Unknown content can otherwise be stripped. Keep an application `schema_version` and explicit migrations when the extension set changes.
- Tiptap provides a static renderer for JSON to HTML/React without an editor/DOM, useful for read-only and public note rendering.
- With SSR/Next, Tiptap must initialize client-side (`immediatelyRender: false`) to avoid hydration mismatch.
- Real-time collaboration is a separate architecture: Tiptap Collaboration + Yjs + a provider, commonly Hocuspocus over WebSockets. Hocuspocus has an authentication hook, persistence, and scaling concerns. Mixed editor schema versions can destroy unsupported content. Defer this until ordinary sharing and conflict-safe autosave work.
- Alternatives: Lexical 0.48.0 (MIT) is performant/accessible but similarly requires UI assembly; BlockNote 0.52.1 (MPL-2.0) is built on Tiptap/ProseMirror and provides a ready-made Notion-like block UI; Slate 0.126.0 (MIT) still labels itself beta with APIs that may change; Editor.js 2.31.6 is an Apache-2.0 block JSON editor. Tiptap remains a strong fit when custom product UI and a later collaboration path matter; BlockNote is the faster path when an opinionated block UI is desired.

### Auth findings
- Better Auth supports email/password, social providers, React clients, Hono and Next integrations, Drizzle/Postgres, DB-backed sessions, verification/reset flows, session revocation, CSRF/origin protections, and production rate limits.
- Defaults documented: scrypt password hashing; 7-day DB sessions refreshed after the 1-day update age; HttpOnly, SameSite=Lax cookies and Secure cookies on HTTPS; trusted-origin and Fetch Metadata CSRF checks.
- Keep app/API same-origin. Do not disable Better Auth's CSRF/origin checks. Better Auth only authenticates users; note-level owner/editor/viewer authorization remains application code and must be enforced server-side on every read/write/share/delete action.
- Do not use the organization plugin merely for per-note sharing; it models organizations/teams. A note collaborator ACL is simpler and matches the domain.
- Start with DB-backed sessions and no cookie cache. Cookie cache can leave a revoked session usable until cache expiry.
- Better Auth's default in-memory rate-limit storage is unsuitable across multiple instances/serverless; use DB or secondary storage in that case and configure trusted proxy/IP headers correctly.
- Better Auth has had multiple recent advisories, including core account-linking and magic-link/email-OTP issues. Current 1.6.25 is beyond the documented fixed versions (for example magic-link/OTP fixed in 1.6.22). Use the latest patched stable release, minimal plugins, lockfile auditing, and automated dependency/advisory monitoring.

### Architecture recommendation
- Default for a Bun-native app: TypeScript, React + Vite client, Hono API running on Bun, Better Auth, Drizzle, PostgreSQL, Tiptap. Serve client and API from one origin in production; proxy API during local development. This avoids cross-origin cookie/CORS complexity and keeps Bun as the actual runtime.
- Alternative: Next.js App Router run with Bun. Official Bun, Tiptap, and Better Auth docs support this route and it gives SSR/a single full-stack framework, but introduces React Server Component/client boundaries and Tiptap remains client-only. Hosting on Vercel may not mean Bun is the production runtime; self-host/containerize if Bun in production is a hard requirement.
- PostgreSQL is preferable to SQLite for multi-user sharing, concurrent writes, JSONB and full-text search. Redis and object storage are not needed for the first text-only, single-instance MVP.

### Domain and behavior recommendation
- Require authentication for create/edit/share. Private by default. Optional public read-only links later. Avoid anonymous editable links.
- Core tables: Better Auth tables; notes; note_collaborators (viewer/editor); optional pending invitations; optional share_links; revisions later. Keep owner explicit on note and define a fixed permission matrix.
- Canonical note fields: id, owner, separate title, content_json JSONB, content_schema_version, extracted plain_text, optimistic version, timestamps, soft-delete/trash timestamp.
- Autosave with a short debounce, visible save state, and optimistic version checking. Reject/preserve stale conflicts instead of silent last-write-wins. Do not depend on page unload.
- Search title + extracted content using PostgreSQL full-text search/GIN once needed. Tags/folders, attachments, offline mode, revisions and real-time collaboration should be staged rather than bundled into initial delivery.
- Invitation acceptance should require an authenticated account with a verified email matching the invite; tokens should be random, expiring, single-use and stored hashed. Do not reveal account existence.
- Every API query must apply the ACL in the database; UI hiding and route redirects are not authorization. Test owner/editor/viewer/stranger matrices and revocation.

### Primary sources
- Tiptap persistence: https://tiptap.dev/docs/editor/core-concepts/persistence
- Tiptap StarterKit: https://tiptap.dev/docs/editor/extensions/functionality/starterkit
- Tiptap schema/content checks: https://tiptap.dev/docs/editor/core-concepts/schema
- Tiptap static renderer: https://tiptap.dev/docs/editor/api/utilities/static-renderer
- Tiptap collaboration/Hocuspocus: https://tiptap.dev/docs/hocuspocus/guides/collaborative-editing
- Tiptap React/Next: https://tiptap.dev/docs/editor/getting-started/install/react and https://tiptap.dev/docs/editor/getting-started/install/nextjs
- Better Auth install/security/sessions/rate limit: https://www.better-auth.com/docs/installation , https://www.better-auth.com/docs/reference/security , https://www.better-auth.com/docs/concepts/session-management , https://www.better-auth.com/docs/concepts/rate-limit
- Better Auth Hono/Next/Drizzle: https://www.better-auth.com/docs/integrations/hono , https://www.better-auth.com/docs/integrations/next , https://www.better-auth.com/docs/adapters/drizzle
- Better Auth advisories: https://github.com/better-auth/better-auth/security/advisories
- Bun Next guide: https://bun.sh/guides/ecosystem/nextjs
- Hono Bun/CSRF/security headers: https://hono.dev/docs/getting-started/bun , https://hono.dev/docs/middleware/builtin/csrf , https://hono.dev/docs/middleware/builtin/secure-headers
- Drizzle Bun SQL: https://orm.drizzle.team/docs/connect-bun-sql
- PostgreSQL JSONB/FTS: https://www.postgresql.org/docs/current/datatype-json.html , https://www.postgresql.org/docs/current/textsearch-tables.html
- Alternative editors: https://lexical.dev/docs/intro , https://www.blocknotejs.org/docs , https://docs.slatejs.org/ , https://editorjs.io/

## Open product questions before implementation
1. Must users sign in before creating a note, or should guest drafts remain only in local browser storage and be claimed after signup?
2. Should sharing mean authenticated viewer/editor access, public read-only links, or both?
3. Is simultaneous Google-Docs-style co-editing required at launch, or only sequential shared editing?
4. Is a classic document editor or Notion-style block editor the desired UX?
5. Are images/files, offline access, mobile/PWA, end-to-end encryption, note history, tags or folders launch requirements?
