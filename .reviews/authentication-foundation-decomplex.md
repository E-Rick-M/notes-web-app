# Decomplex review: authentication and PostgreSQL foundation plan

## Overall status

No potential complexity findings.

## Review contract

| Axis | Selection |
|---|---|
| Mode | Prevention |
| Target | `.plans/authentication-foundation.md` |
| Authority / required behavior | `NOTEAPP.md` delivery item 3 and the user's request to continue |
| Scope | Proposed services, schema, server/client boundaries, dependencies, tests, and deferrals |
| Report | `.reviews/authentication-foundation-decomplex.md` |

## Coverage

### Inspected

- PostgreSQL plus Mailpit Compose services against the required database and email-verification workflows.
- Generic SMTP versus a vendor SDK, and a modal/path check versus adding a client router.
- Generated Better Auth core schema and Drizzle migrations versus custom auth tables or schema push.
- Environment validation, origin checks, rate limits, email queueing, and session handling against reachable security failures.
- Real lifecycle integration coverage against the distinct account, verification, reset, and revocation requirements.
- Explicit exclusion of draft conversion, notes, social auth, plugins, proxy trust, and deployment infrastructure.

### Skipped or partial

- No implementation source existed for this milestone when prevention review ran.
- Production SMTP/proxy/deployment topology is intentionally unknown.

## Potential findings

**No potential complexity findings.**

## Confirmed proportionate areas

- Mailpit is a concrete local implementation of required verification/reset delivery and avoids production-vendor coupling.
- The environment parser centralizes a security boundary used by database, auth, and SMTP setup.
- A committed migration and a real PostgreSQL integration test are proportionate for irreversible auth/session data and token lifecycle behavior.
- Session listing/revocation is explicitly included in `NOTEAPP.md`; it is not speculative account functionality.
- Keeping reset handling in the existing SPA fallback avoids adding routing machinery for one path.

## Limitations

- The implementation should be rechecked for abstractions or fixtures not visible in this plan.
