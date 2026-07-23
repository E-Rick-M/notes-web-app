import { Database as SQLiteDatabase } from 'bun:sqlite'
import { chmodSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { drizzle } from 'drizzle-orm/bun-sqlite'
import { migrate } from 'drizzle-orm/bun-sqlite/migrator'
import type { ServerEnv } from '../env'
import * as schema from './schema'

const MIGRATIONS_FOLDER = resolve('drizzle')

export function createDatabase(env: Pick<ServerEnv, 'DATABASE_PATH'>) {
  const resolvedPath = env.DATABASE_PATH === ':memory:' ? null : resolve(env.DATABASE_PATH)

  if (resolvedPath !== null) {
    mkdirSync(dirname(resolvedPath), { recursive: true, mode: 0o700 })
  }

  const sqlite = new SQLiteDatabase(env.DATABASE_PATH, { create: true, strict: true })

  if (resolvedPath !== null) {
    chmodSync(resolvedPath, 0o600)
  }

  sqlite.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;')

  const database = drizzle(sqlite, { schema })
  migrate(database, { migrationsFolder: MIGRATIONS_FOLDER })

  if (resolvedPath !== null) {
    for (const databaseFile of [resolvedPath, `${resolvedPath}-wal`, `${resolvedPath}-shm`]) {
      if (existsSync(databaseFile)) chmodSync(databaseFile, 0o600)
    }
  }

  return database
}

export type Database = ReturnType<typeof createDatabase>
