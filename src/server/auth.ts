import { createNoteAppAuth } from './auth-config'
import { createDatabase } from './db'
import { createAuthEmailSender } from './email'
import { readServerEnv } from './env'

const env = readServerEnv()

export const auth = createNoteAppAuth(env, createDatabase(env), createAuthEmailSender(env))
