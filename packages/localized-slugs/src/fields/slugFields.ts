import type {
  CheckboxField,
  CollectionAfterChangeHook,
  FieldHook,
  PayloadRequest,
  TextField,
  Where,
} from 'payload'
import { ValidationError } from 'payload'
import { localizedLabel, getTranslations } from '../translations.js'
import { SKIP_CONTEXT_KEY } from '../types.js'
import {
  DEFAULT_HOME_SLUGS,
  isHomeSlug,
  joinPath,
  normalizePath,
  pickLocalized,
} from '../utils/paths.js'
import { slugify } from '../utils/slugify.js'

export interface SlugFieldsOptions {
  slugField?: string
  fullPathField?: string
  titleField?: string
  /** Name of the "generate from title" checkbox (default `slugFromTitle`). */
  fromTitleField?: string
  generateFromTitle?: boolean
  parentField?: string | false
  unique?: boolean
  tenantField?: string | false
  homeSlugs?: string[]
}

type Resolved = Required<Omit<SlugFieldsOptions, 'parentField' | 'tenantField'>> & {
  parentField: string | false
  tenantField: string | false
}

const resolve = (o: SlugFieldsOptions = {}): Resolved => ({
  slugField: o.slugField ?? 'slug',
  fullPathField: o.fullPathField ?? 'fullPath',
  titleField: o.titleField ?? 'title',
  fromTitleField: o.fromTitleField ?? 'slugFromTitle',
  generateFromTitle: o.generateFromTitle ?? true,
  parentField: o.parentField === undefined ? 'parent' : o.parentField,
  unique: o.unique ?? true,
  tenantField: o.tenantField === undefined ? 'tenant' : o.tenantField,
  homeSlugs: o.homeSlugs ?? DEFAULT_HOME_SLUGS,
})

/** The locale of this write, or undefined for a `locale: 'all'` write. */
export const writeLocale = (req: PayloadRequest | undefined): string | undefined =>
  typeof req?.locale === 'string' && req.locale !== 'all' ? req.locale : undefined

const idOf = (value: unknown): number | string | undefined => {
  if (value && typeof value === 'object' && 'id' in value) {
    const id = (value as { id: unknown }).id
    return typeof id === 'string' || typeof id === 'number' ? id : undefined
  }
  if (value && typeof value === 'object' && 'value' in value) return idOf((value as { value: unknown }).value)
  return typeof value === 'string' || typeof value === 'number' ? value : undefined
}

/**
 * Whether the collection has this top-level field in its final config. Parent
 * and tenant fields are usually added by plugins that run after this one
 * (nested-docs, multi-tenant), so this is asked at runtime, not at config time.
 */
export const collectionHasField = (
  req: PayloadRequest,
  collection: string,
  name: string | false,
): name is string => {
  if (!name) return false
  const fields = req.payload?.collections?.[collection]?.config?.flattenedFields
  return Array.isArray(fields) && fields.some((f) => 'name' in f && f.name === name)
}

/** Read a field from the incoming data, falling back to the saved document. */
const incoming = (
  siblingData: Record<string, unknown> | undefined,
  originalDoc: Record<string, unknown> | undefined,
  name: string,
): unknown => (siblingData && name in siblingData ? siblingData[name] : originalDoc?.[name])

const readBool = (value: unknown, locale: string, fallback: boolean): boolean => {
  if (typeof value === 'boolean') return value
  if (value && typeof value === 'object') {
    const v = (value as Record<string, unknown>)[locale]
    if (typeof v === 'boolean') return v
  }
  return fallback
}

const MAX_SUFFIX = 50

async function makeUnique(args: {
  req: PayloadRequest
  collection: string
  candidate: string
  locale: string
  docId?: number | string
  parentId?: number | string | null
  tenantId?: number | string | null
  o: Resolved
}): Promise<string> {
  const { req, collection, candidate, locale, docId, parentId, tenantId, o } = args
  const candidates = [candidate, ...Array.from({ length: MAX_SUFFIX - 1 }, (_, i) => `${candidate}-${i + 2}`)]

  const and: Where[] = [{ [o.slugField]: { in: candidates } }]
  if (docId !== undefined) and.push({ id: { not_equals: docId } })
  if (collectionHasField(req, collection, o.parentField)) {
    and.push(
      parentId !== undefined && parentId !== null
        ? { [o.parentField]: { equals: parentId } }
        : { [o.parentField]: { exists: false } },
    )
  }
  if (collectionHasField(req, collection, o.tenantField) && tenantId !== undefined && tenantId !== null) {
    and.push({ [o.tenantField]: { equals: tenantId } })
  }

  const { docs } = await req.payload.find({
    collection,
    where: { and },
    locale,
    depth: 0,
    limit: MAX_SUFFIX,
    pagination: false,
    overrideAccess: true,
    req,
  })

  const taken = new Set(docs.map((d) => pickLocalized((d as Record<string, unknown>)[o.slugField], locale)))
  const free = candidates.find((c) => !taken.has(c))
  if (free) return free

  const t = getTranslations(req.i18n?.language)
  throw new ValidationError({
    collection,
    errors: [
      {
        message: (t.errors.slugTaken ?? 'Slug "{value}" is taken').replace('{value}', candidate),
        path: o.slugField,
      },
    ],
  })
}

/**
 * Generates the slug of the locale being saved. With "generate from title" on,
 * it follows the title; an editor who types a different slug switches that off
 * for this locale. A typed slug is cleaned with the same `slugify`.
 */
export const createSlugBeforeValidate = (options: SlugFieldsOptions = {}): FieldHook => {
  const o = resolve(options)
  return async ({ value, siblingData, originalDoc, req, collection }) => {
    const locale = writeLocale(req)
    if (!locale || !collection) return value

    const sibling = siblingData as Record<string, unknown> | undefined
    const original = originalDoc as Record<string, unknown> | undefined
    const savedSlug = pickLocalized(original?.[o.slugField], locale)
    const title = pickLocalized(incoming(sibling, original, o.titleField), locale)?.trim()
    const typed = typeof value === 'string' ? value.trim() : ''
    let fromTitle = readBool(incoming(sibling, original, o.fromTitleField), locale, o.generateFromTitle)

    // The editor typed a slug of their own: stop overwriting it with the title.
    if (fromTitle && typed && typed !== savedSlug && title && slugify(typed) !== slugify(title)) {
      fromTitle = false
      if (sibling) sibling[o.fromTitleField] = false
    }

    let candidate: string | undefined
    if (fromTitle && title) candidate = slugify(title)
    else if (typed) candidate = isHomeSlug(typed, o.homeSlugs) ? typed : slugify(typed)
    else if (title) candidate = slugify(title)

    if (!candidate) return value
    if (!o.unique || isHomeSlug(candidate, o.homeSlugs)) return candidate

    const parentId = o.parentField ? (idOf(incoming(sibling, original, o.parentField)) ?? null) : null
    const tenantId = o.tenantField ? (idOf(incoming(sibling, original, o.tenantField)) ?? null) : null
    const savedParentId = o.parentField ? (idOf(original?.[o.parentField]) ?? null) : null
    // Unchanged slug under the same parent: it was unique when it was saved.
    if (candidate === savedSlug && parentId === savedParentId) return candidate

    return makeUnique({
      req,
      collection: collection.slug,
      candidate,
      locale,
      docId: idOf(original?.id),
      parentId,
      tenantId,
      o,
    })
  }
}

/**
 * Computes the full path of the locale being saved: the parent's full path
 * plus this document's slug, `/` for a home slug. Never taken from the form.
 */
export const createFullPathBeforeChange = (options: SlugFieldsOptions = {}): FieldHook => {
  const o = resolve(options)
  return async ({ value, siblingData, originalDoc, req, collection }) => {
    const locale = writeLocale(req)
    if (!locale || !collection) return value

    const sibling = siblingData as Record<string, unknown> | undefined
    const original = originalDoc as Record<string, unknown> | undefined
    const slug = pickLocalized(incoming(sibling, original, o.slugField), locale)?.trim()
    if (!slug) return value ?? null
    if (isHomeSlug(slug, o.homeSlugs)) return '/'

    const own = normalizePath(slug) ?? '/'
    if (!collectionHasField(req, collection.slug, o.parentField)) return own

    const parentId = idOf(incoming(sibling, original, o.parentField))
    if (parentId === undefined || parentId === idOf(original?.id)) return own

    try {
      const parent = (await req.payload.findByID({
        collection: collection.slug,
        id: parentId,
        locale,
        depth: 0,
        draft: true,
        overrideAccess: true,
        disableErrors: true,
        req,
      })) as Record<string, unknown> | null
      const parentSlug = pickLocalized(parent?.[o.slugField], locale)
      const parentPath =
        pickLocalized(parent?.[o.fullPathField], locale) ||
        (isHomeSlug(parentSlug, o.homeSlugs) ? '/' : parentSlug)
      return joinPath(parentPath, slug)
    } catch {
      return own
    }
  }
}

const RESAVE_KEY = 'localizedSlugsResaved'

/**
 * When a document's full path changes in a locale, re-save its children in that
 * locale so their own full paths follow (and theirs in turn). A child whose
 * latest version is a draft is re-saved as a draft, so a pending edit is
 * neither published nor lost.
 */
export const createResaveChildrenHook = (options: SlugFieldsOptions = {}): CollectionAfterChangeHook => {
  const o = resolve(options)
  return async ({ doc, previousDoc, operation, req, collection, context }) => {
    if (operation !== 'update' || context?.[SKIP_CONTEXT_KEY]) return doc
    const locale = writeLocale(req)
    if (!locale || !collectionHasField(req, collection.slug, o.parentField)) return doc

    const before = pickLocalized(previousDoc?.[o.fullPathField], locale)
    const after = pickLocalized(doc?.[o.fullPathField], locale)
    if (!after || before === after) return doc

    const visited = new Set<string>((context?.[RESAVE_KEY] as string[] | undefined) ?? [])
    visited.add(String(doc.id))

    const hasDrafts = Boolean(
      collection.versions && typeof collection.versions === 'object' && collection.versions.drafts,
    )

    const { docs: children } = await req.payload.find({
      collection: collection.slug,
      where: { [o.parentField]: { equals: doc.id } },
      locale,
      depth: 0,
      draft: true,
      pagination: false,
      overrideAccess: true,
      req,
    })

    for (const child of children as Record<string, unknown>[]) {
      if (visited.has(String(child.id))) continue
      await req.payload.update({
        collection: collection.slug,
        id: child.id as number | string,
        data: {},
        locale,
        depth: 0,
        draft: hasDrafts && child._status !== 'published',
        overrideAccess: true,
        req,
        context: { [RESAVE_KEY]: [...visited] },
      })
    }

    return doc
  }
}

/**
 * The plugin's `slug`, `slugFromTitle` and `fullPath` fields — localized, in
 * the sidebar — for collections that do not define their own. Also exported so
 * a collection can place them itself.
 */
export function createSlugFields(
  options: SlugFieldsOptions = {},
): { slug: TextField; fromTitle: CheckboxField; fullPath: TextField } {
  const o = resolve(options)

  const slug: TextField = {
    name: o.slugField,
    type: 'text',
    localized: true,
    index: true,
    label: localizedLabel((t) => t.fields?.slugLabel),
    admin: {
      position: 'sidebar',
      description: localizedLabel((t) => t.fields?.slugDescription),
    },
    hooks: { beforeValidate: [createSlugBeforeValidate(o)] },
  }

  const fromTitle: CheckboxField = {
    name: o.fromTitleField,
    type: 'checkbox',
    localized: true,
    defaultValue: o.generateFromTitle,
    label: localizedLabel((t) => t.fields?.slugFromTitleLabel),
    admin: {
      position: 'sidebar',
      description: localizedLabel((t) => t.fields?.slugFromTitleDescription),
    },
  }

  const fullPath: TextField = {
    name: o.fullPathField,
    type: 'text',
    localized: true,
    index: true,
    label: localizedLabel((t) => t.fields?.fullPathLabel),
    admin: {
      position: 'sidebar',
      readOnly: true,
      description: localizedLabel((t) => t.fields?.fullPathDescription),
    },
    hooks: { beforeChange: [createFullPathBeforeChange(o)] },
  }

  return { slug, fromTitle, fullPath }
}
