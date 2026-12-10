/**
 * OKLCH colour maths, no browser needed. OKLCH is perceptually even: the same
 * lightness reads as the same lightness whatever the hue, which HSL does not
 * (HSL 50 % yellow is far lighter than HSL 50 % blue). Palettes, tonal scales
 * and dark variants are therefore built here, and written out as hex so every
 * consumer (pickers, the audit, old browsers) keeps working.
 */

export type Oklch = { l: number; c: number; h: number }
type Rgb = { r: number; g: number; b: number } // 0–1, gamma-encoded sRGB

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const toGamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)

function rgbToOklch({ r, g, b }: Rgb): Oklch {
  const lr = toLinear(r)
  const lg = toLinear(g)
  const lb = toLinear(b)
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const c = Math.sqrt(A * A + B * B)
  let h = (Math.atan2(B, A) * 180) / Math.PI
  if (h < 0) h += 360
  return { l: L, c, h: c < 1e-4 ? 0 : h }
}

function oklchToLinearRgb({ l: L, c, h }: Oklch): Rgb {
  const hr = (h * Math.PI) / 180
  const A = c * Math.cos(hr)
  const B = c * Math.sin(hr)
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  return {
    r: 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  }
}

const inGamut = ({ r, g, b }: Rgb) => [r, g, b].every((v) => v >= -1e-4 && v <= 1 + 1e-4)

/**
 * Bring a colour into sRGB by lowering chroma only (binary search), so hue and
 * lightness — what the eye judges first — stay exactly as asked.
 */
export function clampToGamut(color: Oklch): Oklch {
  const l = Math.min(1, Math.max(0, color.l))
  if (inGamut(oklchToLinearRgb({ ...color, l }))) return { ...color, l }
  let lo = 0
  let hi = color.c
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (inGamut(oklchToLinearRgb({ l, c: mid, h: color.h }))) lo = mid
    else hi = mid
  }
  return { l, c: lo, h: color.h }
}

export function oklchToHex(color: Oklch): string {
  const { r, g, b } = oklchToLinearRgb(clampToGamut(color))
  const hex = [r, g, b]
    .map((v) => Math.round(Math.min(1, Math.max(0, toGamma(Math.min(1, Math.max(0, v))))) * 255))
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
  return `#${hex}`
}

const OKLCH_RE =
  /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)(%?)\s+([\d.]+)(?:deg)?\s*(?:\/\s*[\d.]+%?\s*)?\)$/i

/**
 * Parse any colour the plugin stores — hex, rgb(), hsl(), oklch(), a bare
 * `H S% L%` triple as shadcn writes it, or a CSS colour name. `null` for
 * anything else (e.g. `var(--x)`).
 */
export function parseColor(input: string | null | undefined): Oklch | null {
  if (typeof input !== 'string') return null
  const value = input.trim()
  if (!value) return null

  const ok = value.match(OKLCH_RE)
  if (ok) {
    const l = Number(ok[1]) / (ok[2] ? 100 : 1)
    const c = ok[4] ? (Number(ok[3]) / 100) * 0.4 : Number(ok[3])
    return { l, c, h: Number(ok[5]) }
  }

  const rgb = parseRgb(value)
  return rgb ? rgbToOklch(rgb) : null
}

const NAMED: Record<string, string> = { white: '#ffffff', black: '#000000' }

function hslToRgb(h: number, s: number, l: number): Rgb {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return { r: f(0), g: f(8), b: f(4) }
}

/** hex, rgb()/rgba(), hsl()/hsla() (comma or space syntax), bare `H S% L%`. */
function parseRgb(input: string): Rgb | null {
  const value = NAMED[input.toLowerCase()] ?? input

  const hex = value.match(/^#?([0-9a-f]{3,8})$/i)
  if (hex) {
    let h = hex[1]
    if (h.length === 3 || h.length === 4)
      h = h
        .slice(0, 3)
        .split('')
        .map((c) => c + c)
        .join('')
    if (h.length !== 6 && h.length !== 8) return null
    return {
      r: parseInt(h.slice(0, 2), 16) / 255,
      g: parseInt(h.slice(2, 4), 16) / 255,
      b: parseInt(h.slice(4, 6), 16) / 255,
    }
  }

  const nums = (body: string) =>
    body
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map((part) => ({ n: parseFloat(part), pct: part.endsWith('%') }))

  const rgb = value.match(/^rgba?\(([^)]*)\)$/i)
  if (rgb) {
    const [r, g, b] = nums(rgb[1])
    if (!b) return null
    const ch = (x: { n: number; pct: boolean }) => (x.pct ? x.n / 100 : x.n / 255)
    return { r: ch(r), g: ch(g), b: ch(b) }
  }

  const hsl =
    value.match(/^hsla?\(([^)]*)\)$/i) ??
    value.match(/^(\s*[\d.]+(?:deg)?\s+[\d.]+%\s+[\d.]+%\s*)$/)
  if (hsl) {
    const [h, s, l] = nums(hsl[1])
    if (!l) return null
    return hslToRgb(((h.n % 360) + 360) % 360, s.n / 100, l.n / 100)
  }

  return null
}

export function toHex(input: string): string | null {
  const parsed = parseColor(input)
  return parsed ? oklchToHex(parsed) : null
}

/** WCAG 2 relative luminance of a parsed colour. */
function luminance(color: Oklch): number {
  const { r, g, b } = oklchToLinearRgb(clampToGamut(color))
  const lin = [r, g, b].map((v) => Math.min(1, Math.max(0, v)))
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
}

/** WCAG 2 contrast ratio, 1–21. */
export function contrastRatio(a: Oklch, b: Oklch): number {
  const la = luminance(a)
  const lb = luminance(b)
  const [hi, lo] = la > lb ? [la, lb] : [lb, la]
  return (hi + 0.05) / (lo + 0.05)
}

/**
 * APCA lightness contrast (Lc, 0–108, sign dropped), the model WCAG 3 drafts
 * use. Unlike the WCAG 2 ratio it knows that light text on dark reads
 * differently from dark on light. Rough guide: Lc 75 body text, 60 content
 * text, 45 large headings, 30 non-text UI.
 */
export function apcaContrast(text: Oklch, background: Oklch): number {
  const y = (color: Oklch) => {
    const { r, g, b } = oklchToLinearRgb(clampToGamut(color))
    const ch = (v: number) => Math.min(1, Math.max(0, toGamma(Math.min(1, Math.max(0, v))))) ** 2.4
    const yy = 0.2126729 * ch(r) + 0.7151522 * ch(g) + 0.072175 * ch(b)
    return yy > 0.022 ? yy : yy + (0.022 - yy) ** 1.414
  }
  const yt = y(text)
  const yb = y(background)
  if (Math.abs(yb - yt) < 0.0005) return 0
  let lc: number
  if (yb > yt) {
    const s = (yb ** 0.56 - yt ** 0.57) * 1.14
    lc = s < 0.1 ? 0 : s - 0.027
  } else {
    const s = (yb ** 0.65 - yt ** 0.62) * 1.14
    lc = s > -0.1 ? 0 : s + 0.027
  }
  return Math.round(Math.abs(lc * 100) * 10) / 10
}

/**
 * The lightest (or darkest) variant of `color` that reaches `target` contrast
 * against `against`, moving lightness only. Returns the colour unchanged if it
 * already passes.
 */
export function ensureContrast(color: Oklch, against: Oklch, target: number): Oklch {
  if (contrastRatio(color, against) >= target) return color
  const darker = luminance(against) > 0.18
  let lo = darker ? 0 : color.l
  let hi = darker ? color.l : 1
  let best: Oklch | null = null
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2
    const probe = clampToGamut({ ...color, l: mid })
    if (contrastRatio(probe, against) >= target) {
      best = probe
      if (darker) lo = mid
      else hi = mid
    } else if (darker) hi = mid
    else lo = mid
  }
  return best ?? clampToGamut({ ...color, l: darker ? 0 : 1 })
}

/** Black or white, whichever reads better on `background` — measured, not guessed. */
export function readableOn(background: Oklch): string {
  const white = { l: 1, c: 0, h: 0 }
  const black = { l: 0, c: 0, h: 0 }
  return contrastRatio(white, background) >= contrastRatio(black, background)
    ? '#ffffff'
    : '#000000'
}

export const TONAL_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const
const STEP_LIGHTNESS: Record<(typeof TONAL_STEPS)[number], number> = {
  50: 0.975,
  100: 0.94,
  200: 0.88,
  300: 0.8,
  400: 0.71,
  500: 0.62,
  600: 0.53,
  700: 0.45,
  800: 0.37,
  900: 0.29,
  950: 0.22,
}

/**
 * An 11-step tonal scale (50–950) at one hue. Chroma follows the base colour
 * but tapers at the light and dark ends, where sRGB cannot hold it anyway.
 */
export function tonalScale(base: Oklch): Record<(typeof TONAL_STEPS)[number], string> {
  const out = {} as Record<(typeof TONAL_STEPS)[number], string>
  for (const step of TONAL_STEPS) {
    const l = STEP_LIGHTNESS[step]
    const taper = 1 - Math.abs(l - 0.6) * 1.1
    out[step] = oklchToHex({ l, c: base.c * Math.max(0.15, taper), h: base.h })
  }
  return out
}
