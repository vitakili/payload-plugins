import type { CollectionConfig, PayloadRequest, SanitizedCollectionConfig } from 'payload'
import { isHomeSlug, normalizePath, pickLocalized } from '../utils/paths.js'

export type StoredEntry = { slug: string | null; fullPath: string | null }
export type StoredLocalizedSlugs = Record<string, StoredEntry>

export interface ComputeOptions {
  locales: readonly string[]
  slugField: string
  fullPathField: string
  homeSlugs: string[]
}

/**
 * Turn a document's own slug and full-path fields into the `localizedSlugs`
 * map. Pure.
 *
 * `source` holds every locale (localized fields as `{ cs, en }`); `current`,
 * when given, is the document as just saved in `currentLocale` and wins for
 * that locale. Every locale gets an entry — `null`s for one with no slug — so
 * that writing the map replaces what was stored instead of merging into it
 * (a merge is how an old `fullPath` used to outlive every rename).
 *
 * The stored `fullPath` is taken as it is: it already includes the parent's
 * path. Only when it is missing is it derived from the slug.
 */
export function computeLocalizedSlugs(
  source: Record<string, unknown> | null | undefined,
  options: ComputeOptions,
  current?: { doc: Record<string, unknown>; locale: string },
): StoredLocalizedSlugs {
  const { locales, slugField, fullPathField, homeSlugs } = options
  const out: StoredLocalizedSlugs = {}

  for (const locale of locales) {
    const record = current && current.locale === locale ? current.doc : source
    const rawSlug = pickLocalized(record?.[slugField], locale)?.trim()
    const rawFullPath = pickLocalized(record?.[fullPathField], locale)?.trim()

    const slug = rawSlug ? rawSlug : null
    let fullPath: string | null = null

    if (isHomeSlug(slug, homeSlugs) || (rawFullPath && isHomeSlug(rawFullPath, homeSlugs))) {
      fullPath = '/'
    } else if (rawFullPath) {
      fullPath = normalizePath(rawFullPath) ?? null
    } else if (slug) {
      fullPath = normalizePath(slug) ?? null
    }

    out[locale] = { slug, fullPath }
  }

  return out
}

const entryEquals = (a: unknown, b: StoredEntry): boolean => {
  const x = (a && typeof a === 'object' ? a : {}) as Partial<StoredEntry>
  return (x.slug ?? null) === b.slug && (x.fullPath ?? null) === b.fullPath
}

export function localizedSlugsEqual(stored: unknown, next: StoredLocalizedSlugs): boolean {
  const map = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>
  return Object.keys(next).every((locale) => entryEquals(map[locale], next[locale]))
}

const hasDrafts = (config: CollectionConfig | SanitizedCollectionConfig): boolean =>
  Boolean(config.versions && typeof config.versions === 'object' && config.versions.drafts)

/** Is this save a publish (or a collection without drafts)? */
export function isPublishedSave(
  config: CollectionConfig | SanitizedCollectionConfig,
  doc: Record<string, unknown>,
  locale: string | undefined,
): boolean {
  if (!hasDrafts(config)) return true
  const status = (locale ? pickLocalized(doc._status, locale) : undefined) ?? doc._status
  return status !== 'draft'
}

export interface WriteArgs {
  req: PayloadRequest
  collection: SanitizedCollectionConfig
  id: number | string
  options: ComputeOptions
  /** The document as just saved, in `req.locale`. Omit to recompute from storage alone. */
  doc?: Record<string, unknown>
  /** Treat as a publish even if `doc` is missing. Default: decided from `doc._status`. */
  published?: boolean
  dryRun?: boolean
}

export interface WriteResult {
  localizedSlugs: StoredLocalizedSlugs
  /** What was (or, on a dry run, would be) written. */
  wrote: { document: boolean; version: boolean }
  previous: unknown
}

/**
 * Compute `localizedSlugs` for one document and store it: at most one write to
 * the document and one to its latest version, straight through the database
 * adapter. No operation runs, so no other hook fires, no version is created
 * and access is not consulted — this is derived data, not an edit.
 *
 * - The document and its latest version (what draft mode and live preview
 *   read) each get the map of their own stored slugs.
 * - Nothing is written when a stored map is already right.
 */
export async function writeLocalizedSlugs(args: WriteArgs): Promise<WriteResult> {
  const { req, collection, id, options, doc, dryRun = false } = args
  const { db } = req.payload
  const slug = collection.slug
  const locale = typeof req.locale === 'string' && req.locale !== 'all' ? req.locale : undefined
  const published = args.published ?? (doc ? isPublishedSave(collection, doc, locale) : true)

  // The document and its latest version each get the map of their *own*
  // stored slugs: a draft save changes only the version, a publish both, and
  // a save that sets `_status: 'draft'` without `draft: true` (seeders do)
  // writes the document too. Reading each one, rather than guessing which of
  // them this save touched, is right in every case.
  const main = (await db.findOne({
    collection: slug,
    where: { id: { equals: id } },
    locale: 'all',
    req,
  })) as Record<string, unknown> | null

  let latest: Record<string, unknown> | undefined
  if (collection.versions) {
    const res = await db.findVersions({
      collection: slug,
      where: { parent: { equals: id } },
      sort: '-updatedAt',
      limit: 1,
      pagination: false,
      locale: 'all',
      req,
    })
    latest = res.docs[0] as Record<string, unknown> | undefined
  }
  const latestVersion = latest?.version as Record<string, unknown> | undefined

  const mainMap = main ? computeLocalizedSlugs(main, options) : null
  const versionMap = latestVersion ? computeLocalizedSlugs(latestVersion, options) : null
  // What the caller sees: the map of whichever copy this save is about.
  const localizedSlugs =
    (published ? mainMap : versionMap) ??
    mainMap ??
    versionMap ??
    computeLocalizedSlugs(doc ?? null, options, doc && locale ? { doc, locale } : undefined)

  const writeDocument = Boolean(mainMap) && !localizedSlugsEqual(main?.localizedSlugs, mainMap!)
  const writeVersion =
    Boolean(latest && versionMap) && !localizedSlugsEqual(latestVersion?.localizedSlugs, versionMap!)

  if (!dryRun && writeDocument) {
    await db.updateOne({
      collection: slug,
      id,
      data: { localizedSlugs: mainMap },
      req,
      returning: false,
    })
  }

  if (!dryRun && writeVersion && latest && latestVersion) {
    // Same shape Payload passes when it updates an autosave version in place:
    // the whole version, all locales.
    const { id: versionId, ...rest } = latest
    await db.updateVersion({
      collection: slug,
      id: versionId as number | string,
      versionData: {
        ...(rest as Record<string, unknown>),
        version: { ...latestVersion, localizedSlugs: versionMap },
      } as never,
      req,
      returning: false,
    })
  }

  return {
    localizedSlugs,
    wrote: { document: writeDocument, version: writeVersion },
    previous: (published ? main?.localizedSlugs : latestVersion?.localizedSlugs) ?? null,
  }
}
