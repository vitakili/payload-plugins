// @vitest-environment node
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { runScenarios } from './scenarios'

runScenarios('sqlite', async () => ({
  db: sqliteAdapter({ client: { url: ':memory:' }, push: true }),
}))
