import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { Database as SQLiteDatabase } from 'bun:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const origin = 'http://localhost:3100'
const databaseDirectory = mkdtempSync(join(tmpdir(), 'noteapp-auth-'))
const databasePath = join(databaseDirectory, 'noteapp.sqlite')
const email = `auth-${Date.now()}@example.com`
const password = 'correct-horse-battery'

Object.assign(Bun.env, {
  NODE_ENV: 'production',
  DATABASE_PATH: databasePath,
  BETTER_AUTH_SECRET: 'integration-test-secret-that-is-long-enough',
  BETTER_AUTH_URL: origin,
  TRUSTED_ORIGINS: origin,
})

const { app } = await import('./app')
const sqlite = new SQLiteDatabase(databasePath, { strict: true })
sqlite.exec('PRAGMA foreign_keys = ON;')

beforeAll(() => {
  sqlite.query('SELECT 1').get()
})

afterAll(() => {
  sqlite.query('DELETE FROM users WHERE email IN (?, ?)').run(email, `rejected-${email}`)
  sqlite.close()
  rmSync(databaseDirectory, { recursive: true, force: true })
})

describe('email and password account lifecycle', () => {
  it('registers without confirmation and enforces sessions, origins, and revocation', async () => {
    const rejectedOrigin = await post(
      '/api/auth/sign-up/email',
      {
        name: 'Rejected User',
        email: `rejected-${email}`,
        password,
      },
      undefined,
      'https://untrusted.example',
    )
    expect(rejectedOrigin.status).toBe(403)

    const signUp = await post('/api/auth/sign-up/email', {
      name: 'Integration User',
      email,
      password,
    })
    expect(signUp.status).toBe(200)
    expect(((await signUp.clone().json()) as { token: string | null }).token).not.toBeNull()
    const registrationCookie = sessionCookie(signUp)

    const registrationSession = await get('/api/auth/get-session', registrationCookie)
    expect(registrationSession.status).toBe(200)
    expect(((await registrationSession.json()) as { user: { email: string } }).user.email).toBe(
      email,
    )

    const firstSignIn = await signIn('first-device')
    expect(firstSignIn.status).toBe(200)
    const firstCookie = sessionCookie(firstSignIn)

    const secondSignIn = await signIn('second-device')
    expect(secondSignIn.status).toBe(200)
    const secondCookie = sessionCookie(secondSignIn)

    const listed = await get('/api/auth/list-sessions', firstCookie)
    expect(listed.status).toBe(200)
    const sessions = (await listed.json()) as Array<{ token: string; userAgent: string | null }>
    expect(sessions.length).toBeGreaterThanOrEqual(3)
    const secondSession = sessions.find((session) => session.userAgent === 'second-device')
    expect(secondSession).toBeDefined()

    const revoked = await post(
      '/api/auth/revoke-session',
      { token: secondSession!.token },
      firstCookie,
    )
    expect(revoked.status).toBe(200)

    const revokedSession = await get('/api/auth/get-session', secondCookie)
    expect(await revokedSession.json()).toBeNull()
  })
})

async function post(
  path: string,
  body: unknown,
  cookie?: string,
  requestOrigin = origin,
): Promise<Response> {
  return app.request(
    new Request(`${origin}${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: requestOrigin,
        'sec-fetch-mode': requestOrigin === origin ? 'same-origin' : 'cors',
        'sec-fetch-site': requestOrigin === origin ? 'same-origin' : 'cross-site',
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  )
}

async function get(path: string, cookie?: string): Promise<Response> {
  return app.request(
    new Request(`${origin}${path}`, {
      headers: {
        origin,
        ...(cookie ? { cookie } : {}),
      },
    }),
  )
}

async function signIn(userAgent: string): Promise<Response> {
  return app.request(
    new Request(`${origin}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin,
        'user-agent': userAgent,
      },
      body: JSON.stringify({ email, password, rememberMe: true }),
    }),
  )
}

function sessionCookie(response: Response): string {
  const setCookie = response.headers.get('set-cookie')
  if (!setCookie) throw new Error('Expected a session cookie')
  return setCookie.split(';', 1)[0]!
}
