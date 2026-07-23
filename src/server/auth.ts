import { createNoteAppAuth } from './auth-config'
import { createDatabase } from './db'
import { readServerEnv } from './env'

const env = readServerEnv()

export const auth = createNoteAppAuth(env, createDatabase(env))
