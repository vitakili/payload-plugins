import {
  contrastRatio,
  ensureContrast,
  oklchToHex,
  parseColor,
  readableOn,
  tonalScale,
  type Oklch,
} from './oklch.js'

/**
 * Colour tokens beyond the 22 an editor sets by hand.
 *
 * Status colours (success / warning / info) and chart colours can be set in
 * "Fine-tune colours"; when left empty they are derived from the palette, so a
 * site always has them. Sidebar tokens, tonal scales and the shadow colour are
 * always derived. Everything is computed in OKLCH and written as hex.
 */

export const STATUS_TOKENS = ['success', 'warning', 'info'] as const
export const CHART_TOKENS = ['chart1', 'chart2', 'chart3', 'chart4', 'chart5'] as const

/** Stored keys added in 2.6 (all optional). */
export const EXTRA_COLOR_KEYS = [
  'success',
  'successForeground',
  'warning',
  'warningForeground',
  'info',
  'infoForeground',
  ...CHART_TOKENS,
] as const

export type ExtraColorKey = (typeof EXTRA_COLOR_KEYS)[number]

type Mode = Record<string, string | null | undefined>

const STATUS_HUES = { success: 150, warning: 75, info: 245 } as const

/** Status colours sit at fixed hues, at a lightness that suits the mode. */
function statusColor(token: (typeof STATUS_TOKENS)[number], isDark: boolean): Oklch {
  const h = STATUS_HUES[token]
  if (token === 'warning') return { l: isDark ? 0.8 : 0.78, c: 0.16, h }
  return { l: isDark ? 0.72 : 0.55, c: isDark ? 0.15 : 0.16, h }
}

/**
 * Five chart colours: the brand hue first, then hues spread around the wheel at
 * one lightness, so no series looks more important than another.
 */
function chartColors(primary: Oklch | null, isDark: boolean): string[] {
  const baseHue = primary?.h ?? 250
  const chroma = Math.min(0.17, Math.max(0.1, primary?.c ?? 0.14))
  const l = isDark ? 0.72 : 0.62
  return [0, 72, 144, 216, 288].map((offset) =>
    oklchToHex({ l, c: chroma, h: (baseHue + offset) % 360 }),
  )
}

const kebab = (key: string) =>
  key
    .replace(/([A-Z])/g, '-$1')
    .replace(/(\d)/, '-$1')
    .toLowerCase()

/**
 * CSS custom properties derived from one colour mode. Stored values win; a
 * derived one is emitted only where the editor left the token empty.
 */
export function deriveColorTokens(
  mode: Mode | null | undefined,
  isDark: boolean,
): Record<string, string> {
  if (!mode) return {}
  const out: Record<string, string> = {}
  const get = (key: string) => {
    const v = mode[key]
    return typeof v === 'string' && v.trim() ? v.trim() : null
  }

  const background = parseColor(get('background'))
  const foreground = parseColor(get('foreground'))
  const primary = parseColor(get('primary'))

  // Status colours and their text colours.
  for (const token of STATUS_TOKENS) {
    const stored = get(token)
    let color = parseColor(stored)
    if (!stored) {
      color = statusColor(token, isDark)
      // Readable as text on the page too (an error message, a "Saved" line).
      if (background) color = ensureContrast(color, background, 3)
      out[`--${token}`] = oklchToHex(color)
    }
    if (!get(`${token}Foreground`) && color) {
      out[`--${token}-foreground`] = readableOn(color)
    }
  }

  // Charts.
  const charts = chartColors(primary, isDark)
  CHART_TOKENS.forEach((token, i) => {
    if (!get(token)) out[`--${kebab(token)}`] = charts[i]
  })

  // Sidebar (shadcn's sidebar block reads these): a step off the page.
  if (background && foreground) {
    const side = {
      ...background,
      l: isDark ? Math.min(1, background.l + 0.03) : Math.max(0, background.l - 0.02),
    }
    out['--sidebar'] = oklchToHex(side)
    out['--sidebar-foreground'] = oklchToHex(foreground)
    out['--sidebar-border'] =
      get('border') ?? oklchToHex({ ...side, l: isDark ? side.l + 0.08 : side.l - 0.08 })
    out['--sidebar-ring'] = get('ring') ?? get('primary') ?? oklchToHex(foreground)
    if (primary) {
      out['--sidebar-primary'] = get('primary') as string
      out['--sidebar-primary-foreground'] = get('primaryForeground') ?? readableOn(primary)
      const accent = parseColor(get('accent')) ?? {
        ...primary,
        l: isDark ? 0.3 : 0.94,
        c: primary.c * 0.25,
      }
      out['--sidebar-accent'] = get('accent') ?? oklchToHex(accent)
      out['--sidebar-accent-foreground'] = get('accentForeground') ?? oklchToHex(foreground)
    }
  }

  // Tonal scales: the brand at 11 steps, and a neutral tinted with its hue.
  if (primary) {
    for (const [step, hex] of Object.entries(tonalScale(primary))) out[`--primary-${step}`] = hex
  }
  const neutralSource = background ?? foreground
  if (neutralSource) {
    const hue = primary?.h ?? neutralSource.h
    const chroma = Math.min(0.02, Math.max(neutralSource.c, (primary?.c ?? 0) * 0.08))
    for (const [step, hex] of Object.entries(tonalScale({ l: 0.6, c: chroma, h: hue }))) {
      out[`--neutral-${step}`] = hex
    }
  }

  // Shadows are a darker tone of the page, never flat black: a black shadow on
  // a warm cream page reads as dirt.
  if (background) {
    const shadow = {
      l: isDark ? 0.08 : 0.25,
      c: Math.min(0.04, background.c * 1.5 + 0.01),
      h: primary?.h ?? background.h,
    }
    out['--shadow-color'] = oklchToHex(shadow)
  }

  return out
}

/** Contrast pairs that must hold for text to be readable. */
export const ESSENTIAL_PAIRS: Array<{ text: string; on: string; min: number }> = [
  { text: 'foreground', on: 'background', min: 4.5 },
  { text: 'cardForeground', on: 'card', min: 4.5 },
  { text: 'mutedForeground', on: 'background', min: 4.5 },
  { text: 'primaryForeground', on: 'primary', min: 4.5 },
  { text: 'secondaryForeground', on: 'secondary', min: 4.5 },
  { text: 'accentForeground', on: 'accent', min: 4.5 },
  { text: 'destructiveForeground', on: 'destructive', min: 4.5 },
]

export interface ContrastFailure {
  mode: 'lightMode' | 'darkMode'
  text: string
  on: string
  ratio: number
  min: number
}

/** The essential pairs that fail, in both modes. Pairs with an unparseable colour are skipped. */
export function findContrastFailures(config: {
  lightMode?: Mode | null
  darkMode?: Mode | null
}): ContrastFailure[] {
  const failures: ContrastFailure[] = []
  for (const mode of ['lightMode', 'darkMode'] as const) {
    const colors = config[mode]
    if (!colors) continue
    for (const pair of ESSENTIAL_PAIRS) {
      const a = parseColor(colors[pair.text] ?? null)
      const b = parseColor(colors[pair.on] ?? null)
      if (!a || !b) continue
      const ratio = contrastRatio(a, b)
      if (ratio < pair.min) failures.push({ mode, ...pair, ratio: Math.round(ratio * 100) / 100 })
    }
  }
  return failures
}
