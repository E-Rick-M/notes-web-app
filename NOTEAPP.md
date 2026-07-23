# NoteApp

## Project summary

NoteApp is a private-by-default, multi-user note-taking web application. Visitors may create and work on a local guest draft without signing in. Authentication is required before a draft is persisted to an account and before any persisted note is changed, deleted, restored, or shared. Sharing will support explicit viewer and editor permissions.

The first release will focus on reliable note-taking, a safe guest-to-account draft flow, and secure asynchronous sharing. Real-time Google Docs-style collaboration, general offline synchronization, attachments, and end-to-end encryption are intentionally deferred.

## Product decisions

- Visitors may create a local guest draft without authentication.
- Guest drafts remain in the visitor's browser and are not treated as server-owned notes.
- Authentication is required to persist a guest draft and to change any persisted note.
- After authentication, a guest draft is saved as a new note owned by that user.
- Notes are private by default.
- A note has one owner and may have authenticated viewers or editors.
- The owner alone manages sharing and permanent deletion.
- The initial editor will be a traditional rich-text document editor powered by Tiptap.
- Note titles are stored separately from rich-text content.
- Tiptap JSON is the canonical content format; HTML is not stored as the source of truth.
- Notes autosave and expose visible saving, saved, offline, error, and conflict states.
- Stale updates are rejected instead of silently overwriting newer work.
- Search covers note titles and extracted plain-text content.
- Deleted notes first enter trash and can be restored.
- The initial release is text-only.
- Sharing initially targets registered, authenticated users. Secure email invitations and public read-only links may be added later.
- Simultaneous real-time co-editing is not required for the first release.
- The application will not provide end-to-end encryption initially.

## Technology stack

The researched versions below were current on July 23, 2026. Exact versions will be pinned in the lockfile when implementation starts.

| Area | Technology | Researched version | Purpose |
|---|---|---:|---|
| Runtime | Bun | 1.3.14 | TypeScript server runtime and test runner |
| Package manager | pnpm | Current compatible release | Dependency installation, workspace scripts, and `pnpm-lock.yaml` |
| Language | TypeScript | Current compatible release | Shared type-safe application language |
| Frontend | React + Vite | Current compatible releases | Browser application and production client build |
| API | Hono | 4.12.31 | Bun-native HTTP API, middleware, and static asset serving |
| Rich-text editor | Tiptap React | 3.28.0 | Extensible rich-text note editor |
| Authentication | Better Auth | 1.6.25 | Email/password accounts, sessions, and auth endpoints |
| Database | SQLite (Bun built-in) | Bun-compatible release | Embedded relational storage in an automatically created local file |
| ORM and migrations | Drizzle ORM | 0.45.2 | SQLite schema, queries, and migrations |
| Database driver | `bun:sqlite` through Drizzle | Bun 1.3.14 built-in | Native SQLite access without an external database service |

### Application shape

The preferred architecture is a Bun-native monolith with clear client and server boundaries:

- React and Vite provide the browser interface.
- pnpm is the only package manager; project commands and dependency operations use pnpm rather than npm.
- Hono provides the API and runs on Bun.
- Better Auth is mounted under the Hono API.
- Drizzle accesses SQLite through Bun's built-in `bun:sqlite` driver.
- The server creates the configured database file and parent directory when absent, then applies committed migrations automatically at startup.
- Hono serves the built Vite assets in production.
- During development, Vite proxies API requests to Hono.
- The frontend, note API, and authentication API use one production origin.

A single origin avoids unnecessary cross-origin cookie and CORS complexity and preserves secure `SameSite=Lax` session-cookie behavior. `DATABASE_PATH` defaults to `./data/noteapp.sqlite`; no database server or manual file creation is required. SQLite's write-concurrency limits are acceptable for the initial single-instance release and must be reassessed before horizontal scaling.

Next.js remains a viable alternative if server-rendered public pages become a primary requirement, but it is not the default because the Hono/Vite design keeps Bun as the explicit production runtime and has fewer server/client framework concepts.

## Editor design

Tiptap is a headless, ProseMirror-based editor. It supplies editing behavior and document structure, while NoteApp will provide its own toolbar, dialogs, styling, status indicators, and responsive behavior.

The initial editor will support:

- Paragraphs and headings
- Bold, italic, underline, and strike
- Bullet and ordered lists
- Blockquotes
- Inline code and code blocks
- Links
- Horizontal rules
- Undo and redo
- Keyboard shortcuts

Task lists may be included through a separate Tiptap extension. Images, files, tables, mentions, comments, and custom embeds are deferred.

### Content persistence

- The canonical document is Tiptap/ProseMirror JSON serialized in a SQLite text column and decoded through the data layer.
- Extracted plain text is stored for previews and SQLite FTS5 search.
- Read-only content can be rendered with Tiptap's static renderer.
- Incoming JSON must be checked against the approved Tiptap schema.
- Each note stores a content schema version so extension changes can be migrated safely.
- Unknown or outdated content must not be silently discarded and saved over the original document.

## Authentication

The first authentication release will use Better Auth with:

- Email and password registration with an immediate session
- No email confirmation requirement
- Sign-in and sign-out
- Database-backed sessions
- Session listing and revocation where exposed in account settings
- A dedicated account workspace below the application header, rather than a full-screen overlay over note content
- Clearly visible sign-in and create-account navigation

Email delivery, password recovery, email confirmation, social login, magic links, email OTP, passkeys, two-factor authentication, organizations, and other plugins are deferred. No SMTP service or email provider is required for the current release.

### Authentication security decisions

- Use a high-entropy Better Auth secret of at least 32 characters.
- Use HTTPS in production.
- Retain Better Auth's default `HttpOnly`, `SameSite=Lax`, and secure-cookie behavior.
- Do not disable Better Auth CSRF or trusted-origin checks.
- Begin without session cookie caching so access revocation is checked against persistent session state.
- Use only required Better Auth plugins and keep Better Auth and scoped packages patched.
- Enable dependency auditing and security-advisory monitoring.
- Configure trusted proxy and client-IP headers according to the production host.
- The initial single-instance deployment may use process-local rate-limit state. Move rate limits to shared secondary storage before running multiple application instances.

Better Auth establishes user identity. It does not replace NoteApp's note-level authorization. The unauthenticated guest-draft flow remains client-side; it does not create an anonymous Better Auth account or bypass authorization on the note API.

## Authorization and sharing

### Permission matrix

| Action | Owner | Editor | Viewer | Stranger |
|---|:---:|:---:|:---:|:---:|
| Read note | Yes | Yes | Yes | No |
| Edit title/content | Yes | Yes | No | No |
| Move note to trash | Yes | No | No | No |
| Restore or permanently delete | Yes | No | No | No |
| Add or remove collaborators | Yes | No | No | No |
| Change collaborator roles | Yes | No | No | No |
| Create or revoke share links | Yes | No | No | No |

All operations on persisted notes must validate the authenticated session and note permission on the server. Creating or editing a browser-local guest draft is the only unauthenticated exception and does not grant access to any server record. Hidden controls, client-side route guards, and the presence of a session cookie are not authorization boundaries.

Better Auth's organization plugin will not be used for per-note access. NoteApp will maintain a domain-specific collaborator table.

### Future invitation requirements

If invitations to users who have not registered are added, they must:

- Use high-entropy, expiring, single-use tokens.
- Store token hashes rather than raw tokens.
- Require an authenticated recipient.
- Require a verified email matching the invited address.
- Avoid disclosing whether an account already exists.
- Redeem the invitation and create access in one transaction.

Future public links should begin as revocable, read-only links. Anonymous editable links are not planned.

## Conceptual data model

Better Auth owns its internal authentication tables. NoteApp adds application tables conceptually equivalent to the following.

### Notes

- Unique note ID
- Owner user ID
- Separate title
- Tiptap content as serialized JSON text
- Extracted plain text
- Content schema version
- Optimistic concurrency version
- Created timestamp
- Updated timestamp
- Trashed timestamp

### Note collaborators

- Note ID
- User ID
- Role: `viewer` or `editor`
- Granting owner/user ID
- Created timestamp
- Unique constraint for each note/user pair

### Later tables

- Pending share invitations
- Revocable public share links
- Note revision snapshots
- Tags and note-tag relationships
- Attachment metadata

SQLite FTS5 should index note titles and extracted plain text. The complete editor JSON is not indexed for initial note search.

## Guest drafts

- An unauthenticated visitor can create and edit one or more drafts in browser storage.
- Guest drafts do not have server IDs, collaborators, public links, or server-side search entries.
- Browser storage is best-effort and must be described honestly; clearing site data or changing devices can remove a guest draft.
- When persistence or another account-only action is requested, the visitor is prompted to authenticate.
- After successful authentication, the current draft is created once as an account-owned note and removed from guest storage only after the server confirms success.
- Draft conversion must be idempotent so retries do not create duplicate notes.

## Autosave and concurrency

- Guest draft changes autosave to browser storage without authentication.
- Persisted note changes are saved to the server only for authenticated users after a short idle debounce, initially targeting approximately 750–1500 ms.
- The interface shows `Saving`, `Saved`, `Offline`, `Error`, or `Conflict`.
- Each update includes the version the client last loaded.
- A successful update increments the server version.
- An update with an outdated version is rejected as a conflict.
- Failed saves preserve the user's unsaved content and offer a retry path.
- Slow requests must not overwrite newer requests that completed first.
- The application does not rely on an unload event as its only save mechanism.

This model supports safe editing from multiple tabs and sequential shared editing without prematurely introducing real-time collaboration infrastructure.

## Security requirements

- Apply authorization constraints to every note query and mutation.
- Protect custom note endpoints with Hono CSRF/origin validation in addition to Better Auth's auth-endpoint protections.
- Enable appropriate secure headers and a Content Security Policy.
- Validate all request bodies and enforce maximum title and document sizes.
- Validate Tiptap JSON against the approved schema before persistence.
- Restrict links to safe protocols and keep Tiptap's protective link attributes.
- Avoid raw HTML and unreviewed custom editor extensions.
- Never place note content, passwords, session tokens, or invitation tokens in logs or analytics.
- Rate-limit authentication, invitation, search-abuse, and public-link endpoints as appropriate.
- Use TLS in transit and encrypted managed storage/backups at rest.
- Back up the SQLite database file using SQLite's online backup mechanism (or a host snapshot designed for SQLite) and periodically verify restoration.
- Recheck access for attachment downloads and collaboration connections if those features are added.

Server-side encryption at rest is not end-to-end encryption. Application operators with production database access may technically access note content. E2EE would require a separate product and architecture decision because it conflicts with server-side search, rendering, recovery, and sharing workflows.

## Initial feature scope

### Included

- Create and edit a browser-local guest draft without signing in
- Register with email/password, receive an immediate session, sign in, and sign out
- Convert a guest draft into an account-owned note after authentication
- Create and rename persisted notes as an authenticated user
- Edit rich-text content
- Autosave with status and conflict handling
- List notes by recent activity
- Search titles and content
- Trash, restore, and permanently delete owned notes
- Share with registered viewers and editors
- Change or revoke collaborator access
- Responsive note list and editor
- Empty, loading, failure, unauthorized, and not-found states

### Deferred

- Google Docs-style real-time co-editing and cursors
- Offline synchronization
- Public editable links
- Images and file attachments
- Comments, suggestions, and tracked changes
- End-to-end encryption
- AI writing features
- Workspaces and organizations
- Nested folder hierarchies
- Detailed note history on every keystroke
- Native mobile applications
- Email confirmation and password recovery

## Validation priorities

Testing must cover more than basic CRUD behavior.

- Guest draft creation without authentication
- Guest draft conversion without loss or duplicate persisted notes
- Rejection of unauthenticated changes to persisted notes
- Owner/editor/viewer/stranger permission matrix
- Session expiration and revocation
- Collaborator removal taking effect immediately
- Stale update and out-of-order autosave conflicts
- Trash, restore, and permanent deletion ownership
- Tiptap JSON validation and schema-version failures
- Malicious links and stored-content XSS cases
- Invitation token expiry, reuse, and email mismatch when invitations are added
- Search isolation so users never receive unauthorized results
- Authentication rate limiting and trusted-origin behavior
- Browser-level editor, keyboard, autosave, and responsive workflows

## Delivery sequence

1. Establish the pnpm-managed Bun, React/Vite, Hono, Drizzle, and automatically provisioned SQLite foundation.
2. Integrate Tiptap with browser-local guest drafts.
3. Integrate Better Auth with direct email/password registration, sign-in, and database sessions.
4. Add idempotent guest-draft conversion after authentication.
5. Implement private persisted-note CRUD, trash, and server-side ownership checks.
6. Integrate Tiptap JSON persistence and content validation.
7. Add reliable server autosave and optimistic conflict detection.
8. Add title/content search.
9. Add viewer/editor collaboration and complete permission-matrix tests.
10. Harden security, accessibility, observability, backup, and deployment behavior.
11. Evaluate public read-only links, invitations, revisions, attachments, or real-time collaboration based on actual product demand.

## Primary research references

- [Tiptap persistence](https://tiptap.dev/docs/editor/core-concepts/persistence)
- [Tiptap StarterKit](https://tiptap.dev/docs/editor/extensions/functionality/starterkit)
- [Tiptap schemas and content checks](https://tiptap.dev/docs/editor/core-concepts/schema)
- [Tiptap static renderer](https://tiptap.dev/docs/editor/api/utilities/static-renderer)
- [Tiptap and Hocuspocus collaboration](https://tiptap.dev/docs/hocuspocus/guides/collaborative-editing)
- [Better Auth installation](https://www.better-auth.com/docs/installation)
- [Better Auth security](https://www.better-auth.com/docs/reference/security)
- [Better Auth sessions](https://www.better-auth.com/docs/concepts/session-management)
- [Better Auth Hono integration](https://www.better-auth.com/docs/integrations/hono)
- [Better Auth Drizzle adapter](https://www.better-auth.com/docs/adapters/drizzle)
- [Better Auth security advisories](https://github.com/better-auth/better-auth/security/advisories)
- [Hono on Bun](https://hono.dev/docs/getting-started/bun)
- [Hono CSRF middleware](https://hono.dev/docs/middleware/builtin/csrf)
- [Drizzle with Bun SQLite](https://orm.drizzle.team/docs/get-started/bun-sqlite-new)
- [Bun SQLite](https://bun.com/docs/api/sqlite)
- [SQLite JSON functions](https://sqlite.org/json1.html)
- [SQLite FTS5](https://sqlite.org/fts5.html)
- [SQLite online backup API](https://sqlite.org/backup.html)
