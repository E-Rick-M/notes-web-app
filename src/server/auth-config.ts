import { drizzleAdapter, type DB } from '@better-auth/drizzle-adapter'
import { betterAuth } from 'better-auth'
import * as schema from './db/schema'
import type { ServerEnv } from './env'

export function createNoteAppAuth(env: ServerEnv, database: DB) {
  return betterAuth({
    appName: 'NoteApp',
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: env.TRUSTED_ORIGINS,
    database: drizzleAdapter(database, {
      provider: 'sqlite',
      schema,
      usePlural: true,
    }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
    },
    session: {
      cookieCache: {
        enabled: false,
      },
    },
    rateLimit: {
      enabled: true,
      storage: 'memory',
    },
    telemetry: {
      enabled: false,
    },
  })
}
