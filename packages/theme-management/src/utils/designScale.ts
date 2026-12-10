/**
 * The design system behind the editor's few choices: a modular, fluid type
 * scale; a spacing scale; container widths; an elevation scale
 * tinted with the page; motion durations and easings.
 *
 * Every token is a new custom property, emitted for every site. Nothing here
 * styles an element unless the editor explicitly chose the setting (see
 * `designBaseRules`), so a site that never opens these controls renders exactly
 * as before and gains tokens it can opt into.
 *
 * Pure: no Payload, no DOM.
 */

export const TYPE_SCALE_RATIOS = {
  gentle: 1.125,
  balanced: 1.2,
  classic: 1.25,
  expressive: 1.333,
  dramatic: 1.5,
} as const
export type TypeScaleName = keyof typeof TYPE_SCALE_RATIOS

export const MEASURES = { narrow: '60ch', comfortable: '68ch', wide: '78ch' } as const
export type MeasureName = keyof typeof MEASURES

export const CONTAINER_WIDTHS = {
  narrow: '960px',
  standard: '1200px',
  wide: '1440px',
  full: '100%',
} as const
export type ContainerWidthName = keyof typeof CONTAINER_WIDTHS

export interface DesignSystemInput {
  /** `preset` / undefined → `balanced`, and no base rules. */
  typeScale?: string | null
  measure?: string | null
  textWrap?: boolean | null
  tabularNumbers?: boolean | null
  containerWidth?: string | null
  /** Base font size in px (from the resolved typography). */
  baseFontPx?: number
  /** `compact` | `medium` | `spacious` (existing setting). */
  spacing?: string | null
  /** Existing shadow-intensity setting. */
  shadowIntensity?: string | null
  /** Existing animation-level setting. */
  animationLevel?: string | null
}

const isChosen = (value: unknown): value is string =>
  typeof value === 'string' && value !== '' && value !== 'preset'

const round = (n: number, digits = 4) => Number(n.toFixed(digits))

/** Steps −2…6 of the type scale. Step 0 is body text. */
export const TYPE_STEPS = [-2, -1, 0, 1, 2, 3, 4, 5, 6] as const

/**
 * A fluid size for one step: grows linearly from a 360 px to a 1280 px
 * viewport. The small end uses a gentler ratio so headings do not swamp a
 * phone; body text itself stays fixed in size.
 */
function fluidStep(step: number, basePx: number, ratio: number): string {
  const minRatio = 1 + (ratio - 1) * 0.6
  const minPx = basePx * minRatio ** step
  const maxPx = basePx * ratio ** step
  if (step <= 0 || Math.abs(maxPx - minPx) < 0.5) return `${round(maxPx / 16)}rem`
  const minVw = 360
  const maxVw = 1280
  const slope = (maxPx - minPx) / (maxVw - minVw)
  const intercept = minPx - slope * minVw
  return `clamp(${round(minPx / 16)}rem, ${round(intercept / 16)}rem + ${round(slope * 100, 3)}vw, ${round(maxPx / 16)}rem)`
}

/** Bigger text wants tighter leading and tracking. */
const leadingFor = (step: number) =>
  step <= 0 ? 1.6 : step === 1 ? 1.45 : step === 2 ? 1.3 : step <= 4 ? 1.15 : 1.05
const trackingFor = (step: number) =>
  step <= 0 ? '0em' : step <= 2 ? '-0.005em' : step <= 4 ? '-0.015em' : '-0.025em'

const SPACE_MULTIPLIER: Record<string, number> = { compact: 0.85, medium: 1, spacious: 1.25 }
const SPACE_STEPS: Record<string, number> = {
  '3xs': 0.25,
  '2xs': 0.5,
  xs: 0.75,
  sm: 1,
  md: 1.5,
  lg: 2,
  xl: 3,
  '2xl': 4,
  '3xl': 6,
}

const SHADOW_STRENGTH: Record<string, number> = {
  none: 0,
  subtle: 0.6,
  medium: 1,
  strong: 1.4,
  dramatic: 2,
}

const MOTION: Record<string, { fast: number; base: number; slow: number }> = {
  none: { fast: 0, base: 0, slow: 0 },
  reduced: { fast: 80, base: 120, slow: 160 },
  medium: { fast: 120, base: 200, slow: 320 },
  high: { fast: 160, base: 260, slow: 420 },
}

/** Every derived token, as `--name: value` pairs. */
export function designTokens(input: DesignSystemInput = {}): Record<string, string> {
  const out: Record<string, string> = {}
  const base = input.baseFontPx && input.baseFontPx > 8 ? input.baseFontPx : 16
  const ratio =
    TYPE_SCALE_RATIOS[
      (isChosen(input.typeScale) ? input.typeScale : 'balanced') as TypeScaleName
    ] ?? 1.2

  // Type
  for (const step of TYPE_STEPS) {
    const name = step < 0 ? `-${Math.abs(step)}` : `${step}`
    out[`--step-${name}`] = fluidStep(step, base, ratio)
    out[`--leading-${name}`] = String(leadingFor(step))
    out[`--tracking-${name}`] = trackingFor(step)
  }
  out['--type-scale-ratio'] = String(ratio)
  out['--measure'] =
    MEASURES[(isChosen(input.measure) ? input.measure : 'comfortable') as MeasureName] ?? '68ch'

  // Space: a 4-px-based scale (1rem steps), stretched by the density choice.
  const multiplier = SPACE_MULTIPLIER[input.spacing ?? 'medium'] ?? 1
  for (const [name, rem] of Object.entries(SPACE_STEPS))
    out[`--space-${name}`] = `${round(rem * multiplier)}rem`
  out['--container-width'] =
    CONTAINER_WIDTHS[
      (isChosen(input.containerWidth) ? input.containerWidth : 'standard') as ContainerWidthName
    ] ?? '1200px'
  out['--container-padding'] = `clamp(1rem, 4vw, ${round(3 * multiplier)}rem)`
  out['--section-space'] = `clamp(${round(3 * multiplier)}rem, 8vw, ${round(7 * multiplier)}rem)`

  // Shape: the border-radius preset already emits --radius-xs…--radius-xl.
  out['--radius-pill'] = '9999px'

  // Elevation: layered shadows in the page's own shadow colour
  // (`--shadow-color`, see colorTokens.ts), never flat black.
  const k = SHADOW_STRENGTH[input.shadowIntensity ?? 'medium'] ?? 1
  const shade = (alpha: number) =>
    `color-mix(in oklab, var(--shadow-color, #000) ${Math.min(100, Math.round(alpha * k * 100))}%, transparent)`
  if (k === 0) {
    for (const n of ['1', '2', '3', '4']) out[`--elevation-${n}`] = 'none'
  } else {
    out['--elevation-1'] = `0 1px 2px ${shade(0.08)}`
    out['--elevation-2'] = `0 1px 2px ${shade(0.06)}, 0 3px 8px ${shade(0.08)}`
    out['--elevation-3'] = `0 2px 4px ${shade(0.06)}, 0 8px 20px ${shade(0.1)}`
    out['--elevation-4'] = `0 4px 8px ${shade(0.06)}, 0 20px 40px ${shade(0.14)}`
  }

  // Motion: durations and the two curves worth having. Prefixed `--motion-`:
  // Tailwind v4 owns --ease-out / --ease-in-out in its theme, and defining them
  // here (more specific than :root) would retime every `ease-out` utility.
  const m = MOTION[input.animationLevel ?? 'medium'] ?? MOTION.medium
  out['--motion-duration-fast'] = `${m.fast}ms`
  out['--motion-duration-base'] = `${m.base}ms`
  out['--motion-duration-slow'] = `${m.slow}ms`
  out['--motion-ease-out'] = 'cubic-bezier(0.22, 1, 0.36, 1)'
  out['--motion-ease-in-out'] = 'cubic-bezier(0.65, 0, 0.35, 1)'

  return out
}

/**
 * Element rules for the settings the editor explicitly chose. Zero
 * specificity (`:where`), so any rule the site has wins.
 */
export function designBaseRules(input: DesignSystemInput = {}): string[] {
  const rules: string[] = []
  const scope = ':where(html[data-theme])'

  if (isChosen(input.typeScale)) {
    const levels: Array<[string, string]> = [
      ['h1', '5'],
      ['h2', '4'],
      ['h3', '3'],
      ['h4', '2'],
      ['h5', '1'],
      ['h6', '0'],
    ]
    for (const [tag, step] of levels) {
      rules.push(
        `${scope} :where(${tag}) { font-size: var(--step-${step}); line-height: var(--leading-${step}); letter-spacing: var(--typography-headingLetterSpacing, var(--tracking-${step})); }`,
      )
    }
    rules.push(`${scope} :where(small) { font-size: var(--step--1); }`)
  }

  if (isChosen(input.measure)) {
    rules.push(
      `${scope} :where(article, .prose, [data-prose]) :where(p, li, blockquote) { max-inline-size: var(--measure); }`,
    )
  }

  if (input.textWrap === true) {
    rules.push(`${scope} :where(h1, h2, h3, h4, h5, h6, blockquote) { text-wrap: balance; }`)
    rules.push(`${scope} :where(p, li) { text-wrap: pretty; }`)
  }

  if (input.tabularNumbers === true) {
    rules.push(
      `${scope} :where(table, time, data, [data-price], .price) { font-variant-numeric: tabular-nums; }`,
    )
  }

  return rules
}

/** `16px` / `1rem` / `18` → px number. */
export function toPx(value: string | number | null | undefined): number | undefined {
  if (typeof value === 'number') return value
  if (typeof value !== 'string') return undefined
  const n = parseFloat(value)
  if (!Number.isFinite(n)) return undefined
  return /rem|em/.test(value) ? n * 16 : n
}
