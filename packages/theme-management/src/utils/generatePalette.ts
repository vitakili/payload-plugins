import {
  contrastRatio,
  ensureContrast,
  oklchToHex,
  parseColor,
  readableOn,
  type Oklch,
} from './oklch.js'

/**
 * Generate a complete light + dark colour palette from a single brand colour.
 *
 * Output keys match the plugin's colour-mode tokens, so the result can be
 * dispatched straight into `themeConfiguration.lightMode` / `.darkMode`.
 */

export type GeneratedColorMode = {
  background: string
  foreground: string
  card: string
  cardForeground: string
  popover: string
  popoverForeground: string
  primary: string
  primaryForeground: string
  secondary: string
  secondaryForeground: string
  muted: string
  mutedForeground: string
  accent: string
  accentForeground: string
  destructive: string
  destructiveForeground: string
  border: string
  input: string
  ring: string
}

export type GeneratedPalette = {
  lightMode: GeneratedColorMode
  darkMode: GeneratedColorMode
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

export type NeutralTint = 'none' | 'subtle' | 'brand'

export interface GeneratePaletteOptions {
  /** Fixed destructive/danger colour. Defaults to a balanced red. */
  destructive?: string
  /**
   * How much of the brand's hue the greys carry. `subtle` (default) reads as
   * neutral but sits with the brand; `none` is pure grey; `brand` is clearly
   * tinted, for a warm cream or a cool slate look.
   */
  neutralTint?: NeutralTint
}

const TINT_CHROMA: Record<NeutralTint, number> = { none: 0, subtle: 0.008, brand: 0.022 }

/**
 * A complete light and dark palette from one brand colour, built in OKLCH.
 *
 * - **The brand colour is kept exactly** as the light-mode primary. Earlier
 *   versions rebuilt it at HSL lightness 50 %, so a yellow `#ffcc00` came back
 *   as mustard and a navy as a bright blue.
 * - Greys are tinted with the brand's hue (`neutralTint`).
 * - Every text colour is checked against its surface and moved in lightness
 *   only until it reaches WCAG AA (4.5:1).
 * - Dark mode keeps the brand colour too when it is readable on the dark
 *   background; otherwise only its lightness is raised.
 */
export function generatePaletteFromColor(
  seed: string,
  options: GeneratePaletteOptions = {},
): GeneratedPalette {
  const parsed = parseColor(seed)
  const brand = parsed ?? { l: 0.55, c: 0.18, h: 255 }
  // A hex seed is returned byte for byte; anything else goes through OKLCH.
  const hexSeed = seed.trim().match(/^#?([0-9a-f]{6})$/i)
  const brandHex = hexSeed ? `#${hexSeed[1].toLowerCase()}` : parsed ? oklchToHex(brand) : '#3b82f6'
  const h = brand.h
  // A grey or black brand has no hue to lend; its neutrals stay grey.
  const tint =
    brand.c < 0.02
      ? 0
      : TINT_CHROMA[options.neutralTint ?? 'subtle'] * clamp(brand.c / 0.12, 0.3, 1)
  const n = (l: number, extra = 1) => ({ l, c: tint * extra, h })
  const hex = (c: Oklch) => oklchToHex(c)
  const textOn = (text: Oklch, surface: Oklch) => hex(ensureContrast(text, surface, 4.5))
  const destructiveLight = parseColor(options.destructive ?? '') ?? { l: 0.577, c: 0.215, h: 27 }
  const destructiveDark = parseColor(options.destructive ?? '') ?? { l: 0.65, c: 0.2, h: 25 }

  // ── Light ───────────────────────────────────────────────────
  const lBg = n(0.99, 0.6)
  const lCard = n(1, 0)
  const lFg = n(0.18, 1.6)
  const lSecondary = n(0.955, 1.2)
  const lMuted = n(0.96, 1)
  const lAccent = { l: 0.95, c: Math.min(0.04, brand.c * 0.3), h }
  const lightMode: GeneratedColorMode = {
    background: hex(lBg),
    foreground: textOn(lFg, lBg),
    card: hex(lCard),
    cardForeground: textOn(lFg, lCard),
    popover: hex(lCard),
    popoverForeground: textOn(lFg, lCard),
    primary: brandHex,
    primaryForeground: readableOn(brand),
    secondary: hex(lSecondary),
    secondaryForeground: textOn(n(0.25, 1.6), lSecondary),
    muted: hex(lMuted),
    mutedForeground: textOn(n(0.5, 1.4), lBg),
    accent: hex(lAccent),
    accentForeground: textOn({ l: 0.3, c: Math.min(0.08, brand.c * 0.6), h }, lAccent),
    destructive: hex(destructiveLight),
    destructiveForeground: readableOn(destructiveLight),
    border: hex(n(0.91, 1.2)),
    input: hex(n(0.89, 1.2)),
    ring: brandHex,
  }

  // ── Dark ────────────────────────────────────────────────────
  const dBg = n(0.17, 1.4)
  const dCard = n(0.21, 1.4)
  const dFg = n(0.96, 0.6)
  const dSecondary = n(0.27, 1.4)
  const dMuted = n(0.26, 1.2)
  const dAccent = { l: 0.3, c: Math.min(0.05, brand.c * 0.35), h }
  // Readable as a button on the dark page (3:1, the WCAG non-text minimum)
  // and, at least as importantly, as a link in body text (4.5:1).
  const darkBrand = contrastRatio(brand, dBg) >= 4.5 ? brand : ensureContrast(brand, dBg, 4.5)
  const darkPrimary = hex(darkBrand)
  const darkMode: GeneratedColorMode = {
    background: hex(dBg),
    foreground: textOn(dFg, dBg),
    card: hex(dCard),
    cardForeground: textOn(dFg, dCard),
    popover: hex(dCard),
    popoverForeground: textOn(dFg, dCard),
    primary: darkPrimary,
    primaryForeground: readableOn(darkBrand),
    secondary: hex(dSecondary),
    secondaryForeground: textOn(dFg, dSecondary),
    muted: hex(dMuted),
    mutedForeground: textOn(n(0.72, 1.2), dBg),
    accent: hex(dAccent),
    accentForeground: textOn(dFg, dAccent),
    destructive: hex(destructiveDark),
    destructiveForeground: readableOn(destructiveDark),
    border: hex(n(0.32, 1.4)),
    input: hex(n(0.34, 1.4)),
    ring: darkPrimary,
  }

  return { lightMode, darkMode }
}

/**
 * Extract a few dominant colours from an image element (browser only) via a
 * downsampled canvas and coarse colour bucketing. Returns hex strings ordered by
 * a saturation-weighted frequency score (so brand colours rank above greys),
 * suitable as seeds for {@link generatePaletteFromColor}.
 */
export function extractDominantColors(image: HTMLImageElement, count = 5): string[] {
  if (typeof document === 'undefined') return []
  try {
    const size = 64
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return []
    ctx.drawImage(image, 0, 0, size, size)
    const { data } = ctx.getImageData(0, 0, size, size)

    const buckets = new Map<string, { r: number; g: number; b: number; n: number; score: number }>()

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3]
      if (a < 125) continue // skip transparent
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]

      // Quantise to 5 bits per channel to group similar colours.
      const key = `${r >> 5}-${g >> 5}-${b >> 5}`
      const max = Math.max(r, g, b)
      const min = Math.min(r, g, b)
      const saturation = max === 0 ? 0 : (max - min) / max
      const entry = buckets.get(key) ?? { r: 0, g: 0, b: 0, n: 0, score: 0 }
      entry.r += r
      entry.g += g
      entry.b += b
      entry.n += 1
      // Weight by saturation so vivid brand colours outrank near-greys.
      entry.score += 1 + saturation * 4
      buckets.set(key, entry)
    }

    return Array.from(buckets.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, count)
      .map(
        (e) =>
          '#' +
          [e.r, e.g, e.b]
            .map((sum) =>
              Math.round(sum / e.n)
                .toString(16)
                .padStart(2, '0'),
            )
            .join(''),
      )
  } catch {
    return []
  }
}
