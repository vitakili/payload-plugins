import type { Endpoint, PayloadRequest, Where } from 'payload'
import { THEME_PALETTE_PATH } from '../utils/fetchThemeConfiguration.js'
import { resolveThemeConfiguration } from '../utils/resolveThemeConfiguration.js'

type PaletteSource =
  | { kind: 'global'; slug: string }
  | { kind: 'collection'; slug: string; tenantField: string }

const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    // Per user and tenant, and it changes as the editor saves.
    headers: { 'Cache-Control': 'private, no-store' },
  })

const queryValue = (req: PayloadRequest, key: string): string | undefined => {
  const fromSearchParams = req.searchParams?.get?.(key)
  if (fromSearchParams) return fromSearchParams
  const fromQuery = (req.query as Record<string, unknown> | undefined)?.[key]
  return typeof fromQuery === 'string' && fromQuery ? fromQuery : undefined
}

/**
 * `GET {api}/theme-management/palette?tenant=<id>` — the resolved light and dark
 * palette of the theme being edited, for colour-token fields in *other*
 * documents (a header, a footer, a newsletter).
 *
 * The plugin knows where the theme lives, so those fields no longer have to be
 * pointed at the right collection by hand. Only for signed-in users, read with
 * their own access (`overrideAccess: false`), so a tenant sees only its theme.
 */
export const createThemePaletteEndpoint = (source: PaletteSource): Endpoint => ({
  path: THEME_PALETTE_PATH,
  method: 'get',
  handler: async (req) => {
    if (!req.user) return json({ error: 'Unauthorized' }, 401)

    try {
      let doc: { themeConfiguration?: unknown } | null | undefined
      if (source.kind === 'global') {
        doc = (await req.payload.findGlobal({
          slug: source.slug as never,
          depth: 0,
          draft: true,
          overrideAccess: false,
          req,
        })) as { themeConfiguration?: unknown }
      } else {
        const tenant = queryValue(req, 'tenant')
        const where: Where | undefined = tenant
          ? { [source.tenantField]: { equals: tenant } }
          : undefined
        const result = await req.payload.find({
          collection: source.slug as never,
          where,
          depth: 0,
          draft: true,
          limit: 1,
          pagination: false,
          overrideAccess: false,
          req,
        })
        doc = result.docs[0] as { themeConfiguration?: unknown } | undefined
      }

      if (!doc) return json({ error: 'Not found' }, 404)
      const { theme, lightMode, darkMode } = resolveThemeConfiguration(doc.themeConfiguration)
      return json({ theme, lightMode, darkMode })
    } catch (error) {
      req.payload.logger?.warn?.({ err: error, msg: 'Theme Management Plugin: palette lookup failed' })
      return json({ error: 'Palette unavailable' }, 500)
    }
  },
})
