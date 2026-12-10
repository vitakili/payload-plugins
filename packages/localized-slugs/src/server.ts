import type { Payload, PayloadRequest, Where } from 'payload'
import { createLocalReq } from 'payload'
import { writeLocalizedSlugs, type StoredLocalizedSlugs } from './core/sync.js'
import { CONFIG_CUSTOM_KEY, type ResolvedCollectionOptions } from './types.js'
import { normalizePath } from './utils/paths.js'

export {
  buildLocalizedHref,
  getAlternateLanguages,
  getLocalizedPaths,
  localeSwitchHref,
  normalizePath,
} from './utils/paths.js'
export type {
  AlternateLanguagesOptions,
  LocalePrefixOptions,
  LocaleSwitchOptions,
  LocalizedSlugEntry,
  LocalizedSlugsMap,
} from './utils/paths.js'

type PluginCustom = {
  locales: string[]
  collections: Record<string, ResolvedCollectionOptions>
}

/** The options the plugin resolved for a collection, or undefined if it is not configured. */
export function getLocalizedSlugsOptions(
  payload: Payload,
  collection: string,
): ResolvedCollectionOptions | undefined {
  const custom = (payload.config.custom as Record<string, unknown> | undefined)?.[CONFIG_CUSTOM_KEY] as
    | PluginCustom
    | undefined
  return custom?.collections?.[collection]
}

export interface FindByLocalizedPathArgs {
  collection: string
  /** The path inside the locale, without the locale prefix: `/rooms/double-room`, `/` for home. */
  path: string
  locale: string
  /** Extra conditions, e.g. `{ tenant: { equals: id } }`. */
  where?: Where
  draft?: boolean
  depth?: number
  overrideAccess?: boolean
  req?: Partial<PayloadRequest>
}

/**
 * The document published at a path in a locale. Matches the stored `fullPath`
 * whether it was saved as `/o-nas` or `o-nas` (and `/`, `''` or a home slug for
 * the home page), since applications have stored both.
 */
export async function findByLocalizedPath<T = Record<string, unknown>>(
  payload: Payload,
  args: FindByLocalizedPathArgs,
): Promise<T | null> {
  const options = getLocalizedSlugsOptions(payload, args.collection)
  const fullPathField = options?.fullPathField ?? 'fullPath'
  const homeSlugs = options?.homeSlugs ?? ['home']
  const path = normalizePath(args.path) ?? '/'

  const variants =
    path === '/'
      ? ['/', '', ...homeSlugs, ...homeSlugs.map((h) => `/${h}`)]
      : [path, path.slice(1)]

  const conditions: Where[] = [{ [fullPathField]: { in: variants } }]
  if (args.where) conditions.push(args.where)

  const { docs } = await payload.find({
    collection: args.collection,
    where: { and: conditions },
    locale: args.locale,
    draft: args.draft,
    depth: args.depth ?? 1,
    limit: 1,
    pagination: false,
    overrideAccess: args.overrideAccess ?? false,
    req: args.req,
  })
  return (docs[0] as T | undefined) ?? null
}

export interface ResyncArgs {
  collection: string
  /** Report what would change without writing. */
  dryRun?: boolean
  where?: Where
  /** Documents per batch (default 100). */
  batchSize?: number
}

export interface ResyncResult {
  checked: number
  changed: { id: number | string; before: unknown; after: StoredLocalizedSlugs }[]
}

/**
 * Recompute `localizedSlugs` for every document of a collection from what is
 * stored, without saving the documents (no hooks, no versions). For data saved
 * before 2.0, or after slugs were changed directly in the database.
 *
 * It does not recompute `fullPath` itself; for that, re-save the documents.
 */
export async function resyncLocalizedSlugs(
  payload: Payload,
  args: ResyncArgs,
): Promise<ResyncResult> {
  const options = getLocalizedSlugsOptions(payload, args.collection)
  if (!options) {
    throw new Error(`[localized-slugs] collection "${args.collection}" is not configured`)
  }
  const collection = payload.collections[args.collection]?.config
  if (!collection) throw new Error(`[localized-slugs] unknown collection "${args.collection}"`)

  const req = await createLocalReq({}, payload)
  const result: ResyncResult = { checked: 0, changed: [] }
  const limit = args.batchSize ?? 100

  for (let page = 1; ; page++) {
    const res = await payload.db.find({
      collection: args.collection,
      where: args.where ?? {},
      limit,
      page,
      sort: 'id',
      // Without it the Mongo adapter neither applies `page` nor counts, so
      // `hasNextPage` is false and only the first batch was ever resynced.
      pagination: true,
      req,
    })
    for (const doc of res.docs as { id: number | string }[]) {
      result.checked++
      const r = await writeLocalizedSlugs({
        req,
        collection,
        id: doc.id,
        options: {
          locales: options.locales,
          slugField: options.slugField,
          fullPathField: options.fullPathField,
          homeSlugs: options.homeSlugs,
        },
        published: true,
        dryRun: args.dryRun,
      })
      if (r.wrote.document || r.wrote.version) {
        result.changed.push({ id: doc.id, before: r.previous, after: r.localizedSlugs })
      }
    }
    if (!res.hasNextPage || res.docs.length < limit) break
  }

  return result
}
