import { describe, expect, it } from 'bun:test'

Object.assign(Bun.env, {
  DATABASE_URL: 'postgresql://noteapp:noteapp@localhost:5432/noteapp',
  BETTER_AUTH_SECRET: 'a-secure-test-secret-with-32-characters',
  BETTER_AUTH_URL: 'http://localhost:3000',
  TRUSTED_ORIGINS: 'http://localhost:3000',
  SMTP_HOST: 'localhost',
  SMTP_PORT: '1025',
  SMTP_SECURE: 'false',
  SMTP_FROM: 'NoteApp <no-reply@noteapp.local>',
})

const { app } = await import('./app')

describe('Hono application', () => {
  it('reports API health without an external service', async () => {
    const response = await app.request('/api/health')

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'ok' })
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
  })

  it('routes auth requests before the generic API fallback', async () => {
    const response = await app.request('/api/auth/not-a-route')

    expect(response.status).toBe(404)
    expect(await response.text()).not.toBe('{"error":"Not found"}')
  })

  it('returns JSON for unknown application API routes instead of the SPA', async () => {
    const response = await app.request('/api/notes')

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: 'Not found' })
  })
})
