export interface LocalizedSlugsCollectionConfig {
  /** Collection slug */
  collection: string
  /** Name of the slug field (default `slug`). */
  slugField?: string
  /** Name of the full-path field (default `fullPath`). */
  fullPathField?: string
  /** Field the slug is generated from (default `title`). */
  titleField?: string
  /**
   * Whether the plugin's own slug field follows the title by default
   * (default `true`). The editor can switch it off per document and locale.
   * Has no effect on a slug field the collection defines itself — that field's
   * own hooks decide.
   */
  generateFromTitle?: boolean
  /**
   * Add the `slug`, `slugFromTitle` and `fullPath` fields.
   * `'auto'` (default): add each one only when the collection has no field of that name.
   */
  addFields?: boolean | 'auto'
  /**
   * Relationship to the parent document, for nested paths (`/rooms/double`).
   * Default `'parent'`, used only when the collection really has that field at
   * runtime (nested-docs adds it). `false` disables nesting.
   */
  parentField?: string | false
  /**
   * Keep the plugin's slug unique among siblings (same parent, same tenant,
   * same locale) by appending `-2`, `-3`… Default `true`.
   */
  unique?: boolean
  /** Tenant field to scope uniqueness by, used only if the collection has it (default `tenant`). */
  tenantField?: string | false
  /** Slugs that mean "the home page" and get the path `/` (default `['home']`). */
  homeSlugs?: string[]
  /**
   * When a document's path changes, re-save its children so their `fullPath`
   * follows. Only for a `fullPath` field the plugin added (default `true`).
   * Turn it off if another plugin already re-saves children on every change.
   */
  resaveChildren?: boolean
}

export interface ResolvedCollectionOptions {
  collection: string
  slugField: string
  fullPathField: string
  titleField: string
  generateFromTitle: boolean
  parentField: string | false
  unique: boolean
  tenantField: string | false
  homeSlugs: string[]
  resaveChildren: boolean
  /** Which fields the plugin added to this collection. */
  owns: { slug: boolean; fullPath: boolean }
  locales: string[]
  enableLogging: boolean
}

export interface LocalizedSlugsPluginOptions {
  /** Whether the plugin is enabled (default: true) */
  enabled?: boolean
  /** Supported locales. Defaults to the config's localization locales. */
  locales?: string[]
  /** Default locale (kept for config consistency). */
  defaultLocale?: string
  /** Collections to apply localized slugs to */
  collections: (string | LocalizedSlugsCollectionConfig)[]
  /** Log what the hooks do (default: false) */
  enableLogging?: boolean
}

/** Context flag: the hook skips a write that carries it. */
export const SKIP_CONTEXT_KEY = 'skipLocalizedSlugHook'

/** Where the plugin keeps its resolved options, for the server helpers. */
export const CONFIG_CUSTOM_KEY = 'localizedSlugs'
