import type { CollectionConfig, Config, Field, Plugin } from 'payload'
import { createLocalizedSlugField } from './fields/localizedSlugField.js'
import { createResaveChildrenHook, createSlugFields } from './fields/slugFields.js'
import { createPopulateLocalizedSlugsHook } from './hooks/populateLocalizedSlugs.js'
import { getTranslations } from './translations.js'
import {
  CONFIG_CUSTOM_KEY,
  type LocalizedSlugsCollectionConfig,
  type LocalizedSlugsPluginOptions,
  type ResolvedCollectionOptions,
} from './types.js'
import { DEFAULT_HOME_SLUGS } from './utils/paths.js'

export type {
  LocalizedSlugsCollectionConfig,
  LocalizedSlugsPluginOptions,
  ResolvedCollectionOptions,
} from './types.js'

/** Top-level field names, looking through rows, collapsibles and unnamed tabs. */
function topLevelFieldNames(fields: Field[] = []): Set<string> {
  const names = new Set<string>()
  const walk = (list: Field[]) => {
    for (const field of list) {
      if ('name' in field && field.name) {
        names.add(field.name)
        continue
      }
      if (field.type === 'row' || field.type === 'collapsible') walk(field.fields)
      if (field.type === 'tabs') {
        for (const tab of field.tabs) if (!('name' in tab && tab.name)) walk(tab.fields)
      }
    }
  }
  walk(fields)
  return names
}

function localesFromConfig(config: Config): string[] {
  const locales = config.localization ? config.localization.locales : []
  return locales.map((l) => (typeof l === 'string' ? l : l.code))
}

function resolveCollection(
  entry: string | LocalizedSlugsCollectionConfig,
  collection: CollectionConfig,
  locales: string[],
  enableLogging: boolean,
): ResolvedCollectionOptions {
  const c: LocalizedSlugsCollectionConfig = typeof entry === 'string' ? { collection: entry } : entry
  const slugField = c.slugField ?? 'slug'
  const fullPathField = c.fullPathField ?? 'fullPath'
  const existing = topLevelFieldNames(collection.fields)
  const addFields = c.addFields ?? 'auto'
  const owns = {
    slug: addFields === true || (addFields === 'auto' && !existing.has(slugField)),
    fullPath: addFields === true || (addFields === 'auto' && !existing.has(fullPathField)),
  }

  return {
    collection: c.collection,
    slugField,
    fullPathField,
    titleField: c.titleField ?? 'title',
    generateFromTitle: c.generateFromTitle ?? true,
    parentField: c.parentField === undefined ? 'parent' : c.parentField,
    unique: c.unique ?? true,
    tenantField: c.tenantField === undefined ? 'tenant' : c.tenantField,
    homeSlugs: c.homeSlugs ?? DEFAULT_HOME_SLUGS,
    resaveChildren: c.resaveChildren ?? true,
    owns,
    locales,
    enableLogging,
  }
}

export const localizedSlugsPlugin = (options: LocalizedSlugsPluginOptions): Plugin => {
  return (config: Config): Config => {
    const { enabled = true, collections, enableLogging = false } = options
    if (!enabled) return config

    const locales = options.locales?.length ? options.locales : localesFromConfig(config)
    if (!locales.length) {
      throw new Error(getTranslations('en').errors.noLocalesProvided)
    }

    const resolved: Record<string, ResolvedCollectionOptions> = {}

    const enhancedCollections = (config.collections ?? []).map((collection) => {
      const entry = collections.find(
        (c) => (typeof c === 'string' ? c : c.collection) === collection.slug,
      )
      if (!entry) return collection

      const o = resolveCollection(entry, collection, locales, enableLogging)
      resolved[collection.slug] = o

      const slugFieldOptions = {
        slugField: o.slugField,
        fullPathField: o.fullPathField,
        titleField: o.titleField,
        generateFromTitle: o.generateFromTitle,
        parentField: o.parentField,
        unique: o.unique,
        tenantField: o.tenantField,
        homeSlugs: o.homeSlugs,
      }
      const own = createSlugFields(slugFieldOptions)
      const added: Field[] = []
      if (o.owns.slug) added.push(own.slug, own.fromTitle)
      if (o.owns.fullPath) added.push(own.fullPath)

      const afterChange = [
        ...(collection.hooks?.afterChange ?? []),
        createPopulateLocalizedSlugsHook({
          locales,
          slugField: o.slugField,
          fullPathField: o.fullPathField,
          homeSlugs: o.homeSlugs,
          enableLogging,
        }),
      ]
      if (o.owns.fullPath && o.resaveChildren && o.parentField) {
        afterChange.push(createResaveChildrenHook(slugFieldOptions))
      }

      if (enableLogging) {
        // eslint-disable-next-line no-console
        console.log(`[localized-slugs] ${collection.slug}:`, { locales, owns: o.owns })
      }

      return {
        ...collection,
        fields: [...(collection.fields ?? []), ...added, createLocalizedSlugField(locales)],
        hooks: { ...collection.hooks, afterChange },
      }
    })

    return {
      ...config,
      collections: enhancedCollections,
      custom: { ...(config.custom ?? {}), [CONFIG_CUSTOM_KEY]: { locales, collections: resolved } },
    }
  }
}

export default localizedSlugsPlugin

export * from './utils/index.js'
export { createLocalizedSlugField } from './fields/localizedSlugField.js'
export {
  createSlugFields,
  createSlugBeforeValidate,
  createFullPathBeforeChange,
  createResaveChildrenHook,
} from './fields/slugFields.js'
export type { SlugFieldsOptions } from './fields/slugFields.js'
export { createPopulateLocalizedSlugsHook } from './hooks/populateLocalizedSlugs.js'
export { computeLocalizedSlugs, writeLocalizedSlugs } from './core/sync.js'
export type { StoredLocalizedSlugs, StoredEntry } from './core/sync.js'
export { getTranslations, registerTranslations, availableLanguages } from './translations.js'
export { SKIP_CONTEXT_KEY } from './types.js'
// Client components are exported from the `./client` and `./client/react`
// subpaths only, so the server entry never bundles them.
