import { afterEach, describe, expect, it } from 'bun:test'
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createDatabase } from '.'

const temporaryDirectories: string[] = []

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

describe('SQLite database', () => {
  it('creates a missing database file and applies migrations automatically', () => {
    const directory = mkdtempSync(join(tmpdir(), 'noteapp-sqlite-'))
    temporaryDirectories.push(directory)
    const databasePath = join(directory, 'nested', 'noteapp.sqlite')

    const database = createDatabase({ DATABASE_PATH: databasePath })

    expect(existsSync(databasePath)).toBe(true)
    expect(statSync(databasePath).mode & 0o777).toBe(0o600)
    expect(
      database.$client
        .query("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'")
        .get(),
    ).toEqual({ name: 'users' })

    database.$client.close()
  })
})
