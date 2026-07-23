import { drizzle } from 'drizzle-orm/bun-sql'
import type { ServerEnv } from '../env'
import * as schema from './schema'

export function createDatabase(env: Pick<ServerEnv, 'DATABASE_URL'>) {
  return drizzle(env.DATABASE_URL, { schema })
}

export type Database = ReturnType<typeof createDatabase>
