/**
 * The plugin against a real Payload: real operations, real hook order, real
 * versions and drafts, real database adapter writes. Run once per adapter
 * (`sqlite.int.test.ts`, `mongo.int.test.ts`), because the plugin writes
 * through the adapter directly and the two store localized data differently.
 */
import { buildConfig, getPayload, type Config, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { localizedSlugsPlugin } from '../../src/index'
import { findByLocalizedPath, getAlternateLanguages, resyncLocalizedSlugs } from '../../src/server'
import { slugify } from '../../src/utils/slugify'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- test documents of any shape
type Doc = Record<string, any>



export function runScenarios(adapterName: string, makeDb: () => Promise<{
    db: Config['db']
    stop?: () => Promise<unknown>
    ready?: (payload: Payload) => Promise<void>
  }>,
) {
let payload: Payload
let stop: (() => Promise<unknown>) | undefined

beforeAll(async () => {
  const made = await makeDb()
  stop = made.stop
  const config = await buildConfig({
    secret: 'test-secret',
    telemetry: false,
    db: made.db,
    localization: { locales: ['cs', 'en'], defaultLocale: 'cs' },
    typescript: { autoGenerate: false },
    collections: [
      {
        // Plugin-owned slug and fullPath; drafts; a self parent; a tenant.
        slug: 'pages',
        versions: { drafts: true },
        fields: [
          { name: 'title', type: 'text', localized: true },
          { name: 'parent', type: 'relationship', relationTo: 'pages' },
          { name: 'tenant', type: 'text' },
          { name: 'tags', type: 'array', fields: [{ name: 'label', type: 'text' }] },
        ],
      },
      {
        // The app brings its own fields, the way Rezervos and kilivi-dev do.
        slug: 'legacy',
        fields: [
          { name: 'title', type: 'text', localized: true },
          { name: 'slug', type: 'text', localized: true },
          { name: 'fullPath', type: 'text', localized: true },
        ],
      },
    ],
    plugins: [
      localizedSlugsPlugin({
        collections: ['pages', { collection: 'legacy', generateFromTitle: true }],
      }),
    ],
  })
  payload = await getPayload({ config })
  await made.ready?.(payload)
}, 60_000)

afterAll(async () => {
  await payload?.db?.destroy?.()
  await stop?.()
}, 60_000)

const create = (data: Doc, locale = 'cs', draft = false) =>
  payload.create({ collection: 'pages', data, locale, draft, depth: 0 }) as Promise<Doc>
const update = (id: Doc['id'], data: Doc, locale = 'cs', draft = false) =>
  payload.update({ collection: 'pages', id, data, locale, draft, depth: 0 }) as Promise<Doc>
const read = (id: Doc['id'], locale: string, draft = false) =>
  payload.findByID({ collection: 'pages', id, locale, draft, depth: 0 }) as Promise<Doc>

describe('fields the plugin adds', () => {
  it('generates the slug and full path of each locale from its own title', async () => {
    const page = await create({ title: 'Pokoje', _status: 'published' })
    await update(page.id, { title: 'Rooms' }, 'en')

    const cs = await read(page.id, 'cs')
    const en = await read(page.id, 'en')
    expect([cs.slug, cs.fullPath, en.slug, en.fullPath]).toEqual(['pokoje', '/pokoje', 'rooms', '/rooms'])
    expect(en.localizedSlugs).toEqual({
      cs: { slug: 'pokoje', fullPath: '/pokoje' },
      en: { slug: 'rooms', fullPath: '/rooms' },
    })
  })

  it('nests the full path under the parent, in localizedSlugs too', async () => {
    const parent = await create({ title: 'Ubytování', _status: 'published' })
    await update(parent.id, { title: 'Accommodation' }, 'en')
    const child = await create({ title: 'Dvoulůžkový pokoj', parent: parent.id, _status: 'published' })
    await update(child.id, { title: 'Double room' }, 'en')

    const doc = await read(child.id, 'cs')
    expect(doc.fullPath).toBe('/ubytovani/dvouluzkovy-pokoj')
    expect(doc.localizedSlugs).toEqual({
      cs: { slug: 'dvouluzkovy-pokoj', fullPath: '/ubytovani/dvouluzkovy-pokoj' },
      en: { slug: 'double-room', fullPath: '/accommodation/double-room' },
    })
  })

  it('moves the children when the parent is renamed', async () => {
    const parent = await create({ title: 'Služby', _status: 'published' })
    const child = await create({ title: 'Masáž', parent: parent.id, _status: 'published' })
    const grandchild = await create({ title: 'Thajská', parent: child.id, _status: 'published' })

    await update(parent.id, { title: 'Procedury' })

    expect((await read(child.id, 'cs')).localizedSlugs.cs.fullPath).toBe('/procedury/masaz')
    expect((await read(grandchild.id, 'cs')).fullPath).toBe('/procedury/masaz/thajska')
  })

  it('keeps a slug the editor typed and stops following the title', async () => {
    const page = await create({ title: 'Kontaktní údaje', _status: 'published' })
    await update(page.id, { slug: 'kontakt' })
    await update(page.id, { title: 'Kontakty a mapa' })

    const doc = await read(page.id, 'cs')
    expect(doc.slug).toBe('kontakt')
    expect(doc.slugFromTitle).toBe(false)
  })

  it('keeps slugs unique among siblings of one tenant, not across parents or tenants', async () => {
    const a = await create({ title: 'Ceník', tenant: 't1', _status: 'published' })
    const b = await create({ title: 'Ceník', tenant: 't1', _status: 'published' })
    const other = await create({ title: 'Ceník', tenant: 't2', _status: 'published' })
    const parent = await create({ title: 'Akce', tenant: 't1', _status: 'published' })
    const nested = await create({ title: 'Ceník', tenant: 't1', parent: parent.id, _status: 'published' })

    expect([a.slug, b.slug, other.slug, nested.slug]).toEqual(['cenik', 'cenik-2', 'cenik', 'cenik'])
  })

  it('transliterates letters NFD does not decompose', () => {
    expect(slugify('Łódź')).toBe('lodz')
  })
})

describe('writing localizedSlugs', () => {
  it('writes once through the adapter: no extra operation, no extra version', async () => {
    const page = await create({ title: 'Galerie', _status: 'published' })
    const before = await payload.countVersions({ collection: 'pages', where: { parent: { equals: page.id } } })
    const updateSpy = vi.spyOn(payload, 'update')
    const dbSpy = vi.spyOn(payload.db, 'updateOne')

    await update(page.id, { title: 'Fotogalerie' })

    const after = await payload.countVersions({ collection: 'pages', where: { parent: { equals: page.id } } })
    expect(after.totalDocs - before.totalDocs).toBe(1)
    expect(updateSpy).toHaveBeenCalledTimes(1) // only the test's own call
    // Payload's own write + ours.
    expect(dbSpy).toHaveBeenCalledTimes(2)
    updateSpy.mockRestore()
    dbSpy.mockRestore()
  })

  it('writes nothing when nothing changed', async () => {
    const page = await create({ title: 'Blog', _status: 'published' })
    const dbSpy = vi.spyOn(payload.db, 'updateOne')
    const versionSpy = vi.spyOn(payload.db, 'updateVersion')
    await update(page.id, { tenant: 'same-paths' })
    expect(dbSpy).toHaveBeenCalledTimes(1) // Payload's own
    expect(versionSpy).not.toHaveBeenCalled()
    dbSpy.mockRestore()
    versionSpy.mockRestore()
  })

  it('keeps the rest of the document intact', async () => {
    const page = await create({ title: 'Tým', tags: [{ label: 'a' }, { label: 'b' }], _status: 'published' })
    await update(page.id, { title: 'Náš tým' })
    const doc = await read(page.id, 'cs')
    expect(doc.tags.map((t: Doc) => t.label)).toEqual(['a', 'b'])
    expect(doc.localizedSlugs.cs.slug).toBe('nas-tym')
  })

  it('updates the draft for draft mode, and the published document only on publish', async () => {
    const page = await create({ title: 'Recenze', tags: [{ label: 'x' }], _status: 'published' })
    await update(page.id, { title: 'Hodnocení' }, 'cs', true)
    await update(page.id, { title: 'Reviews' }, 'en', true)

    const draft = await read(page.id, 'cs', true)
    expect(draft.localizedSlugs.cs.slug).toBe('hodnoceni')
    expect(draft.localizedSlugs.en.slug).toBe('reviews')
    // The version was rewritten in place: nothing else on it may change.
    expect(draft.title).toBe('Hodnocení')
    expect(draft.tags.map((t: Doc) => t.label)).toEqual(['x'])
    expect((await read(page.id, 'cs', false)).localizedSlugs.cs.slug).toBe('recenze')

    await update(page.id, { _status: 'published' })
    expect((await read(page.id, 'cs', false)).localizedSlugs.cs.slug).toBe('hodnoceni')
  })

  it('writes the document of a page saved with _status draft but no draft flag (seeders)', async () => {
    // Payload writes the document itself here, and public reads use it.
    const page = await create({ title: 'Ochrana údajů', _status: 'draft' })
    const stored = (await payload.db.findOne({
      collection: 'pages',
      where: { id: { equals: page.id } },
      locale: 'all',
    })) as Doc
    expect(stored.localizedSlugs.cs).toEqual({ slug: 'ochrana-udaju', fullPath: '/ochrana-udaju' })
  })

  it('mirrors an app-owned nested fullPath as stored (the 1.x generateFromTitle bug)', async () => {
    const fields = payload.collections.legacy.config.fields.map((f: Doc) => f.name)
    expect(fields.filter((n: string) => n === 'slug')).toHaveLength(1)
    expect(fields).not.toContain('slugFromTitle')

    const doc = (await payload.create({
      collection: 'legacy',
      locale: 'cs',
      data: { title: 'Dvoulůžkový pokoj', slug: 'pokoj-pro-dva', fullPath: 'pokoje/pokoj-pro-dva' },
    })) as Doc
    expect(doc.localizedSlugs.cs).toEqual({ slug: 'pokoj-pro-dva', fullPath: '/pokoje/pokoj-pro-dva' })
  })
})

describe('server helpers', () => {
  it('finds a document by path, whichever way the path was stored', async () => {
    const doc = (await payload.create({
      collection: 'legacy',
      locale: 'cs',
      data: { title: 'O nás', slug: 'o-nas', fullPath: 'o-nas' },
    })) as Doc
    const found = await findByLocalizedPath<Doc>(payload, {
      collection: 'legacy',
      path: '/o-nas/',
      locale: 'cs',
      overrideAccess: true,
    })
    expect(found?.id).toBe(doc.id)
    expect(getAlternateLanguages(found, { locales: ['cs', 'en'], baseUrl: 'https://x.cz' })).toEqual({
      cs: 'https://x.cz/cs/o-nas',
    })
  })

  it('resyncs a stale map without saving the document', async () => {
    const page = await create({ title: 'Kariéra', _status: 'published' })
    await payload.db.updateOne({
      collection: 'pages',
      id: page.id,
      data: { localizedSlugs: { cs: { slug: 'stary', fullPath: '/stary' }, en: { slug: null, fullPath: null } } },
    })

    const dry = await resyncLocalizedSlugs(payload, { collection: 'pages', dryRun: true, where: { id: { equals: page.id } } })
    expect(dry.changed).toHaveLength(1)
    expect((await read(page.id, 'cs')).localizedSlugs.cs.slug).toBe('stary')

    await resyncLocalizedSlugs(payload, { collection: 'pages', where: { id: { equals: page.id } } })
    expect((await read(page.id, 'cs')).localizedSlugs.cs).toEqual({ slug: 'kariera', fullPath: '/kariera' })
  })

  it('resyncs every document, not only the first batch', async () => {
    for (const n of [1, 2, 3, 4, 5]) await create({ title: `Dávka ${n}`, _status: 'published' })
    const total = await payload.count({ collection: 'pages' })
    expect(total.totalDocs).toBeGreaterThan(4)

    const result = await resyncLocalizedSlugs(payload, { collection: 'pages', dryRun: true, batchSize: 2 })
    expect(result.checked).toBe(total.totalDocs)
  })
})
}
