import type { CollectionAfterChangeHook } from 'payload'
import { writeLocalizedSlugs } from '../core/sync.js'
import { SKIP_CONTEXT_KEY } from '../types.js'
import { DEFAULT_HOME_SLUGS } from '../utils/paths.js'

export interface PopulateLocalizedSlugsOptions {
  locales: string[]
  slugField?: string
  fullPathField?: string
  homeSlugs?: string[]
  enableLogging?: boolean
}

/**
 * After a document is saved, mirror every locale's slug and full path into the
 * non-localized `localizedSlugs` group, which is what a language switcher,
 * `hreflang` tags and a sitemap need from a single read.
 *
 * It reads the document's real `slug` / `fullPath` fields — the full path
 * already includes the parent's — and writes once, through the database
 * adapter, only when the map changed (see `writeLocalizedSlugs`). Draft saves
 * update the latest version, so draft mode and live preview see the new paths
 * too.
 */
export const createPopulateLocalizedSlugsHook = (
  options: PopulateLocalizedSlugsOptions,
): CollectionAfterChangeHook => {
  const computeOptions = {
    locales: options.locales,
    slugField: options.slugField ?? 'slug',
    fullPathField: options.fullPathField ?? 'fullPath',
    homeSlugs: options.homeSlugs ?? DEFAULT_HOME_SLUGS,
  }

  return async ({ doc, operation, req, context, collection }) => {
    if (context?.[SKIP_CONTEXT_KEY]) return doc
    if (operation !== 'create' && operation !== 'update') return doc
    if (!doc?.id || !req?.payload?.db) return doc

    try {
      const result = await writeLocalizedSlugs({
        req,
        collection,
        id: doc.id,
        doc: doc as Record<string, unknown>,
        options: computeOptions,
      })

      if (options.enableLogging) {
        // eslint-disable-next-line no-console
        console.log(
          `[localized-slugs] ${collection.slug}/${doc.id}:`,
          JSON.stringify(result.localizedSlugs),
          result.wrote,
        )
      }

      return { ...doc, localizedSlugs: result.localizedSlugs }
    } catch (error) {
      // Derived data must never fail a save. The next save, or
      // `resyncLocalizedSlugs`, puts it right.
      req.payload.logger?.error?.({
        err: error,
        msg: `[localized-slugs] could not update localizedSlugs of ${collection.slug}/${doc.id}`,
      })
      return doc
    }
  }
}
