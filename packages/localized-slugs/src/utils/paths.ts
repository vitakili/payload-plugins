/**
 * Path helpers shared by the server hooks, the server helpers and the client.
 * Pure and import-free, so they are safe in a client component.
 *
 * Conventions: a path always starts with `/`, never ends with one, and the
 * home page is `/`. Every helper accepts the shapes applications actually
 * store — `o-nas`, `/o-nas`, `/o-nas/`, `''` for the home page — and returns
 * the normalised form.
 */

export type LocalizedSlugEntry = {
  slug?: string | null
  fullPath?: string | null
}

export type LocalizedSlugsMap = Record<string, LocalizedSlugEntry | string | null | undefined>

export const DEFAULT_HOME_SLUGS = ['home']

/** Read a value that may be a plain string or a `{ [locale]: string }` object. */
export function pickLocalized(value: unknown, locale: string): string | undefined {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const v = (value as Record<string, unknown>)[locale]
    if (typeof v === 'string') return v
  }
  return undefined
}

/** `o-nas/` → `/o-nas`, `''` / `/` → `/`, `undefined` → `undefined`. */
export function normalizePath(path: string | null | undefined): string | undefined {
  if (typeof path !== 'string') return undefined
  const trimmed = path.trim()
  const segments = trimmed.split('/').filter(Boolean)
  return segments.length ? `/${segments.join('/')}` : '/'
}

/** Join a parent path and a slug: (`/pokoje`, `double`) → `/pokoje/double`. */
export function joinPath(parentPath: string | null | undefined, slug: string): string {
  const parent = normalizePath(parentPath)
  const own = normalizePath(slug) ?? '/'
  if (!parent || parent === '/') return own
  if (own === '/') return parent
  return `${parent}${own}`
}

export function isHomeSlug(slug: string | null | undefined, homeSlugs = DEFAULT_HOME_SLUGS): boolean {
  return typeof slug === 'string' && homeSlugs.includes(slug.trim().replace(/^\/+|\/+$/g, ''))
}

/**
 * The path one `localizedSlugs` entry stands for. Prefers `fullPath`, falls
 * back to the slug, and maps a home slug to `/`.
 */
export function entryPath(
  entry: LocalizedSlugEntry | string | null | undefined,
  homeSlugs = DEFAULT_HOME_SLUGS,
): string | undefined {
  if (!entry) return undefined
  if (typeof entry === 'string') {
    return isHomeSlug(entry, homeSlugs) ? '/' : normalizePath(entry)
  }
  const fullPath = typeof entry.fullPath === 'string' && entry.fullPath.trim() ? entry.fullPath : undefined
  if (fullPath) return isHomeSlug(fullPath, homeSlugs) ? '/' : normalizePath(fullPath)
  const slug = typeof entry.slug === 'string' && entry.slug.trim() ? entry.slug : undefined
  if (slug) return isHomeSlug(slug, homeSlugs) ? '/' : normalizePath(slug)
  return undefined
}

export interface LocalePrefixOptions {
  /** The locale served without a prefix when `prefixDefaultLocale` is false. */
  defaultLocale?: string
  /** `true` (default): every locale is prefixed, `/cs/o-nas`. `false`: the default locale is not, `/o-nas`. */
  prefixDefaultLocale?: boolean
}

/** A path as a link in one locale: (`en`, `/rooms`) → `/en/rooms`, (`en`, `/`) → `/en`. */
export function buildLocalizedHref(
  locale: string,
  path: string | null | undefined,
  options: LocalePrefixOptions = {},
): string {
  const { defaultLocale, prefixDefaultLocale = true } = options
  const normalized = normalizePath(path) ?? '/'
  const prefixed = prefixDefaultLocale || !defaultLocale || locale !== defaultLocale
  if (!prefixed) return normalized
  return normalized === '/' ? `/${locale}` : `/${locale}${normalized}`
}

export interface LocalizedPathsSource {
  localizedSlugs?: LocalizedSlugsMap | null
  slug?: unknown
  fullPath?: unknown
}

/**
 * Every locale's path for one document, read from `localizedSlugs` and, where
 * an entry is missing, from the document's own `fullPath` / `slug` when they
 * were read with `locale: 'all'`. Locales with no path at all are left out.
 */
export function getLocalizedPaths(
  doc: LocalizedPathsSource | null | undefined,
  locales: readonly string[],
  homeSlugs = DEFAULT_HOME_SLUGS,
): Record<string, string> {
  const out: Record<string, string> = {}
  if (!doc) return out
  // A plain-string `slug` / `fullPath` is the value of whichever locale the
  // document was read in, so it says nothing about the other locales. Only an
  // all-locales object (`{ cs, en }`) is a fallback.
  const perLocale = (value: unknown, locale: string): string | undefined =>
    value && typeof value === 'object' ? pickLocalized(value, locale) : undefined

  for (const locale of locales) {
    const fromMap = entryPath(doc.localizedSlugs?.[locale], homeSlugs)
    const path =
      fromMap ??
      entryPath(
        { fullPath: perLocale(doc.fullPath, locale), slug: perLocale(doc.slug, locale) },
        homeSlugs,
      )
    if (path) out[locale] = path
  }
  return out
}

export interface AlternateLanguagesOptions extends LocalePrefixOptions {
  locales: readonly string[]
  /** Absolute origin, e.g. `https://example.com`. Omit for relative URLs. */
  baseUrl?: string
  /** Add `x-default`, pointing at `defaultLocale` (default: true when `defaultLocale` is set). */
  xDefault?: boolean
  homeSlugs?: string[]
}

/**
 * `hreflang` alternates for one document, shaped for Next.js
 * `metadata.alternates.languages`: `{ cs: 'https://…/cs/pokoje/x', en: …, 'x-default': … }`.
 * A locale whose path is unknown is left out rather than guessed.
 */
export function getAlternateLanguages(
  doc: LocalizedPathsSource | null | undefined,
  options: AlternateLanguagesOptions,
): Record<string, string> {
  const { locales, baseUrl = '', defaultLocale, xDefault = Boolean(defaultLocale), homeSlugs } = options
  const base = baseUrl.replace(/\/+$/, '')
  const paths = getLocalizedPaths(doc, locales, homeSlugs)
  const out: Record<string, string> = {}
  for (const locale of locales) {
    if (paths[locale]) out[locale] = `${base}${buildLocalizedHref(locale, paths[locale], options)}`
  }
  if (xDefault && defaultLocale && out[defaultLocale]) out['x-default'] = out[defaultLocale]
  return out
}

export interface LocaleSwitchOptions extends LocalePrefixOptions {
  /** What the slug provider holds, or a document's `localizedSlugs`. */
  localizedSlugs?: LocalizedSlugsMap | Record<string, string> | null
  targetLocale: string
  /** The current URL path, e.g. from `usePathname()`. */
  pathname: string
  locales: readonly string[]
  homeSlugs?: string[]
}

/**
 * The link a language switcher should follow. Uses the target locale's own
 * path when the page provided one; otherwise keeps the current path and swaps
 * the locale prefix (right for routes that are not CMS documents).
 */
export function localeSwitchHref(options: LocaleSwitchOptions): string {
  const { localizedSlugs, targetLocale, pathname, locales, homeSlugs } = options
  const known = entryPath(
    (localizedSlugs as LocalizedSlugsMap | null | undefined)?.[targetLocale],
    homeSlugs,
  )
  if (known) return buildLocalizedHref(targetLocale, known, options)

  const segments = (pathname || '/').split('/').filter(Boolean)
  if (segments[0] && locales.includes(segments[0])) segments.shift()
  return buildLocalizedHref(targetLocale, `/${segments.join('/')}`, options)
}
