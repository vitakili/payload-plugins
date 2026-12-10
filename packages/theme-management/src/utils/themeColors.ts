import { deriveColorTokens } from './colorTokens.js'
import { cssStringContent, isSafeCssValue } from './cssSafety.js'

interface ColorMode {
  background?: string | null
  foreground?: string | null
  card?: string | null
  cardForeground?: string | null
  popover?: string | null
  popoverForeground?: string | null
  primary?: string | null
  primaryForeground?: string | null
  secondary?: string | null
  secondaryForeground?: string | null
  muted?: string | null
  mutedForeground?: string | null
  accent?: string | null
  accentForeground?: string | null
  destructive?: string | null
  destructiveForeground?: string | null
  border?: string | null
  input?: string | null
  ring?: string | null
  gradientFrom?: string | null
  gradientVia?: string | null
  gradientTo?: string | null
  success?: string | null
  successForeground?: string | null
  warning?: string | null
  warningForeground?: string | null
  info?: string | null
  infoForeground?: string | null
  chart1?: string | null
  chart2?: string | null
  chart3?: string | null
  chart4?: string | null
  chart5?: string | null
}

export interface ThemeColors {
  lightMode?: ColorMode
  darkMode?: ColorMode
}

interface GenerateThemeColorsOptions extends ThemeColors {
  themeName?: string
}

const COLOR_VARIABLE_MAP: Array<{ key: keyof ColorMode; variable: string }> = [
  { key: 'background', variable: '--background' },
  { key: 'foreground', variable: '--foreground' },
  { key: 'card', variable: '--card' },
  { key: 'cardForeground', variable: '--card-foreground' },
  { key: 'popover', variable: '--popover' },
  { key: 'popoverForeground', variable: '--popover-foreground' },
  { key: 'primary', variable: '--primary' },
  { key: 'primaryForeground', variable: '--primary-foreground' },
  { key: 'secondary', variable: '--secondary' },
  { key: 'secondaryForeground', variable: '--secondary-foreground' },
  { key: 'muted', variable: '--muted' },
  { key: 'mutedForeground', variable: '--muted-foreground' },
  { key: 'accent', variable: '--accent' },
  { key: 'accentForeground', variable: '--accent-foreground' },
  { key: 'destructive', variable: '--destructive' },
  { key: 'destructiveForeground', variable: '--destructive-foreground' },
  { key: 'border', variable: '--border' },
  { key: 'input', variable: '--input' },
  { key: 'ring', variable: '--ring' },
  { key: 'gradientFrom', variable: '--gradient-from' },
  { key: 'gradientVia', variable: '--gradient-via' },
  { key: 'gradientTo', variable: '--gradient-to' },
  { key: 'success', variable: '--success' },
  { key: 'successForeground', variable: '--success-foreground' },
  { key: 'warning', variable: '--warning' },
  { key: 'warningForeground', variable: '--warning-foreground' },
  { key: 'info', variable: '--info' },
  { key: 'infoForeground', variable: '--info-foreground' },
  { key: 'chart1', variable: '--chart-1' },
  { key: 'chart2', variable: '--chart-2' },
  { key: 'chart3', variable: '--chart-3' },
  { key: 'chart4', variable: '--chart-4' },
  { key: 'chart5', variable: '--chart-5' },
]

export function hexToHsl(hex: string): string {
  if (!hex) return '0 0% 0%'

  hex = hex.replace('#', '')

  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((char) => char + char)
      .join('')
  }

  const r = Number.parseInt(hex.substring(0, 2), 16) / 255
  const g = Number.parseInt(hex.substring(2, 4), 16) / 255
  const b = Number.parseInt(hex.substring(4, 6), 16) / 255

  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  let h = 0
  let s = 0
  const l = (max + min) / 2

  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)

    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) / 6
        break
      case g:
        h = ((b - r) / d + 2) / 6
        break
      case b:
        h = ((r - g) / d + 4) / 6
        break
    }
  }

  h = Math.round(h * 360)
  s = Math.round(s * 100)
  const lRounded = Math.round(l * 100)

  return `${h} ${s}% ${lRounded}%`
}

export function generateColorModeCss(
  colors: ColorMode,
  options: { themeName?: string; isDark?: boolean } = {},
): string {
  if (!colors) return ''

  const { themeName, isDark = false } = options

  const cssVariables = COLOR_VARIABLE_MAP.reduce<string[]>((acc, { key, variable }) => {
    const value = normalizeColor(colors[key])
    // A stored value that could leave its declaration is dropped, not emitted.
    if (!value || !isSafeCssValue(value)) return acc
    acc.push(`${variable}: ${normalizeToCssColor(value)};`)
    return acc
  }, [])

  if (cssVariables.length === 0) return ''

  // Status, chart and sidebar colours, tonal scales and the shadow tint,
  // derived where the editor left them empty (see colorTokens.ts).
  for (const [variable, value] of Object.entries(
    deriveColorTokens(colors as Record<string, string | null | undefined>, isDark),
  )) {
    if (isSafeCssValue(value)) cssVariables.push(`${variable}: ${normalizeToCssColor(value)};`)
  }

  const selector = buildSelector(themeName, isDark)
  return `${selector} {
  ${cssVariables.join('\n  ')}
}`
}

export function generateThemeColorsCss(options: GenerateThemeColorsOptions): string {
  const cssBlocks: string[] = []
  const { themeName, lightMode, darkMode } = options

  if (lightMode) {
    const lightModeCss = generateColorModeCss(lightMode, { themeName, isDark: false })
    if (lightModeCss) cssBlocks.push(lightModeCss)
  }

  if (darkMode) {
    const darkModeCss = generateColorModeCss(darkMode, { themeName, isDark: true })
    if (darkModeCss) cssBlocks.push(darkModeCss)
  }

  return cssBlocks.join('\n\n')
}

function buildSelector(themeName: string | undefined, isDark: boolean): string {
  if (themeName) {
    if (isDark) {
      const name = cssStringContent(themeName)
      return `:root[data-theme='${name}'][data-theme-mode='dark'], .dark[data-theme='${name}']`
    }
    return `:root[data-theme='${cssStringContent(themeName)}']`
  }

  if (isDark) {
    return ":root[data-theme-mode='dark'], .dark"
  }

  return ':root'
}

function normalizeColor(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length === 0 ? null : trimmed
}

/**
 * Convert any color value to a valid CSS color string.
 * - oklch(...), hsl(...), rgb(...), etc. → pass through as-is
 * - var(...) CSS variable references → pass through as-is
 * - Hex (#rgb, #rrggbb) → unchanged
 * - Bare `H S% L%` → hsl(H S% L%)
 */
function normalizeToCssColor(value: string): string {
  // Already a complete CSS color function — pass through unchanged
  if (/^(hsl|hsla|rgb|rgba|oklch|oklab|lch|lab|color|hwb)\s*\(/i.test(value)) {
    return value
  }
  // CSS variable reference — pass through
  if (/^var\s*\(/i.test(value)) {
    return value
  }
  // Hex is written as it was stored. It used to be converted to `hsl()` with
  // whole-number channels, which moved an exact brand colour by a shade.
  if (/^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)) {
    return value.startsWith('#') ? value.toLowerCase() : `#${value.toLowerCase()}`
  }
  // A bare `H S% L%` triple (shadcn's storage format)
  if (/^[\d.]+\s+[\d.]+%\s+[\d.]+%$/.test(value)) return `hsl(${value})`
  return value
}
