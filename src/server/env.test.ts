import { describe, expect, it } from 'bun:test'
import { readServerEnv } from './env'

const validEnv = {
  DATABASE_URL: 'postgresql://noteapp:noteapp@localhost:5432/noteapp',
  BETTER_AUTH_SECRET: 'a-secure-test-secret-with-32-characters',
  BETTER_AUTH_URL: 'http://localhost:5173',
  TRUSTED_ORIGINS: 'http://localhost:5173,http://localhost:3000',
  SMTP_HOST: 'localhost',
  SMTP_PORT: '1025',
  SMTP_SECURE: 'false',
  SMTP_FROM: 'NoteApp <no-reply@noteapp.local>',
}

describe('server environment', () => {
  it('parses the complete local configuration and deduplicates the base origin', () => {
    expect(readServerEnv(validEnv)).toEqual({
      DATABASE_URL: validEnv.DATABASE_URL,
      BETTER_AUTH_SECRET: validEnv.BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: validEnv.BETTER_AUTH_URL,
      TRUSTED_ORIGINS: ['http://localhost:5173', 'http://localhost:3000'],
      SMTP_HOST: 'localhost',
      SMTP_PORT: 1025,
      SMTP_SECURE: false,
      SMTP_FROM: validEnv.SMTP_FROM,
    })
  })

  it('rejects short authentication secrets', () => {
    expect(() => readServerEnv({ ...validEnv, BETTER_AUTH_SECRET: 'too-short' })).toThrow(
      'BETTER_AUTH_SECRET must contain at least 32 characters.',
    )
  })

  it('rejects origins with paths or credentials', () => {
    expect(() =>
      readServerEnv({ ...validEnv, TRUSTED_ORIGINS: 'https://user@example.com/path' }),
    ).toThrow('TRUSTED_ORIGINS must contain exact HTTP(S) origins')
  })

  it('requires SMTP credentials as a pair', () => {
    expect(() => readServerEnv({ ...validEnv, SMTP_USER: 'mailer' })).toThrow(
      'SMTP_USER and SMTP_PASSWORD must be configured together.',
    )
  })

  it('rejects invalid SMTP ports and booleans', () => {
    expect(() => readServerEnv({ ...validEnv, SMTP_PORT: '70000' })).toThrow(
      'SMTP_PORT must be an integer between 1 and 65535.',
    )
    expect(() => readServerEnv({ ...validEnv, SMTP_SECURE: 'yes' })).toThrow(
      'SMTP_SECURE must be true or false.',
    )
  })
})
