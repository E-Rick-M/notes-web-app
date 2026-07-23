# Decomplex review: authentication foundation implementation

## Overall status

One supported simplification is recommended: remove the installed Better Auth schema CLI from the steady-state dependency graph.

## Review contract

| Axis | Selection |
|---|---|
| Mode | Audit |
| Target | Authentication milestone source, tests, configuration, services, and dependencies |
| Authority / required behavior | `.plans/authentication-foundation.md` and `NOTEAPP.md` delivery item 3 |
| Scope | Current uncommitted authentication implementation only |
| Report | `.reviews/authentication-foundation-implementation-decomplex.md` |

## Coverage

### Inspected

- Server environment, database, schema, migration, auth, SMTP, Hono, and integration-test boundaries.
- React account/reset/session controls and focused tests.
- Compose services, package scripts, direct/transitive dependencies, overrides, and validation commands.
- Deferred conversion, notes, provider, proxy, and deployment behavior.

### Skipped or partial

- Browser visual behavior could not be exercised because no browser automation or browser binary is available.
- Production SMTP/proxy infrastructure is not selected.

## Potential findings

### DEX-001 — Remove the steady-state Better Auth CLI dependency

- **Evidence:** Confirmed
- **Recommendation:** Act
- **Surface and location / authority:** `package.json` (`auth`, `auth:generate`), `src/server/auth-cli.ts`, `pnpm-workspace.yaml` lodash override; the plan requires an exact generated schema and Drizzle migration, not a permanently installed Better Auth generator.
- **Current-need evidence:** The committed schema and migration already match Better Auth 1.6.25's official generated PostgreSQL snapshot. Runtime uses `better-auth`, the Drizzle adapter, and Bun SQL; normal development uses Drizzle Kit.
- **Added burden:** The CLI adds roughly 100 development packages, a Prisma parser chain, and a high-severity lodash advisory that requires a transitive override, despite not participating in build, tests, migration, or runtime.
- **Reachable practical impact:** Every install/audit carries the extra graph and override compatibility risk; the high advisory already blocked the repository audit gate.
- **Smallest simpler alternative:** Remove `auth`, `auth:generate`, `auth-cli.ts`, and the now-unneeded lodash override. On a future Better Auth version upgrade, run the exact-version CLI ephemerally to regenerate and review the schema before committing the upgrade.
- **Exception / boundary check:** Schema regeneration remains available and version-pinned when needed; removing the installed CLI does not alter the committed schema, migration, runtime adapter, or upgrade review requirement.
- **Required behavior and simplification risk:** All current auth/database behavior is preserved. The only cost is one explicit ephemeral command during a future Better Auth upgrade.
- **Bounded next step or user question:** Remove the four steady-state artifacts, reinstall, and rerun schema drift, audit, typecheck, tests, integration, and build.
- **Acceptance signal:** `pnpm why lodash` reports no CLI path (or no lodash), the high-advisory override is gone, and all milestone checks remain green.

## Confirmed proportionate areas

- Separate Bun runtime and generic auth-configuration modules preserve a real runtime boundary.
- PostgreSQL/Mailpit Compose services directly support required database and email lifecycle validation.
- The real integration test uses unique records and targeted cleanup rather than destructive database resets.
- Client auth/session components remain local to the milestone and do not introduce routing or state libraries.

## Limitations

- Bundle-size impact was assessed from Vite output, not an interactive performance profile.
