import 'dotenv/config'
import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'sqlite',
  out: './drizzle',
  schema: './src/server/db/schema.ts',
  dbCredentials: {
    url: process.env.DATABASE_PATH || './data/noteapp.sqlite',
  },
  strict: true,
  verbose: true,
})
