export interface ServerEnv {
  DATABASE_URL: string
  BETTER_AUTH_SECRET: string
  BETTER_AUTH_URL: string
  TRUSTED_ORIGINS: string[]
  SMTP_HOST: string
  SMTP_PORT: number
  SMTP_SECURE: boolean
  SMTP_FROM: string
  SMTP_USER?: string
  SMTP_PASSWORD?: string
}

type EnvSource = Record<string, string | undefined>

export function readServerEnv(source: EnvSource = process.env): ServerEnv {
  const databaseUrl = required(source, 'DATABASE_URL')
  const authSecret = required(source, 'BETTER_AUTH_SECRET')
  const authUrl = parseOrigin(required(source, 'BETTER_AUTH_URL'), 'BETTER_AUTH_URL')
  const trustedOrigins = required(source, 'TRUSTED_ORIGINS')
    .split(',')
    .map((origin) => parseOrigin(origin.trim(), 'TRUSTED_ORIGINS'))
  const smtpPort = parsePort(required(source, 'SMTP_PORT'))
  const smtpSecure = parseBoolean(required(source, 'SMTP_SECURE'), 'SMTP_SECURE')
  const smtpUser = optional(source, 'SMTP_USER')
  const smtpPassword = optional(source, 'SMTP_PASSWORD')

  if (authSecret.length < 32) {
    throw new Error('BETTER_AUTH_SECRET must contain at least 32 characters.')
  }

  if ((smtpUser === undefined) !== (smtpPassword === undefined)) {
    throw new Error('SMTP_USER and SMTP_PASSWORD must be configured together.')
  }

  const databaseProtocol = new URL(databaseUrl).protocol
  if (databaseProtocol !== 'postgres:' && databaseProtocol !== 'postgresql:') {
    throw new Error('DATABASE_URL must be a PostgreSQL URL.')
  }

  return {
    DATABASE_URL: databaseUrl,
    BETTER_AUTH_SECRET: authSecret,
    BETTER_AUTH_URL: authUrl,
    TRUSTED_ORIGINS: [...new Set([authUrl, ...trustedOrigins])],
    SMTP_HOST: required(source, 'SMTP_HOST'),
    SMTP_PORT: smtpPort,
    SMTP_SECURE: smtpSecure,
    SMTP_FROM: required(source, 'SMTP_FROM'),
    ...(smtpUser === undefined ? {} : { SMTP_USER: smtpUser, SMTP_PASSWORD: smtpPassword }),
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

function optional(source: EnvSource, name: string): string | undefined {
  const value = source[name]
  return value === undefined || value.trim() === '' ? undefined : value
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

function parsePort(value: string): number {
  const port = Number(value)

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('SMTP_PORT must be an integer between 1 and 65535.')
  }

  return port
}

function parseBoolean(value: string, name: string): boolean {
  if (value === 'true') return true
  if (value === 'false') return false
  throw new Error(`${name} must be true or false.`)
}
