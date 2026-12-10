// @vitest-environment node
import { mongooseAdapter } from '@payloadcms/db-mongodb'
import { MongoMemoryReplSet } from 'mongodb-memory-server'
import { runScenarios } from './scenarios'

// A replica set, so writes run in transactions as they do on Atlas.
runScenarios('mongodb', async () => {
  const server = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
  return {
    db: mongooseAdapter({ url: server.getUri('localized-slugs') }),
    stop: () => server.stop(),
    // A fresh database: create the collections and indexes before the first
    // transaction, or Mongo aborts it ("catalog changes").
    ready: async (payload) => {
      const db = payload.db as unknown as {
        collections: Record<string, { createCollection: () => Promise<unknown>; init: () => Promise<unknown> }>
        versions: Record<string, { createCollection: () => Promise<unknown>; init: () => Promise<unknown> }>
      }
      for (const model of [...Object.values(db.collections), ...Object.values(db.versions)]) {
        await model.createCollection()
        await model.init()
      }
    },
  }
})
