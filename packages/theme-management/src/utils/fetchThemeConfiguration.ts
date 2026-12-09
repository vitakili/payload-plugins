import type { SiteThemeConfiguration } from '../payload-types.js'
import type { FetchThemeConfigurationOptions } from '../types.js'

/*
 * Browser-side theme lookup through Payload's REST API. Its own module so the
 * admin's client fields can use it without importing the package root (the
 * plugin, every preset and the server endpoints).
 */

type FetchOptionsInput = string | FetchThemeConfigurationOptions

/*
 * A header, a footer and a newsletter form each carry several colour-token
 * fields, and every one of them asked the API for the same theme. Requests for
 * one URL now share a single fetch for a few seconds; each caller's own
 * AbortSignal still cancels only its own wait.
 */
const SHARE_MS = 5_000
const shared = new Map<string, { at: number; promise: Promise<unknown> }>()

const getJson = (url: string, signal?: AbortSignal): Promise<unknown> => {
  const now = Date.now()
  let entry = shared.get(url)
  if (!entry || now - entry.at > SHARE_MS) {
    const promise = fetch(url, { credentials: 'include' }).then(async (response) => {
      if (!response.ok)
        throw new Error(`Failed to fetch theme configuration (status ${response.status})`)
      return response.json() as Promise<unknown>
    })
    // Forget a failure so the next field retries — but only our own entry: a
    // newer request for the same URL may have replaced it in the meantime.
    promise.catch(() => {
      if (shared.get(url)?.promise === promise) shared.delete(url)
    })
    entry = { at: now, promise }
    shared.set(url, entry)
  }
  if (!signal) return entry.promise
  if (signal.aborted) return Promise.reject(signal.reason)
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason)
    signal.addEventListener('abort', onAbort, { once: true })
    entry.promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort))
  })
}

/** Test hook: forget shared requests. */
export const clearFetchThemeConfigurationCache = () => shared.clear()

export const fetchThemeConfiguration = async (
  options?: FetchOptionsInput,
): Promise<SiteThemeConfiguration | null> => {
  const normalizedOptions = typeof options === 'string' ? { tenantSlug: options } : (options ?? {})

  const {
    tenantSlug,
    collectionSlug = 'site-settings', // Can be overridden to 'appearance-settings' if using standalone
    depth,
    locale,
    draft,
    queryParams = {},
    useGlobal = false, // Set to true if using standalone global instead of collection
    signal,
  } = normalizedOptions

  try {
    if (useGlobal) {
      // Fetch from global endpoint
      const params = new URLSearchParams()

      if (typeof depth === 'number') params.set('depth', String(depth))
      // For globals, keep tenant param for backwards compatibility, and also add where[...] filter
      if (tenantSlug) {
        params.set('tenant', tenantSlug)
        params.set('where[tenant][equals]', String(tenantSlug))
      }

      Object.entries(queryParams).forEach(([key, value]) => {
        if (value === undefined) return
        params.set(key, String(value))
      })

      const queryString = params.toString()
      const url = `/api/globals/${collectionSlug}${queryString ? `?${queryString}` : ''}`

      const data = (await getJson(url, signal)) as {
        themeConfiguration?: SiteThemeConfiguration
      }

      return data?.themeConfiguration ?? null
    } else {
      // Fetch from collection endpoint (legacy/default behavior)
      const params = new URLSearchParams({ limit: '1' })

      if (typeof depth === 'number') params.set('depth', String(depth))
      // For collections, use a where[tenant][equals] filter so Payload's find endpoint applies tenant scoping
      if (tenantSlug) params.set('where[tenant][equals]', String(tenantSlug))
      if (locale) params.set('locale', locale)
      if (draft) params.set('draft', 'true')

      Object.entries(queryParams).forEach(([key, value]) => {
        if (value === undefined) return
        params.set(key, String(value))
      })

      const url = `/api/${collectionSlug}?${params.toString()}`

      const data = (await getJson(url, signal)) as {
        docs?: Array<{ themeConfiguration?: SiteThemeConfiguration }>
      }

      const doc = data.docs?.[0]

      return doc?.themeConfiguration ?? null
    }
  } catch (error) {
    // A field that unmounted (or re-ran with new inputs) aborted its wait: not a failure.
    if ((error as { name?: string } | null)?.name !== 'AbortError') {
      console.warn('Failed to fetch theme configuration:', error)
    }
    return null
  }
}

/** Path (under Payload's API route) of the plugin's palette endpoint. */
export const THEME_PALETTE_PATH = '/theme-management/palette'

export interface ThemePalette {
  theme?: string
  lightMode?: Record<string, string | null | undefined>
  darkMode?: Record<string, string | null | undefined>
}

/**
 * The resolved palette of the site (or tenant) being edited, from the plugin's
 * own endpoint. The plugin knows where the theme lives — the target collection
 * or the standalone global — so colour-token fields need no configuration.
 * `null` when the endpoint is unavailable or returns nothing.
 */
export const fetchThemePalette = async (options: {
  apiRoute?: string
  tenant?: string
  signal?: AbortSignal
}): Promise<ThemePalette | null> => {
  const params = new URLSearchParams()
  if (options.tenant) params.set('tenant', options.tenant)
  const query = params.toString()
  const url = `${options.apiRoute ?? '/api'}${THEME_PALETTE_PATH}${query ? `?${query}` : ''}`
  try {
    const data = (await getJson(url, options.signal)) as ThemePalette | null
    return data && (data.lightMode || data.darkMode) ? data : null
  } catch (error) {
    if ((error as { name?: string } | null)?.name !== 'AbortError') {
      console.warn('Failed to fetch theme palette:', error)
    }
    return null
  }
}
