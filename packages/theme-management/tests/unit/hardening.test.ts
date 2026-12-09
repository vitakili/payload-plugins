import type { CollectionConfig, Config, Endpoint, Field } from 'payload'
import { themeManagementPlugin } from '../../src/index.js'
import { allThemePresets } from '../../src/presets.js'
import {
  cssStringContent,
  escapeStyleText,
  isSafeCssValue,
  secretsMatch,
  validateCssValue,
} from '../../src/utils/cssSafety.js'
import { generateThemeColorsCss } from '../../src/utils/themeColors.js'

const run = (options: Parameters<typeof themeManagementPlugin>[0], config: Config): Config =>
  themeManagementPlugin(options)(config) as Config

const baseConfig = (collections: CollectionConfig[] = []): Config =>
  ({ collections, secret: 'payload-secret-from-env' }) as unknown as Config

const siteSettings = (tabs: unknown[] = []): CollectionConfig =>
  ({
    slug: 'site-settings',
    fields: [{ type: 'tabs', tabs }],
  }) as unknown as CollectionConfig

const findField = (fields: Field[], name: string): Field | undefined => {
  for (const field of fields) {
    const record = field as { name?: string; fields?: Field[]; tabs?: { fields: Field[] }[] }
    if (record.name === name) return field
    const nested = [
      ...(record.fields ?? []),
      ...(record.tabs ?? []).flatMap((tab) => tab.fields ?? []),
    ]
    const hit = nested.length ? findField(nested, name) : undefined
    if (hit) return hit
  }
  return undefined
}

describe('CSS safety', () => {
  it('stops custom CSS from closing the style element', () => {
    const escaped = escapeStyleText('a{color:red}</style><script>alert(1)</script>')
    expect(escaped).not.toContain('<')
    expect(escaped).toContain('\\3c /style>')
  })

  it('accepts colour and font values, rejects declaration breakouts', () => {
    for (const ok of [
      '#1d4ed8',
      'oklch(0.6 0.2 250)',
      'hsl(220 80% 50% / .5)',
      'var(--brand)',
      '"IBM Plex Sans", sans-serif',
      '',
      null,
      undefined,
    ]) {
      expect(isSafeCssValue(ok)).toBe(true)
    }
    for (const bad of ['red;}body{display:none', 'red</style>', 'red/* x */', 'a\\62 c', '{']) {
      expect(isSafeCssValue(bad)).toBe(false)
    }
    expect(validateCssValue('red;', { req: { i18n: { language: 'cs' } } })).toMatch(/Zadejte/)
    expect(validateCssValue('#fff')).toBe(true)
  })

  it('drops unsafe stored colours and quotes theme names', () => {
    const css = generateThemeColorsCss({
      themeName: "x'] , body { display: none } [a='",
      lightMode: { background: '#ffffff', primary: 'red;}body{display:none' },
    })
    expect(css).toContain('--background')
    expect(css).not.toContain('--primary')
    expect(cssStringContent("a'b\\c")).toBe("a\\'b\\\\c")
  })

  it('compares secrets', () => {
    expect(secretsMatch('abc', 'abc')).toBe(true)
    expect(secretsMatch('abd', 'abc')).toBe(false)
    expect(secretsMatch('ab', 'abc')).toBe(false)
    expect(secretsMatch(undefined, 'abc')).toBe(false)
    expect(secretsMatch('abc', undefined)).toBe(false)
  })
})

describe('plugin config', () => {
  it('replaces only its own tab, not an app tab named like it', () => {
    const appTab = {
      label: { cs: 'Vzhled', en: 'Appearance Settings' },
      fields: [{ name: 'logo', type: 'text' }],
    }
    const oldPluginTab = {
      label: 'Whatever',
      fields: [{ name: 'themeConfiguration', type: 'group', fields: [] }],
    }
    const config = run(undefined, baseConfig([siteSettings([appTab, oldPluginTab])]))
    const tabs = (config.collections?.[0].fields[0] as { tabs: { fields: Field[] }[] }).tabs
    expect(tabs).toHaveLength(2)
    expect(tabs[0]).toBe(appTab)
    expect(findField(tabs[1].fields, 'themeConfiguration')).toBeDefined()
  })

  it('keeps the built-in presets out of the admin client config', () => {
    const config = run(undefined, baseConfig([siteSettings()]))
    const theme = findField(config.collections![0].fields, 'theme') as {
      admin: { custom: Record<string, unknown> }
    }
    expect(theme.admin.custom.themePresets).toBeUndefined()

    const own = [allThemePresets[0]]
    const custom = run({ themePresets: own }, baseConfig([siteSettings()]))
    const ownTheme = findField(custom.collections![0].fields, 'theme') as {
      admin: { custom: Record<string, unknown> }
    }
    expect(ownTheme.admin.custom.themePresets).toBe(own)
  })

  it('validates colour and custom font fields', () => {
    const config = run(undefined, baseConfig([siteSettings()]))
    const fields = config.collections![0].fields
    for (const name of ['primary', 'bodyFontCustom', 'headingFontCustom']) {
      const field = findField(fields, name) as { validate?: (v: unknown) => unknown }
      expect(field.validate?.('red;}')).not.toBe(true)
    }
  })

  it('shows the animation level and palettes regardless of developer switches', () => {
    const config = run(
      { enableAdvancedFeatures: false, includeColorModeToggle: false },
      baseConfig([siteSettings()]),
    )
    const fields = config.collections![0].fields
    expect(findField(fields, 'animationLevel')).toBeDefined()
    expect(findField(fields, 'lightMode')).toBeDefined()
    expect(findField(fields, 'accessibilityAudit')).toBeDefined()
    expect(findField(fields, 'colorMode')).toBeUndefined()
    expect(findField(fields, 'customCSS')).toBeUndefined()
  })
})

describe('endpoints', () => {
  const endpointsOf = (options: Parameters<typeof themeManagementPlugin>[0]) =>
    (run(options, baseConfig([siteSettings()])).endpoints ?? []) as Endpoint[]

  const call = async (endpoint: Endpoint, req: Record<string, unknown>) =>
    (await endpoint.handler(req as never)) as
      | Response
      | { status: number; headers: Record<string, string> }

  const revalidateReq = (extra: Record<string, unknown> = {}) => ({
    payload: { config: { secret: 'payload-secret-from-env' }, logger: {} },
    headers: new Headers(),
    ...extra,
  })

  it('refuses an anonymous revalidation when no secret is configured', async () => {
    const [endpoint] = endpointsOf({ cacheRevalidation: { enabled: true } }).filter(
      (e) => e.path === '/theme/revalidate',
    )
    const response = (await call(endpoint, revalidateReq())) as Response
    expect(response.status).toBe(401)
  })

  it('accepts the app PAYLOAD_SECRET, or a signed-in user', async () => {
    jest.doMock('next/cache', () => ({ revalidateTag: jest.fn(), revalidatePath: jest.fn() }), {
      virtual: true,
    })
    const [endpoint] = endpointsOf({ cacheRevalidation: { enabled: true } }).filter(
      (e) => e.path === '/theme/revalidate',
    )
    const bySecret = (await call(
      endpoint,
      revalidateReq({
        headers: new Headers({ 'x-theme-revalidate-secret': 'payload-secret-from-env' }),
      }),
    )) as Response
    expect(bySecret.status).not.toBe(401)

    const byUser = (await call(endpoint, revalidateReq({ user: { id: 'u1' } }))) as Response
    expect(byUser.status).not.toBe(401)
  })

  it('answers 401, not 500, to an anonymous call without a JSON body', async () => {
    const [endpoint] = endpointsOf({ cacheRevalidation: { enabled: true } }).filter(
      (e) => e.path === '/theme/revalidate',
    )
    const req = revalidateReq({
      json: async () => {
        throw new SyntaxError('Unexpected end of JSON input')
      },
    })
    expect(((await call(endpoint, req)) as Response).status).toBe(401)
  })

  it('never takes PAYLOAD_SECRET from the query string, but reads it from the body', async () => {
    jest.doMock('next/cache', () => ({ revalidateTag: jest.fn(), revalidatePath: jest.fn() }), {
      virtual: true,
    })
    const [endpoint] = endpointsOf({ cacheRevalidation: { enabled: true } }).filter(
      (e) => e.path === '/theme/revalidate',
    )
    const inQuery = (await call(
      endpoint,
      revalidateReq({ query: { secret: 'payload-secret-from-env' } }),
    )) as Response
    expect(inQuery.status).toBe(401)

    const inBody = (await call(
      endpoint,
      revalidateReq({ json: async () => ({ secret: 'payload-secret-from-env' }) }),
    )) as Response
    expect(inBody.status).not.toBe(401)

    const [explicit] = endpointsOf({
      cacheRevalidation: { enabled: true, secret: 'own-secret' },
    }).filter((e) => e.path === '/theme/revalidate')
    const explicitInQuery = (await call(
      explicit,
      revalidateReq({ query: { secret: 'own-secret' } }),
    )) as Response
    expect(explicitInQuery.status).not.toBe(401)
  })

  it('never redirects the preview off-site', async () => {
    const [endpoint] = endpointsOf({ livePreview: { injectRoute: true } }).filter(
      (e) => e.path === '/theme/preview',
    )
    for (const pageSlug of [
      '/evil.example',
      '//evil.example',
      '\\\\evil.example',
      'https://evil.example',
    ]) {
      const result = (await call(endpoint, { query: { pageSlug } })) as {
        headers: Record<string, string>
      }
      const location = result.headers.Location
      expect(location.startsWith('/')).toBe(true)
      expect(location.startsWith('//')).toBe(false)
      expect(location.startsWith('/\\')).toBe(false)
    }
  })
})
