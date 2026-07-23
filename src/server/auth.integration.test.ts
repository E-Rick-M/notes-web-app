import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { SQL } from 'bun'

const origin = 'http://localhost:3100'
const databaseUrl = 'postgresql://noteapp:noteapp@localhost:5432/noteapp'
const mailpitUrl = 'http://localhost:8025'
const email = `auth-${Date.now()}@example.com`
const originalPassword = 'correct-horse-battery'
const newPassword = 'new-correct-horse-battery'

Object.assign(Bun.env, {
  NODE_ENV: 'production',
  DATABASE_URL: databaseUrl,
  BETTER_AUTH_SECRET: 'integration-test-secret-that-is-long-enough',
  BETTER_AUTH_URL: origin,
  TRUSTED_ORIGINS: origin,
  SMTP_HOST: 'localhost',
  SMTP_PORT: '1025',
  SMTP_SECURE: 'false',
  SMTP_FROM: 'NoteApp <no-reply@noteapp.local>',
})

const sql = new SQL(databaseUrl)
const { app } = await import('./app')

beforeAll(async () => {
  await sql`SELECT 1`
  const mailpit = await fetch(`${mailpitUrl}/api/v1/info`)
  if (!mailpit.ok) throw new Error('Mailpit is unavailable')
})

afterAll(async () => {
  await cleanIntegrationState()
  await sql.close()
})

describe('verified email account lifecycle', () => {
  it('enforces origins, verification, database sessions, revocation, and password reset', async () => {
    const rejectedOrigin = await post('/api/auth/sign-up/email', {
      name: 'Rejected User',
      email: `rejected-${email}`,
      password: originalPassword,
      callbackURL: '/',
    }, 'csrf-sentinel=1', 'https://untrusted.example')
    expect(rejectedOrigin.status).toBe(403)

    const signUp = await post('/api/auth/sign-up/email', {
      name: 'Integration User',
      email,
      password: originalPassword,
      callbackURL: '/',
    })
    expect(signUp.status).toBe(200)
    const signUpBody = (await signUp.json()) as { token: string | null }
    expect(signUpBody.token).toBeNull()

    const duplicateSignUp = await post('/api/auth/sign-up/email', {
      name: 'Integration User',
      email,
      password: originalPassword,
      callbackURL: '/',
    })
    expect(duplicateSignUp.status).toBe(200)
    expect(((await duplicateSignUp.json()) as { token: string | null }).token).toBeNull()

    const unverifiedSignIn = await signIn(originalPassword, '198.51.100.10', 'unverified-device')
    expect(unverifiedSignIn.status).toBe(403)

    const verificationUrl = await waitForEmailUrl('Verify your NoteApp email')
    const verification = await app.request(
      new Request(verificationUrl, {
        headers: { origin },
        redirect: 'manual',
      }),
    )
    expect(verification.status).toBeGreaterThanOrEqual(300)
    expect(verification.status).toBeLessThan(400)

    const firstSignIn = await signIn(originalPassword, '198.51.100.11', 'first-device')
    expect(firstSignIn.status).toBe(200)
    const firstCookie = sessionCookie(firstSignIn)

    const secondSignIn = await signIn(originalPassword, '198.51.100.12', 'second-device')
    expect(secondSignIn.status).toBe(200)
    const secondCookie = sessionCookie(secondSignIn)

    const currentSession = await get('/api/auth/get-session', firstCookie)
    expect(currentSession.status).toBe(200)
    expect(((await currentSession.json()) as { user: { email: string } }).user.email).toBe(email)

    const listed = await get('/api/auth/list-sessions', firstCookie)
    expect(listed.status).toBe(200)
    const sessions = (await listed.json()) as Array<{ token: string; userAgent: string | null }>
    expect(sessions.length).toBeGreaterThanOrEqual(2)
    const secondSession = sessions.find((session) => session.userAgent === 'second-device')
    expect(secondSession).toBeDefined()

    const revoked = await post('/api/auth/revoke-session', { token: secondSession!.token }, firstCookie)
    expect(revoked.status).toBe(200)
    const revokedSession = await get('/api/auth/get-session', secondCookie)
    expect(await revokedSession.json()).toBeNull()

    const unknownReset = await post('/api/auth/request-password-reset', {
      email: `unknown-${email}`,
      redirectTo: `${origin}/reset-password`,
    })
    expect(unknownReset.status).toBe(200)

    const resetRequest = await post('/api/auth/request-password-reset', {
      email,
      redirectTo: `${origin}/reset-password`,
    })
    expect(resetRequest.status).toBe(200)

    const resetEmailUrl = await waitForEmailUrl('Reset your NoteApp password')
    const resetRedirect = await app.request(
      new Request(resetEmailUrl, {
        headers: { origin },
        redirect: 'manual',
      }),
    )
    expect(resetRedirect.status).toBeGreaterThanOrEqual(300)
    expect(resetRedirect.status).toBeLessThan(400)
    const resetLocation = resetRedirect.headers.get('location')
    expect(resetLocation).not.toBeNull()
    const resetToken = new URL(resetLocation!, origin).searchParams.get('token')
    expect(resetToken).not.toBeNull()

    const reset = await post('/api/auth/reset-password', {
      newPassword,
      token: resetToken,
    })
    expect(reset.status).toBe(200)

    const resetRevokedSession = await get('/api/auth/get-session', firstCookie)
    expect(await resetRevokedSession.json()).toBeNull()

    const oldPassword = await signIn(originalPassword, '198.51.100.13', 'old-password-device')
    expect(oldPassword.status).toBe(401)
    const newPasswordSignIn = await signIn(newPassword, '198.51.100.14', 'new-password-device')
    expect(newPasswordSignIn.status).toBe(200)
    expect(sessionCookie(newPasswordSignIn)).toStartWith('better-auth.session_token=')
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
        'x-forwarded-for': `198.51.100.${Math.floor(Math.random() * 100) + 100}`,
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
        'x-forwarded-for': '198.51.100.200',
        ...(cookie ? { cookie } : {}),
      },
    }),
  )
}

async function signIn(password: string, ip: string, userAgent: string): Promise<Response> {
  return app.request(
    new Request(`${origin}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin,
        'user-agent': userAgent,
        'x-forwarded-for': ip,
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

async function waitForEmailUrl(subject: string): Promise<string> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const list = (await fetch(`${mailpitUrl}/api/v1/messages`).then((response) =>
      response.json(),
    )) as {
      messages: Array<{ ID: string; Subject: string; To: Array<{ Address: string }> }>
    }
    const message = list.messages.find(
      (item) =>
        item.Subject === subject && item.To.some((recipient) => recipient.Address === email),
    )

    if (message) {
      const detail = (await fetch(`${mailpitUrl}/api/v1/message/${message.ID}`).then((response) =>
        response.json(),
      )) as { Text: string }
      const match = detail.Text.match(/https?:\/\/\S+/)
      if (match) return match[0]
    }

    await Bun.sleep(100)
  }

  throw new Error(`Timed out waiting for ${subject}.`)
}

async function cleanIntegrationState(): Promise<void> {
  await sql`DELETE FROM users WHERE email IN (${email}, ${`rejected-${email}`})`

  const list = (await fetch(`${mailpitUrl}/api/v1/messages`).then((response) =>
    response.json(),
  )) as {
    messages: Array<{ ID: string; To: Array<{ Address: string }> }>
  }
  const ids = list.messages
    .filter((message) => message.To.some((recipient) => recipient.Address === email))
    .map((message) => message.ID)

  if (ids.length > 0) {
    await fetch(`${mailpitUrl}/api/v1/messages`, {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ IDs: ids }),
    })
  }
}
