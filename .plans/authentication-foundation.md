# Authentication and PostgreSQL foundation

> **Status:** Implemented on 2026-07-23

## Outcome and boundaries

- **Problem and target:** Add the first account boundary to NoteApp: verified email/password accounts, database-backed sessions, password reset, sign-out, and session revocation, while guest drafts continue to work locally before and after authentication.
- **In scope:** PostgreSQL/Drizzle auth schema and migration, Better Auth 1.6.25 mounted in Hono, SMTP verification/reset email delivery, exact trusted origins, rate limiting, React account forms, session listing/revocation, local Docker services, and real integration validation.
- **Out of scope:** Guest-draft conversion, persisted note records, note authorization, social login, magic links, OTP, passkeys, 2FA, organizations, account deletion, production proxy selection, and a production email-vendor SDK. These belong to later product/deployment decisions.
- **Approach:** Keep the existing single-origin monolith. Use Drizzle's Bun SQL adapter with Better Auth's PostgreSQL Drizzle adapter and generated core tables. Use generic SMTP so production is provider-neutral and pin Mailpit only as a local email sink. Add a compact modal/account control instead of a router; handle reset-password links through the existing SPA fallback.

## Key files, evidence, and decisions

| File or source | Why it matters | Decision or plan impact |
|---|---|---|
| `NOTEAPP.md` | Product and security authority | Requires verified email/password auth, database sessions, password reset, revocation, no cookie cache, and no bypass of trusted-origin/CSRF checks |
| `.plans/foundation-guest-drafts.md` | Implemented baseline | Authentication must not break local-only guest editing or send guest content to the API |
| `src/server/app.ts` | Existing Hono route/static boundary | Mount Better Auth before the JSON API 404 and static fallback |
| `src/client/App.tsx` | Existing guest workspace | Add account state without converting or uploading drafts |
| [Better Auth 1.6.25 Hono integration](https://github.com/better-auth/better-auth/blob/v1.6.25/docs/content/docs/integrations/hono.mdx) | Exact handler contract | Route GET/POST `/api/auth/*` raw requests to `auth.handler` |
| [Better Auth 1.6.25 Drizzle adapter](https://github.com/better-auth/better-auth/blob/v1.6.25/docs/content/docs/adapters/drizzle.mdx) | Exact database contract | Use provider `pg`, pass the schema explicitly, and apply migrations through Drizzle Kit |
| [Better Auth 1.6.25 email/password docs](https://github.com/better-auth/better-auth/blob/v1.6.25/docs/content/docs/authentication/email-password.mdx) | Verification/reset behavior and enumeration protection | Require verification, send verification on sign-up/sign-in, keep reset responses generic, and revoke sessions after reset |
| [Better Auth 1.6.25 security reference](https://github.com/better-auth/better-auth/blob/v1.6.25/docs/content/docs/reference/security.mdx) | CSRF, cookie, origin, and rate-limit defaults | Preserve security checks, provide exact origins/base URL, and keep database session validation uncached |
| Official Better Auth 1.6.25 generated Drizzle snapshot | Core schema evidence | Start from the generated users/sessions/accounts/verifications PostgreSQL schema and migration rather than inventing auth fields |

No open gate blocks this milestone. Generic SMTP avoids choosing a production vendor; deployment-specific SMTP/proxy values remain environment configuration.

## Tasks

#### T1 — Add explicit local services and environment contracts

- **Change:**
  - Add pinned PostgreSQL 18.4 and Mailpit 1.30.5 services with health checks and persistent PostgreSQL storage.
  - Add a non-secret environment example for database, Better Auth URL/secret, trusted origins, and generic SMTP.
  - Validate server environment values at startup, including a 32-character minimum auth secret, URL/origin syntax, SMTP port, and paired SMTP credentials.
  - Ignore real environment files while retaining the example.
- **Starts at:** `compose.yaml`, `.env.example`, `.gitignore`, `src/server/env.ts`
- **Depends on:** Existing Bun/pnpm setup and Docker availability.
- **Verify:**
  - Run `docker compose config`; expect a valid two-service configuration with no unresolved variables.
  - Run focused environment tests; expect invalid secrets/origins/SMTP pairs to fail without printing values.
- **Risk/recovery:** Compose credentials are local-only and explicit; production values remain required environment inputs. `docker compose down` stops services without deleting the named database volume.

#### T2 — Create the Drizzle auth schema and migration

- **Change:**
  - Add Drizzle's Bun SQL database module and PostgreSQL configuration.
  - Add Better Auth's generated plural users, sessions, accounts, and verifications schema with foreign keys, unique constraints, indexes, and relations.
  - Generate and commit a Drizzle migration; add scripts to start services, generate, migrate, inspect, and stop them.
  - Keep note and collaborator tables out of this milestone.
- **Starts at:** `drizzle.config.ts`, `src/server/db/index.ts`, `src/server/db/schema.ts`, `drizzle/`, `package.json`
- **Depends on:** T1.
- **Verify:**
  - Run `pnpm db:up` and wait for PostgreSQL health.
  - Run `pnpm db:migrate`; expect the migration to apply successfully.
  - Query PostgreSQL for the four auth tables, foreign keys, unique constraints, and indexes; expect all generated structures.
  - Run `pnpm db:generate`; expect no schema drift after the committed migration.
- **Risk/recovery:** Use migrations, never schema push, so changes are reviewable. A disposable local volume can be removed explicitly with `pnpm db:down --volumes` only when intended.

#### T3 — Mount and harden Better Auth

- **Change:**
  - Install Better Auth 1.6.25 and its exact Drizzle adapter plus generic Nodemailer SMTP delivery.
  - Configure verified email/password auth, verification on sign-up/sign-in, password reset with all-session revocation, database sessions without cookie caching, exact trusted origins, and enabled auth rate limiting.
  - Queue email delivery without awaiting it on the response path; log only a generic delivery failure and never email addresses, URLs, tokens, passwords, or session values.
  - Mount Better Auth's GET/POST handler before Hono's API 404/static routes.
- **Starts at:** `src/server/auth.ts`, `src/server/email.ts`, `src/server/app.ts`
- **Depends on:** T2.
- **Verify:**
  - Run server tests; expect auth routing to bypass the generic API 404 and security headers to remain present.
  - Send a request with an untrusted Origin to an auth mutation; expect rejection while a configured origin is accepted.
- **Risk/recovery:** Do not enable proxy-header trust, disable CSRF/origin checks, add cookie caching, or add plugins. Deployment can later configure a trusted proxy/header explicitly.

#### T4 — Add account, verification, and reset flows to the client

- **Change:**
  - Create the same-origin Better Auth React client and session hook.
  - Add accessible sign-up, sign-in, forgot-password, resend-verification, and reset-password forms with pending, success, generic failure, and verification-required states.
  - Add signed-in account identity and sign-out controls while keeping all drafts browser-local.
  - Read only the reset token from the URL long enough to submit it, then remove sensitive query state after success.
- **Starts at:** `src/client/auth-client.ts`, `src/client/AuthPanel.tsx`, `src/client/App.tsx`, `src/client/styles.css`
- **Depends on:** T3.
- **Verify:**
  - Run client tests; expect form validation, generic forgot-password messaging, unverified sign-in handling, reset submission, session rendering, and sign-out behavior.
  - Confirm tests never assert or print raw auth tokens.
- **Risk/recovery:** Do not upload or delete local drafts on authentication. Guest conversion remains a separate idempotent transaction in delivery item 4.

#### T5 — Expose database-backed session management

- **Change:**
  - Add an account session panel that lists current devices and their expiry/metadata.
  - Allow revoking another session and all other sessions; refresh the list after mutation.
  - Do not display full session tokens in the DOM or logs.
- **Starts at:** `src/client/AuthPanel.tsx`, `src/client/auth-client.ts`
- **Depends on:** T4.
- **Verify:**
  - Run client tests; expect list, empty/error, revoke-one, and revoke-others states.
  - Run the real auth integration test; expect a revoked cookie to stop resolving as a session immediately.
- **Risk/recovery:** The Better Auth client receives tokens for revocation, but UI labels use user-agent/timestamps only and token values remain internal to event handlers.

#### T6 — Validate the real account lifecycle and close the milestone

- **Change:**
  - Add an opt-in Bun integration test against the pinned PostgreSQL/Mailpit services.
  - Cover sign-up, duplicate enumeration-safe response, blocked unverified sign-in, email verification, sign-in/session cookie, session listing/revocation, generic reset request, password reset, old-password rejection, and new-password success.
  - Run migration, typecheck, unit/component/server tests, build, production static/API smoke, frozen install, audit, and plan-backed review.
- **Starts at:** `src/server/auth.integration.test.ts`, `package.json`, `.progress/authentication-foundation.md`
- **Depends on:** T1–T5.
- **Verify:**
  - Run `pnpm test:auth`; expect the complete real lifecycle to pass against healthy local services.
  - Run `pnpm check`; expect typecheck, all non-integration tests, and build to exit 0.
  - Run `pnpm install --frozen-lockfile`; expect no lock changes.
  - Run `pnpm audit --audit-level high`; expect no high or critical advisory failures.
- **Risk/recovery:** Integration cleanup deletes only test-created database rows/messages or resets the disposable test database; it must not remove user-owned Docker volumes. Stop all workflow-started services/processes or report retained resources.

## Final acceptance

- **Checks:** Valid Compose config, applied migration and no drift, full real auth lifecycle, `pnpm check`, production HTTP smoke, frozen install, high-severity audit gate, and plan-backed review.
- **End state:** Visitors still edit local drafts without auth. They can register, verify email through SMTP, sign in/out, reset passwords, inspect/revoke database sessions, and receive immediate revocation behavior through same-origin Better Auth/Hono endpoints.
- **Deferrals or blockers:** Draft conversion and persisted notes remain deferred to delivery items 4–5. A production SMTP vendor, public URL, TLS termination, and trusted proxy/IP header cannot be finalized without deployment-provider choices; the milestone supplies strict environment contracts instead. Browser visual automation remains unavailable and must be reported.
