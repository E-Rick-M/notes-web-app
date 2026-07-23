export interface ServerEnv {
  DATABASE_PATH: string
  BETTER_AUTH_SECRET: string
  BETTER_AUTH_URL: string
  TRUSTED_ORIGINS: string[]
}

type EnvSource = Record<string, string | undefined>

export function readServerEnv(source: EnvSource = process.env): ServerEnv {
  const databasePath =
    source.DATABASE_PATH === undefined || source.DATABASE_PATH === ''
      ? './data/noteapp.sqlite'
      : required(source, 'DATABASE_PATH')
  const authSecret = required(source, 'BETTER_AUTH_SECRET')
  const authUrl = parseOrigin(required(source, 'BETTER_AUTH_URL'), 'BETTER_AUTH_URL')
  const trustedOrigins = required(source, 'TRUSTED_ORIGINS')
    .split(',')
    .map((origin) => parseOrigin(origin.trim(), 'TRUSTED_ORIGINS'))

  if (authSecret.length < 32) {
    throw new Error('BETTER_AUTH_SECRET must contain at least 32 characters.')
  }

  if (databasePath.includes('\0')) {
    throw new Error('DATABASE_PATH must be a valid file path.')
  }

  return {
    DATABASE_PATH: databasePath,
    BETTER_AUTH_SECRET: authSecret,
    BETTER_AUTH_URL: authUrl,
    TRUSTED_ORIGINS: [...new Set([authUrl, ...trustedOrigins])],
  }
}

function required(source: EnvSource, name: string): string {
  const value = source[name]

  if (value === undefined || value.trim() === '') {
    throw new Error(`${name} is required.`)
  }

  if (value !== value.trim()) {
    throw new Error(`${name} must not contain leading or trailing whitespace.`)
  }

  return value
}

function parseOrigin(value: string, name: string): string {
  let url: URL

  try {
    url = new URL(value)
  } catch {
    throw new Error(`${name} must contain valid origins.`)
  }

  if (
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    url.origin !== value ||
    url.username !== '' ||
    url.password !== ''
  ) {
    throw new Error(`${name} must contain exact HTTP(S) origins without paths or credentials.`)
  }

  return url.origin
}
