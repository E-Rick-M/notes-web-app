import { drizzleAdapter, type DB } from '@better-auth/drizzle-adapter'
import { betterAuth } from 'better-auth'
import * as schema from './db/schema'
import { queueAuthEmail, type AuthEmailSender } from './email'
import type { ServerEnv } from './env'

export function createNoteAppAuth(env: ServerEnv, database: DB, email: AuthEmailSender) {
  return betterAuth({
    appName: 'NoteApp',
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: env.TRUSTED_ORIGINS,
    database: drizzleAdapter(database, {
      provider: 'pg',
      schema,
      usePlural: true,
    }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        queueAuthEmail(email.send('password-reset', user.email, url))
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      sendVerificationEmail: async ({ user, url }) => {
        queueAuthEmail(email.send('verification', user.email, url))
      },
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
