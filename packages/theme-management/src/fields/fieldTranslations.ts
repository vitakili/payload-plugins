import type { Field } from 'payload'

/** Texts of one field (or tab / section) in one language. */
export interface ThemeFieldText {
  label?: string
  description?: string
  /** Select options by stored value, e.g. `{ filled: 'Gefüllt' }`. */
  options?: Record<string, string>
}

/**
 * Field texts by language, then by key. Keys are field paths inside
 * `themeConfiguration` (`'componentStyles.buttonVariant'`, `'lightMode.primary'`),
 * `'#tab:<name>'` for the sub-tabs and `'#section:<name>'` for collapsible
 * sections, where `<name>` is the English label in kebab case.
 * `getThemeFieldTranslationTemplate()` lists every key with its English text.
 *
 * @example
 * i18n: {
 *   fields: {
 *     de: {
 *       '#tab:colours': { label: 'Farben' },
 *       'componentStyles.buttonVariant': {
 *         label: 'Stil der Hauptschaltfläche',
 *         options: { filled: 'Gefüllt', outlined: 'Umrandet' },
 *       },
 *     },
 *   },
 * }
 */
export type ThemeFieldTranslations = Record<string, Record<string, ThemeFieldText>>

const ROOT_GROUP = 'themeConfiguration'

type Localized = string | Record<string, string> | false | undefined | ((...args: never[]) => unknown)

const kebab = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const englishOf = (value: Localized): string | undefined => {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object') return value.en ?? Object.values(value)[0]
  return undefined
}

/** A static label in more languages. Functions and `false` stay as they are. */
const withLanguages = (value: Localized, additions: Record<string, string | undefined>): Localized => {
  const entries = Object.entries(additions).filter(([, text]) => typeof text === 'string')
  if (entries.length === 0 || value === false || typeof value === 'function') return value
  const base: Record<string, string> =
    typeof value === 'string' ? { en: value } : { ...(value ?? {}) }
  for (const [lang, text] of entries) base[lang] = text as string
  return base
}

interface Visit {
  key: string
  node: Record<string, any>
  /** Where the label lives: the node itself (fields, tabs) or nowhere (rows). */
  hasLabel: boolean
  descriptionAt: 'admin' | 'self'
}

/** Every translatable node with its key, depth first. */
function visit(fields: Field[], prefix: string, out: Visit[]): Visit[] {
  for (const field of fields as Record<string, any>[]) {
    if (field.type === 'tabs') {
      for (const tab of field.tabs ?? []) {
        const name = englishOf(tab.label)
        const tabPrefix = tab.name ? (prefix ? `${prefix}.${tab.name}` : tab.name) : prefix
        if (name) out.push({ key: `#tab:${kebab(name)}`, node: tab, hasLabel: true, descriptionAt: 'self' })
        visit(tab.fields ?? [], tabPrefix, out)
      }
      continue
    }
    if (field.type === 'row') {
      visit(field.fields ?? [], prefix, out)
      continue
    }
    if (field.type === 'collapsible') {
      const name = englishOf(field.label)
      if (name) out.push({ key: `#section:${kebab(name)}`, node: field, hasLabel: true, descriptionAt: 'admin' })
      visit(field.fields ?? [], prefix, out)
      continue
    }
    // The plugin's root group: keys are relative to it.
    if (field.name === ROOT_GROUP && !prefix) {
      visit(field.fields ?? [], '', out)
      continue
    }
    if (typeof field.name === 'string') {
      const key = prefix ? `${prefix}.${field.name}` : field.name
      out.push({ key, node: field, hasLabel: true, descriptionAt: 'admin' })
      if (Array.isArray(field.fields)) visit(field.fields, key, out)
    }
  }
  return out
}

/** Copies plain objects and arrays; functions (conditions, validators) are shared. */
const cloneConfig = <T,>(value: T): T => {
  if (Array.isArray(value)) return value.map(cloneConfig) as T
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, cloneConfig(v)]),
    ) as T
  }
  return value
}

/**
 * Adds the consumer's languages to the plugin's field labels, descriptions and
 * select options. Returns a copy: some field definitions are module-level
 * constants shared by every plugin instance. The labels stay static
 * `{ en, cs, de, … }` objects, which Payload picks from by admin language, so
 * nothing changes in stored data or in the client config's shape.
 */
export function applyThemeFieldTranslations(
  source: Field[],
  translations: ThemeFieldTranslations | undefined,
): Field[] {
  if (!translations || Object.keys(translations).length === 0) return source
  const fields = cloneConfig(source)
  for (const { key, node, descriptionAt } of visit(fields, '', [])) {
    const texts = Object.fromEntries(
      Object.entries(translations).map(([lang, byKey]) => [lang, byKey?.[key]]),
    ) as Record<string, ThemeFieldText | undefined>
    if (!Object.values(texts).some(Boolean)) continue

    const pick = (select: (text: ThemeFieldText) => string | undefined) =>
      Object.fromEntries(Object.entries(texts).map(([lang, text]) => [lang, text && select(text)]))

    node.label = withLanguages(node.label, pick((text) => text.label))
    if (descriptionAt === 'self') {
      node.description = withLanguages(node.description, pick((text) => text.description))
    } else if (node.admin || Object.values(texts).some((text) => text?.description)) {
      node.admin = { ...(node.admin ?? {}) }
      node.admin.description = withLanguages(node.admin.description, pick((text) => text.description))
    }
    if (Array.isArray(node.options)) {
      node.options = node.options.map((option: string | { label: Localized; value: string }) => {
        const value = typeof option === 'string' ? option : option.value
        const label = typeof option === 'string' ? option : option.label
        return { label: withLanguages(label, pick((text) => text.options?.[value])), value }
      })
    }
  }
  return fields
}

/**
 * Every translatable key of the theme fields with its English text — the
 * starting point for a translation (`i18n.fields`).
 */
export function collectThemeFieldTexts(fields: Field[]): Record<string, ThemeFieldText> {
  const out: Record<string, ThemeFieldText> = {}
  for (const { key, node, descriptionAt } of visit(fields, '', [])) {
    const label = englishOf(node.label)
    const description = englishOf(descriptionAt === 'self' ? node.description : node.admin?.description)
    const options = Array.isArray(node.options)
      ? Object.fromEntries(
          node.options.map((option: string | { label: Localized; value: string }) =>
            typeof option === 'string'
              ? [option, option]
              : [option.value, englishOf(option.label) ?? option.value],
          ),
        )
      : undefined
    if (!label && !description && !options) continue
    out[key] = {
      ...(label ? { label } : {}),
      ...(description ? { description } : {}),
      ...(options ? { options } : {}),
    }
  }
  return out
}

/** The plugin's tab with the consumer's languages added (see `ThemeFieldTranslations`). */
export function translateThemeTab<T extends { label?: unknown; fields: Field[] }>(
  tab: T,
  translations: ThemeFieldTranslations | undefined,
): T {
  if (!translations || Object.keys(translations).length === 0) return tab
  const [tabs] = applyThemeFieldTranslations([{ type: 'tabs', tabs: [tab] } as unknown as Field], translations)
  return (tabs as unknown as { tabs: T[] }).tabs[0]
}

/** Keys and English texts of a theme tab, for `getThemeFieldTranslationTemplate`. */
export function collectThemeTabTexts(tab: { label?: unknown; fields: Field[] }) {
  return collectThemeFieldTexts([{ type: 'tabs', tabs: [tab] } as unknown as Field])
}
