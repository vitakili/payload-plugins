import { customFontFaceCSS, resolveCustomFonts } from '../../src/utils/customFonts'
import { designBaseRules, designTokens } from '../../src/utils/designScale'
import { resolveThemeConfiguration } from '../../src/utils/resolveThemeConfiguration'
import { generateThemeCSS } from '../../src/utils/themeUtils'

const remMax = (clamp: string) => parseFloat(clamp.match(/([\d.]+)rem\)$/)?.[1] ?? clamp)

describe('design tokens', () => {
  it('builds a fluid modular scale: body fixed, headings growing by the ratio', () => {
    const t = designTokens({ typeScale: 'classic' })
    expect(t['--step-0']).toBe('1rem')
    expect(remMax(t['--step-1'])).toBeCloseTo(1.25, 3)
    expect(remMax(t['--step-4'])).toBeCloseTo(1.25 ** 4, 3)
    expect(t['--step-4']).toMatch(/^clamp\(/)
    expect(t['--step--1']).toBe('0.8rem')
  })

  it('tightens leading and tracking as text grows', () => {
    const t = designTokens()
    expect(Number(t['--leading-6'])).toBeLessThan(Number(t['--leading-0']))
    expect(t['--tracking-6']).toMatch(/^-/)
  })

  it('stretches the space scale with the density choice', () => {
    expect(designTokens({ spacing: 'compact' })['--space-md']).toBe('1.275rem')
    expect(designTokens({ spacing: 'spacious' })['--space-md']).toBe('1.875rem')
  })

  it('tints elevation with the page shadow colour, and turns it off', () => {
    expect(designTokens()['--elevation-2']).toContain('var(--shadow-color')
    expect(designTokens({ shadowIntensity: 'none' })['--elevation-3']).toBe('none')
  })

  it('has no motion when motion is off', () => {
    expect(designTokens({ animationLevel: 'none' })['--motion-duration-base']).toBe('0ms')
  })

  it('never defines a name Tailwind v4 puts in its default theme', () => {
    // A runtime value for one of these silently retimes or resizes utilities.
    const tailwind = /^--(ease-(in|out|in-out)|spacing|container-(3xs|2xs|xs|sm|md|lg|xl|[2-7]xl)|shadow-|blur-|animate-|leading-(tight|snug|normal|relaxed|loose)|tracking-(tighter|tight|normal|wide|wider|widest))/
    const clashes = Object.keys(designTokens({ typeScale: 'classic' })).filter((name) => tailwind.test(name))
    expect(clashes).toEqual([])
  })

  it('styles elements only for explicit choices', () => {
    expect(designBaseRules({})).toEqual([])
    expect(designBaseRules({ typeScale: 'preset', measure: 'preset' })).toEqual([])
    const rules = designBaseRules({
      typeScale: 'expressive',
      textWrap: true,
      tabularNumbers: true,
      measure: 'narrow',
    }).join('\n')
    expect(rules).toContain(':where(h1) { font-size: var(--step-5)')
    expect(rules).toContain('text-wrap: pretty')
    expect(rules).toContain('tabular-nums')
    expect(rules).toContain('max-inline-size: var(--measure)')
  })
})

describe('wiring', () => {
  it('reaches the generated CSS from stored settings', () => {
    const resolved = resolveThemeConfiguration({
      theme: 'cool',
      containerWidth: 'wide',
      typography: { typeScale: 'dramatic', textWrap: true },
    })
    const css = generateThemeCSS(resolved)
    expect(css).toContain('--container-width: 1440px;')
    expect(css).toContain('--type-scale-ratio: 1.5;')
    expect(css).toContain('text-wrap: balance')
  })

  it('leaves an untouched site without element rules', () => {
    const css = generateThemeCSS(resolveThemeConfiguration({ theme: 'cool' }))
    expect(css).toContain('--step-3:')
    expect(css).not.toContain('Type system')
  })
})

describe('custom fonts', () => {
  it('writes @font-face for safe rows only', () => {
    const fonts = resolveCustomFonts([
      { family: 'Brand Sans', url: '/media/brand.woff2', weight: '300 800', style: 'normal' },
      { family: "x'}</style><script>", url: '/a.woff2' },
      { family: 'Ok', url: 'javascript:alert(1)' },
      { family: 'Ok', url: "/a.woff2');}body{color:red" },
    ])
    expect(fonts).toHaveLength(1)
    const css = customFontFaceCSS(fonts)
    expect(css).toContain("font-family: 'Brand Sans';")
    expect(css).toContain("src: url('/media/brand.woff2') format('woff2');")
    expect(css).toContain('font-weight: 300 800;')
  })

  it('comes through resolveThemeConfiguration', () => {
    const r = resolveThemeConfiguration({
      typography: { customFonts: [{ family: 'Brand', url: 'https://cdn.x/b.woff2' }] },
    })
    expect(r.customFonts).toEqual([
      { family: 'Brand', url: 'https://cdn.x/b.woff2', weight: '400', style: 'normal' },
    ])
  })
})
