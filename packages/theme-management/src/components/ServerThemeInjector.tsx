import { buildThemeFontsHref, type ThemeFontLoading } from '../constants/themeFonts.js'
import type { ThemeTypographyPreset } from '../presets.js'
import { getBorderRadiusConfig } from '../providers/Theme/themeConfig.js'
import type { ThemeDefaults } from '../providers/Theme/types.js'
import { escapeStyleText } from '../utils/cssSafety.js'
import { resolveThemeConfiguration } from '../utils/resolveThemeConfiguration.js'
import type { ResolvedThemeConfiguration } from '../utils/resolveThemeConfiguration.js'
import { createFallbackCriticalCSS, getThemeCriticalCSS } from '../utils/themeAssets.js'
import { customFontFaceCSS } from '../utils/customFonts.js'
import { generateThemeColorsCss } from '../utils/themeColors.js'
import { loadThemeFontFaces } from '../utils/themeFontFaces.js'
import { generateThemeCSS } from '../utils/themeUtils.js'
import { InitTheme } from './InitTheme.js'

interface ServerThemeInjectorProps {
  /**
   * Theme configuration object from your site settings.
   * Pass the themeConfiguration field directly, not the entire site settings object.
   *
   * @example
   * ```tsx
   * const siteSettings = await payload.findGlobal({ slug: 'site-settings' })
   * <ServerThemeInjector themeConfiguration={siteSettings.themeConfiguration} />
   * ```
   */
  themeConfiguration?: unknown
  /**
   * How the theme's fonts (the body and heading font, from the preset or the
   * editor's choice) are loaded:
   * - `'self-hosted'` (default) — nothing to set up. The `@font-face` rules are
   *   inlined into the page (Latin + Latin Extended only, ~1–2 KiB, no
   *   stylesheet request to wait on) and the files are served from your own
   *   origin by the plugin's `/api/theme-fonts/file` endpoint; visitors never
   *   contact Google (GDPR-friendly) and nothing happens at build time.
   * - `'google'` — a stylesheet straight from the Google Fonts CDN.
   * - `'none'` — you load the faces yourself, e.g. with `next/font` exposing the
   *   `--font-*` variables listed in `FONT_CATALOG` (they take precedence).
   */
  fontLoading?: ThemeFontLoading
  /**
   * Google Fonts subsets (scripts) to load with `'self-hosted'`. Default
   * `['latin', 'latin-ext']` — enough for Czech, Slovak, Polish, German, French…
   * Add e.g. `'cyrillic'` for a site that renders it.
   */
  fontSubsets?: readonly string[]
  /**
   * Preload the body font's first-subset file (`'self-hosted'` only). Default
   * true: the font arrives with the page's CSS instead of after it.
   */
  preloadFonts?: boolean
  /**
   * Catalog fonts (`FONT_CATALOG` values, e.g. `['Inter', 'Lora']`) your app
   * already self-hosts with next/font, exposing the catalog's `--font-*`
   * variable. They are left out of the font stylesheet, so a theme that uses
   * only those links none at all (no render-blocking request), and one that
   * also uses another font loads just that one. Ignored with `fontLoading: 'none'`.
   *
   * @example
   * ```tsx
   * <ServerThemeInjector themeConfiguration={…} selfHostedFonts={['Inter', 'Lora']} />
   * ```
   */
  selfHostedFonts?: readonly string[]
  /** Payload `routes.api` when it is not '/api'. */
  apiRoute?: string
}

type RuntimeThemeConfiguration = Omit<ResolvedThemeConfiguration, 'typography'> & {
  typography?: ThemeTypographyPreset | null
}

/**
 * Server-side theme CSS injector to prevent FOUC
 * This component injects critical theme CSS directly into the HTML head during SSR
 */
export async function ServerThemeInjector({
  themeConfiguration,
  fontLoading = 'self-hosted',
  fontSubsets,
  preloadFonts = true,
  selfHostedFonts,
  apiRoute = '/api',
}: Readonly<ServerThemeInjectorProps>) {
  // resolveThemeConfiguration accepts `unknown` — no cast needed
  const resolvedConfiguration = resolveThemeConfiguration(themeConfiguration)
  const fontsInUse = resolvedConfiguration.fontsInUse ?? resolvedConfiguration.fontSelections ?? []
  // Google mode links Google's stylesheet; self-hosted inlines trimmed rules.
  const fontsHref =
    fontLoading === 'google'
      ? buildThemeFontsHref(fontsInUse, { mode: 'google', exclude: selfHostedFonts })
      : null
  const fontFaces =
    fontLoading === 'self-hosted'
      ? await loadThemeFontFaces(fontsInUse, {
          apiRoute,
          subsets: fontSubsets,
          exclude: selfHostedFonts,
        })
      : null
  const [bodyFont] = fontsInUse
  const preloadHref =
    preloadFonts && fontFaces && bodyFont ? fontFaces.primaryFiles[bodyFont] : undefined
  const {
    theme,
    borderRadius,
    customCSS,
    lightMode,
    darkMode,
    fontScale,
    spacing,
    animationLevel,
    allowColorModeToggle,
    colorMode,
    typography,
    visualEffects,
    componentStyles,
    designSystem,
  } = resolvedConfiguration

  // Use resolved configuration directly
  const normalizedThemeConfiguration: RuntimeThemeConfiguration = {
    theme,
    colorMode,
    allowColorModeToggle,
    borderRadius,
    fontScale,
    spacing,
    animationLevel,
    customCSS: customCSS ?? null,
    lightMode,
    darkMode,
    typography: typography ?? undefined,
    visualEffects: visualEffects ?? null,
    componentStyles: componentStyles ?? null,
    designSystem,
  }

  let criticalCSS = await getThemeCriticalCSS(theme as ThemeDefaults)
  criticalCSS ??= createFallbackCriticalCSS(theme as ThemeDefaults)

  const borderRadiusConfig = getBorderRadiusConfig(borderRadius ?? 'medium')
  const cssRecord =
    typeof borderRadiusConfig?.css === 'string'
      ? { '--radius-default': borderRadiusConfig.css }
      : (borderRadiusConfig?.css ?? {})

  const borderRadiusCSS = Object.entries(cssRecord)
    .map(([property, value]) => `  ${property}: ${value};`)
    .join('\n')

  const borderRadiusBlock = borderRadiusCSS
    ? `:root {
${borderRadiusCSS}
}`
    : ''

  const themeConfigurationCSS = generateThemeCSS(normalizedThemeConfiguration)
  const colorModesCSS = generateThemeColorsCss({ themeName: theme, lightMode, darkMode })
  const customCSSBlock = typeof customCSS === 'string' ? customCSS.trim() : ''

  // `color-scheme` makes native UI (form controls, scrollbars) match the theme and
  // avoids a white flash on dark sites. Fixed mode → single scheme; toggle/auto → both.
  const colorScheme =
    allowColorModeToggle === false ? (colorMode === 'dark' ? 'dark' : 'light') : 'light dark'
  const colorSchemeBlock = `:root {\n  color-scheme: ${colorScheme};\n}`

  const customFontsCSS = customFontFaceCSS(resolvedConfiguration.customFonts ?? [])

  const combinedCSS = [
    customFontsCSS,
    criticalCSS,
    colorSchemeBlock,
    borderRadiusBlock,
    themeConfigurationCSS,
    colorModesCSS,
    customCSSBlock,
  ]
    .filter((block) => Boolean(block?.trim?.().length))
    .join('\n\n')

  // <meta name="theme-color"> colours the mobile browser chrome to match the page
  // background. Emit per-scheme variants when the mode can change, otherwise a
  // single tag matching the fixed mode.
  const pick = (mode: typeof lightMode, key: 'background'): string | undefined => {
    const value = (mode as Record<string, unknown> | null | undefined)?.[key]
    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined
  }
  const lightBg = pick(lightMode, 'background')
  const darkBg = pick(darkMode, 'background')
  const emitBothSchemes = allowColorModeToggle !== false || colorMode === 'auto'

  return (
    <>
      <InitTheme />
      {fontsHref && fontLoading === 'google' ? (
        <>
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        </>
      ) : null}
      {/* `precedence` lets React 19 hoist the stylesheet into <head> and de-duplicate it. */}
      {fontsHref ? <link rel="stylesheet" href={fontsHref} precedence="theme-fonts" /> : null}
      {preloadHref ? (
        <link
          rel="preload"
          href={preloadHref}
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      ) : null}
      {fontFaces?.css ? (
        <style
          id="theme-font-faces"
          dangerouslySetInnerHTML={{ __html: escapeStyleText(fontFaces.css) }}
        />
      ) : null}
      {emitBothSchemes ? (
        <>
          {lightBg ? (
            <meta name="theme-color" media="(prefers-color-scheme: light)" content={lightBg} />
          ) : null}
          {darkBg ? (
            <meta name="theme-color" media="(prefers-color-scheme: dark)" content={darkBg} />
          ) : null}
        </>
      ) : (
        (() => {
          const fixed = colorMode === 'dark' ? darkBg : lightBg
          return fixed ? <meta name="theme-color" content={fixed} /> : null
        })()
      )}
      <style
        id="theme-critical-css"
        // Editor-written values (custom CSS, colours, font stacks) must not be
        // able to close this element: `</style>` would start real HTML.
        dangerouslySetInnerHTML={{
          __html: escapeStyleText(combinedCSS),
        }}
      />
    </>
  )
}
