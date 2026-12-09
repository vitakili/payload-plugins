/**
 * @jest-environment node
 */
import type { CollectionConfig, Config, Endpoint, Field } from 'payload'
import { getThemeFieldTranslationTemplate, themeManagementPlugin } from '../../src/index.js'
import { lightModeField } from '../../src/fields/colorModeFields.js'

const run = (options: Parameters<typeof themeManagementPlugin>[0], config: Config): Config =>
  themeManagementPlugin(options)(config) as Config

const baseConfig = (): Config =>
  ({
    collections: [{ slug: 'site-settings', fields: [{ type: 'tabs', tabs: [] }] } as unknown as CollectionConfig],
    secret: 'payload-secret-from-env',
  }) as unknown as Config

const findField = (fields: Field[], name: string): Record<string, any> | undefined => {
  for (const field of fields as Record<string, any>[]) {
    if (field.name === name) return field
    const nested = [...(field.fields ?? []), ...(field.tabs ?? []).flatMap((t: any) => t.fields ?? [])]
    const hit = nested.length ? findField(nested, name) : undefined
    if (hit) return hit
  }
  return undefined
}

describe('palette endpoint', () => {
  const paletteEndpoint = (options: Parameters<typeof themeManagementPlugin>[0]) =>
    (run(options, baseConfig()).endpoints as Endpoint[]).find((e) => e.path === '/theme-management/palette')!

  it('needs a signed-in user', async () => {
    const response = (await paletteEndpoint({}).handler({ payload: {} } as never)) as Response
    expect(response.status).toBe(401)
  })

  it("reads the tenant's theme with the user's own access and resolves the preset colours", async () => {
    const find = jest.fn(async () => ({ docs: [{ themeConfiguration: { theme: 'cool' } }] }))
    const req = { user: { id: 'u1' }, payload: { find }, query: { tenant: 't1' } }
    const response = (await paletteEndpoint({ targetCollection: 'site-settings' }).handler(req as never)) as Response
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'site-settings',
        where: { tenant: { equals: 't1' } },
        overrideAccess: false,
      }),
    )
    const body = await response.json()
    expect(body.theme).toBe('cool')
    expect(typeof body.lightMode.primary).toBe('string')
    expect(response.headers.get('Cache-Control')).toContain('no-store')
  })

  it('reads the standalone global in standalone mode', async () => {
    const findGlobal = jest.fn(async () => ({ themeConfiguration: { theme: 'cool' } }))
    const req = { user: { id: 'u1' }, payload: { findGlobal }, query: {} }
    await paletteEndpoint({ useStandaloneCollection: true }).handler(req as never)
    expect(findGlobal).toHaveBeenCalledWith(
      expect.objectContaining({ slug: 'appearance-settings', overrideAccess: false }),
    )
  })
})

describe('field translations', () => {
  it('lists every key with its English text', () => {
    const template = getThemeFieldTranslationTemplate()
    expect(template['#tab:appearance-settings'].label).toBe('Appearance Settings')
    expect(template['#tab:colours'].label).toBe('Colours')
    expect(template['componentStyles.buttonVariant'].options?.brutal).toMatch(/Brutalist/)
    expect(template['lightMode.primary'].label).toBe('Primary')
  })

  it('adds languages to labels, descriptions and options without touching shared fields', () => {
    const before = JSON.stringify(lightModeField)
    const config = run(
      {
        i18n: {
          fields: {
            de: {
              '#tab:appearance-settings': { label: 'Darstellung' },
              'componentStyles.buttonVariant': {
                label: 'Hauptschaltfläche',
                description: 'Stil',
                options: { filled: 'Gefüllt' },
              },
              'lightMode.primary': { label: 'Primär' },
            },
          },
        },
      },
      baseConfig(),
    )
    const fields = config.collections![0].fields
    const tab = (fields[0] as any).tabs.at(-1)
    expect(tab.label.de).toBe('Darstellung')
    expect(tab.label.cs).toBe('Nastavení vzhledu')
    const button = findField(fields, 'buttonVariant')!
    expect(button.label).toMatchObject({ de: 'Hauptschaltfläche', en: 'Primary Button Style' })
    expect(button.admin.description.de).toBe('Stil')
    expect(button.options.find((o: any) => o.value === 'filled').label.de).toBe('Gefüllt')
    expect(findField(fields, 'primary')!.label.de).toBe('Primär')
    // validate / condition functions survive the copy
    expect(typeof findField(fields, 'primary')!.validate).toBe('function')
    expect(JSON.stringify(lightModeField)).toBe(before)
  })
})
