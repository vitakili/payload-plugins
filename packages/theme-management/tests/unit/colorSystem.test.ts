import { checkNewContrastFailures, CONTRAST_ACK_FIELD } from '../../src/fields/contrastGuard'
import { tweakcnThemePresets } from '../../src/tweakcn-presets'
import { deriveColorTokens, findContrastFailures } from '../../src/utils/colorTokens'
import { generatePaletteFromColor } from '../../src/utils/generatePalette'
import {
  apcaContrast,
  contrastRatio,
  oklchToHex,
  parseColor,
  tonalScale,
} from '../../src/utils/oklch'
import { generateThemeColorsCss } from '../../src/utils/themeColors'
import { convertTweakCNPreset } from '../../src/utils/tweakcnConverter'

jest.mock('payload', () => ({
  ValidationError: class ValidationError extends Error {
    constructor({ errors }: { errors: { message: string }[] }) {
      super(errors.map((e) => e.message).join('; '))
    }
  },
}))

const ratio = (a: string, b: string) => contrastRatio(parseColor(a)!, parseColor(b)!)

describe('oklch', () => {
  it('round-trips hex exactly', () => {
    for (const hex of ['#ffcc00', '#0b1f4d', '#e11d48', '#000000', '#ffffff', '#7c3aed']) {
      expect(oklchToHex(parseColor(hex)!)).toBe(hex)
    }
  })

  it('parses every stored format', () => {
    const blue = parseColor('#3b82f6')!
    for (const v of ['rgb(59, 130, 246)', 'rgb(59 130 246)', 'hsl(217, 91%, 60%)', '217 91% 60%']) {
      const p = parseColor(v)!
      expect(Math.abs(p.l - blue.l)).toBeLessThan(0.01)
    }
    expect(parseColor('oklch(0.7 0.1 200)')).toEqual({ l: 0.7, c: 0.1, h: 200 })
    expect(parseColor('var(--x)')).toBeNull()
  })

  it('agrees with known WCAG and APCA values', () => {
    expect(ratio('#000000', '#ffffff')).toBeCloseTo(21, 1)
    expect(ratio('#767676', '#ffffff')).toBeCloseTo(4.54, 1)
    // APCA reference pair: #888 on #fff ≈ Lc 63
    expect(apcaContrast(parseColor('#888888')!, parseColor('#ffffff')!)).toBeGreaterThan(60)
    expect(apcaContrast(parseColor('#888888')!, parseColor('#ffffff')!)).toBeLessThan(66)
  })

  it('builds a tonal scale that gets darker step by step at one hue', () => {
    const scale = tonalScale(parseColor('#2563eb')!)
    const ls = Object.values(scale).map((hex) => parseColor(hex)!.l)
    ls.slice(1).forEach((l, i) => expect(l).toBeLessThan(ls[i]))
  })
})

describe('generatePaletteFromColor', () => {
  const seeds = [
    '#ffcc00',
    '#0b1f4d',
    '#e11d48',
    '#22c55e',
    '#7c3aed',
    '#06b6d4',
    '#000000',
    '#ffffff',
  ]
  const pairs: Array<[string, string]> = [
    ['foreground', 'background'],
    ['cardForeground', 'card'],
    ['mutedForeground', 'background'],
    ['primaryForeground', 'primary'],
    ['secondaryForeground', 'secondary'],
    ['accentForeground', 'accent'],
    ['destructiveForeground', 'destructive'],
  ]

  it.each(seeds)('keeps %s exactly as the light primary', (seed) => {
    expect(generatePaletteFromColor(seed).lightMode.primary).toBe(seed)
  })

  it.each(seeds)('every text pair of %s reaches AA in both modes', (seed) => {
    const p = generatePaletteFromColor(seed)
    for (const mode of [p.lightMode, p.darkMode]) {
      for (const [fg, bg] of pairs) {
        const m = mode as Record<string, string>
        expect(ratio(m[fg], m[bg])).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('keeps the brand in dark mode when it is readable there, raises it when not', () => {
    expect(generatePaletteFromColor('#ffcc00').darkMode.primary).toBe('#ffcc00')
    const navy = generatePaletteFromColor('#0b1f4d').darkMode
    expect(navy.primary).not.toBe('#0b1f4d')
    expect(ratio(navy.primary, navy.background)).toBeGreaterThanOrEqual(4.5)
    // Same hue family
    expect(Math.abs(parseColor(navy.primary)!.h - parseColor('#0b1f4d')!.h)).toBeLessThan(8)
  })

  it('tints the greys only as asked, and never for a grey brand', () => {
    const chroma = (hex: string) => parseColor(hex)!.c
    expect(
      chroma(generatePaletteFromColor('#7c3aed', { neutralTint: 'none' }).lightMode.border),
    ).toBeLessThan(0.002)
    expect(
      chroma(generatePaletteFromColor('#7c3aed', { neutralTint: 'brand' }).lightMode.border),
    ).toBeGreaterThan(0.01)
    expect(
      chroma(generatePaletteFromColor('#000000', { neutralTint: 'brand' }).lightMode.background),
    ).toBeLessThan(0.002)
  })
})

describe('derived colour tokens', () => {
  const light = generatePaletteFromColor('#2563eb').lightMode

  it('derives status, chart, sidebar, scales and shadow colour where empty', () => {
    const tokens = deriveColorTokens(light, false)
    for (const name of [
      '--success',
      '--warning',
      '--info',
      '--chart-1',
      '--chart-5',
      '--sidebar',
      '--primary-500',
      '--neutral-950',
      '--shadow-color',
    ]) {
      expect(tokens[name]).toMatch(/^#[0-9a-f]{6}$/)
    }
    expect(ratio(tokens['--success-foreground'], tokens['--success'])).toBeGreaterThanOrEqual(4.5)
  })

  it('leaves a stored value to the stored token', () => {
    const tokens = deriveColorTokens({ ...light, success: '#00aa00', chart1: '#111111' }, false)
    expect(tokens['--success']).toBeUndefined()
    expect(tokens['--chart-1']).toBeUndefined()
  })

  it('emits a stored hex unchanged (1.x–2.5 rounded it through hsl())', () => {
    const css = generateThemeColorsCss({
      themeName: 'x',
      lightMode: { primary: '#FFCC00', background: '#ffffff' },
    })
    expect(css).toContain('--primary: #ffcc00;')
    expect(css).toContain('--primary-500:')
  })

  it('keeps tweakcn chart colours on import', () => {
    const converted = convertTweakCNPreset(Object.values(tweakcnThemePresets)[0])
    expect(converted.lightMode?.chart1).toMatch(/^#[0-9a-f]{6}$/)
  })
})

describe('saving: contrast safety net', () => {
  const good = generatePaletteFromColor('#2563eb')
  const run = (value: Record<string, unknown>, previous: Record<string, unknown>) =>
    checkNewContrastFailures({
      value,
      originalDoc: { themeConfiguration: previous },
      path: ['themeConfiguration'],
      req: { i18n: { language: 'cs' }, user: { id: 'editor' } },
    } as never)

  it('stops a save that makes text unreadable', async () => {
    await expect(
      run({ lightMode: { ...good.lightMode, mutedForeground: '#dddddd' } }, good),
    ).rejects.toThrow(/vedlejší text/)
  })

  it('lets it through when the editor confirms', async () => {
    await expect(
      run(
        {
          lightMode: { ...good.lightMode, mutedForeground: '#dddddd' },
          [CONTRAST_ACK_FIELD]: true,
        },
        good,
      ),
    ).resolves.toBeDefined()
  })

  it('never stops a write without a user (seeders, provisioning, jobs)', async () => {
    await expect(
      checkNewContrastFailures({
        value: { lightMode: { ...good.lightMode, mutedForeground: '#dddddd' } },
        originalDoc: { themeConfiguration: good },
        path: ['themeConfiguration'],
        req: { i18n: { language: 'en' } },
      } as never),
    ).resolves.toBeDefined()
  })

  it('does not block a palette that already failed before this save', async () => {
    const bad = {
      lightMode: { ...good.lightMode, mutedForeground: '#dddddd' },
      darkMode: good.darkMode,
    }
    expect(findContrastFailures(bad)).toHaveLength(1)
    await expect(run({ ...bad, customCSS: 'x' }, bad)).resolves.toBeDefined()
  })
})
