import { describe, expect, it } from 'bun:test'
import { readServerEnv } from './env'

const validEnv = {
  DATABASE_PATH: './data/test-noteapp.sqlite',
  BETTER_AUTH_SECRET: 'a-secure-test-secret-with-32-characters',
  BETTER_AUTH_URL: 'http://localhost:5173',
  TRUSTED_ORIGINS: 'http://localhost:5173,http://localhost:3000',
}

describe('server environment', () => {
  it('parses the complete local configuration and deduplicates the base origin', () => {
    expect(readServerEnv(validEnv)).toEqual({
      DATABASE_PATH: validEnv.DATABASE_PATH,
      BETTER_AUTH_SECRET: validEnv.BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: validEnv.BETTER_AUTH_URL,
      TRUSTED_ORIGINS: ['http://localhost:5173', 'http://localhost:3000'],
    })
  })

  it('uses a local SQLite file when no database path is configured', () => {
    const { DATABASE_PATH: _, ...withoutDatabasePath } = validEnv
    expect(readServerEnv(withoutDatabasePath).DATABASE_PATH).toBe('./data/noteapp.sqlite')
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
})
