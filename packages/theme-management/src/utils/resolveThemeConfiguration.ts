import {
  catalogFontsInStack,
  fontFamilyFor,
  getFontCatalogEntry,
  LETTER_SPACING_TO_CSS,
  normalizeFontStack,
  toFontSizeCss,
} from '../constants/themeFonts.js'
import type { ThemeTypographyPreset } from '../presets.js'
import { allThemePresets } from '../presets.js'
import type { Mode, ThemeDefaults } from '../providers/Theme/types.js'
import { themeIsValid } from '../providers/Theme/types.js'
import { resolveCustomFonts, type CustomFont } from './customFonts.js'
import { toPx, type DesignSystemInput } from './designScale.js'

/**
 * Generic theme configuration structure that matches Payload's generated types
 * without depending on specific payload-types versions
 */
interface ThemeTypographyOverride {
  bodyFont?: string | null
  headingFont?: string | null
  bodyFontCustom?: string | null
  headingFontCustom?: string | null
  baseFontSize?: string | null
  lineHeight?: string | null
  headingWeight?: string | null
  letterSpacing?: string | null
}

/**
 * Generic theme configuration interface that accepts any compatible structure
 * This avoids type conflicts between different versions of payload-types
 */
interface GenericThemeConfiguration {
  theme?: string | null
  colorMode?: string | null
  allowColorModeToggle?: boolean | null
  borderRadius?: string | null
  fontScale?: string | null
  spacing?: string | null
  animationLevel?: string | null
  customCSS?: string | null
  lightMode?: {
    primary?: string | null
    secondary?: string | null
    accent?: string | null
    neutral?: string | null
    success?: string | null
    warning?: string | null
    error?: string | null
    info?: string | null
  } | null
  darkMode?: {
    primary?: string | null
    secondary?: string | null
    accent?: string | null
    neutral?: string | null
    success?: string | null
    warning?: string | null
    error?: string | null
    info?: string | null
  } | null
  typography?: ThemeTypographyOverride | null
  fontSelections?: string[] | null
  typographyOverridden?: boolean | null
  visualEffects?: {
    effectStyle?: string | null
    shadowIntensity?: string | null
    backdropBlur?: string | null
    borderStyle?: string | null
    borderWidth?: string | null
    glassOpacity?: number | null
  } | null
  componentStyles?: {
    buttonVariant?: string | null
    buttonSize?: string | null
    cardStyle?: string | null
    cardHoverEffect?: string | null
    imageStyle?: string | null
    iconSet?: string | null
    navbarStyle?: string | null
    footerStyle?: string | null
    linkStyle?: string | null
    enableScrollReveal?: boolean | null
    enableHoverAnimations?: boolean | null
  } | null
}

const BORDER_RADIUS_VALUES = ['none', 'small', 'medium', 'large', 'xl'] as const
const LEGACY_BORDER_RADIUS_ALIASES: Record<string, (typeof BORDER_RADIUS_VALUES)[number]> = {
  full: 'xl',
}
const FONT_SCALE_VALUES = ['small', 'medium', 'large'] as const
const SPACING_VALUES = ['compact', 'medium', 'spacious'] as const
// Earlier versions stored the roomiest spacing option as 'comfortable'.
const LEGACY_SPACING_ALIASES: Record<string, (typeof SPACING_VALUES)[number]> = {
  comfortable: 'spacious',
}
const ANIMATION_LEVEL_VALUES = ['none', 'reduced', 'medium', 'high'] as const
const LEGACY_ANIMATION_ALIASES: Record<string, (typeof ANIMATION_LEVEL_VALUES)[number]> = {
  full: 'high',
}
const MODE_VALUES = ['auto', 'light', 'dark'] as const

type BorderRadiusOption = (typeof BORDER_RADIUS_VALUES)[number]
type FontScaleOption = (typeof FONT_SCALE_VALUES)[number]
type SpacingOption = (typeof SPACING_VALUES)[number]
type AnimationLevelOption = (typeof ANIMATION_LEVEL_VALUES)[number]

type ThemeModeOption = (typeof MODE_VALUES)[number]

type ThemeColorConfiguration = NonNullable<GenericThemeConfiguration['lightMode']>

const DEFAULT_THEME_NAME: ThemeDefaults = 'cool'
const DEFAULT_THEME_PRESET = allThemePresets.find((preset) => preset.name === DEFAULT_THEME_NAME)

export interface ResolvedVisualEffects {
  effectStyle?: string | null
  shadowIntensity?: string | null
  backdropBlur?: string | null
  borderStyle?: string | null
  borderWidth?: string | null
  glassOpacity?: number | null
}

export interface ResolvedComponentStyles {
  buttonVariant?: string | null
  buttonSize?: string | null
  cardStyle?: string | null
  cardHoverEffect?: string | null
  imageStyle?: string | null
  iconSet?: string | null
  navbarStyle?: string | null
  footerStyle?: string | null
  linkStyle?: string | null
  enableScrollReveal?: boolean | null
  enableHoverAnimations?: boolean | null
}

export interface ResolvedThemeConfiguration {
  theme: ThemeDefaults
  colorMode: Mode
  allowColorModeToggle: boolean
  borderRadius: BorderRadiusOption
  fontScale: FontScaleOption
  spacing: SpacingOption
  animationLevel: AnimationLevelOption
  customCSS: string | null
  lightMode?: ThemeColorConfiguration
  darkMode?: ThemeColorConfiguration
  typography: ThemeTypographyPreset | null
  /**
   * The body / heading font values picked in the admin ('Inter', 'Lora' …),
   * kept so the font files can be requested (see `ServerThemeInjector`).
   */
  fontSelections?: string[]
  /**
   * Catalog fonts the site renders with — the body and heading font, whether a
   * preset or the editor chose them. This is what `ServerThemeInjector` loads.
   */
  fontsInUse?: string[]
  /**
   * True when the editor picked something in Typography (a font, size, line
   * height, heading weight or tracking) instead of "Use theme preset". Base
   * typography rules are only emitted then, so untouched sites render as before.
   */
  typographyOverridden?: boolean
  visualEffects?: ResolvedVisualEffects | null
  componentStyles?: ResolvedComponentStyles | null
  /** Inputs of the derived design tokens (type and space scales, elevation, motion). */
  designSystem?: DesignSystemInput
  /** Uploaded font faces, already checked for safe CSS. */
  customFonts?: CustomFont[]
}

export const DEFAULT_THEME_CONFIGURATION: ResolvedThemeConfiguration = {
  theme: DEFAULT_THEME_NAME,
  colorMode: 'auto',
  allowColorModeToggle: true,
  borderRadius: 'medium',
  fontScale: 'medium',
  spacing: 'medium',
  animationLevel: 'medium',
  customCSS: null,
  lightMode: DEFAULT_THEME_PRESET?.lightMode,
  darkMode: DEFAULT_THEME_PRESET?.darkMode,
  typography: DEFAULT_THEME_PRESET?.typography ?? null,
}

function resolveBorderRadius(value: unknown): BorderRadiusOption {
  if (typeof value === 'string') {
    if (BORDER_RADIUS_VALUES.includes(value as BorderRadiusOption)) {
      return value as BorderRadiusOption
    }

    const legacyMatch = LEGACY_BORDER_RADIUS_ALIASES[value]
    if (legacyMatch) {
      return legacyMatch
    }
  }

  return DEFAULT_THEME_CONFIGURATION.borderRadius
}

function isFontScale(value: unknown): value is FontScaleOption {
  return typeof value === 'string' && FONT_SCALE_VALUES.includes(value as FontScaleOption)
}

function isSpacing(value: unknown): value is SpacingOption {
  return typeof value === 'string' && SPACING_VALUES.includes(value as SpacingOption)
}

function resolveAnimationLevel(value: unknown): AnimationLevelOption {
  if (typeof value === 'string') {
    if (ANIMATION_LEVEL_VALUES.includes(value as AnimationLevelOption)) {
      return value as AnimationLevelOption
    }

    const legacyMatch = LEGACY_ANIMATION_ALIASES[value]
    if (legacyMatch) {
      return legacyMatch
    }
  }

  return DEFAULT_THEME_CONFIGURATION.animationLevel
}

function isMode(value: unknown): value is ThemeModeOption {
  return typeof value === 'string' && MODE_VALUES.includes(value as ThemeModeOption)
}

export function resolveThemeConfiguration(
  themeConfiguration?: unknown,
): ResolvedThemeConfiguration {
  // Accept `unknown` so callers don't need to cast from app-specific payload-types
  const cfg =
    themeConfiguration !== null &&
    typeof themeConfiguration === 'object' &&
    !Array.isArray(themeConfiguration)
      ? (themeConfiguration as GenericThemeConfiguration)
      : null

  if (!cfg) {
    return DEFAULT_THEME_CONFIGURATION
  }

  const {
    theme,
    colorMode,
    allowColorModeToggle,
    borderRadius,
    fontScale,
    spacing,
    animationLevel,
    customCSS,
    lightMode,
    darkMode,
    typography,
    visualEffects,
    componentStyles,
  } = cfg

  const resolvedTheme =
    typeof theme === 'string' && themeIsValid(theme)
      ? (theme as ThemeDefaults)
      : DEFAULT_THEME_CONFIGURATION.theme
  const resolvedMode = isMode(colorMode)
    ? (colorMode as Mode)
    : DEFAULT_THEME_CONFIGURATION.colorMode
  const resolvedBorderRadius = resolveBorderRadius(borderRadius)
  const resolvedFontScale = isFontScale(fontScale)
    ? fontScale
    : DEFAULT_THEME_CONFIGURATION.fontScale
  const resolvedSpacing = isSpacing(spacing)
    ? spacing
    : (typeof spacing === 'string' && LEGACY_SPACING_ALIASES[spacing]) ||
      DEFAULT_THEME_CONFIGURATION.spacing
  const resolvedAnimationLevel = resolveAnimationLevel(animationLevel)
  const resolvedAllowToggle =
    typeof allowColorModeToggle === 'boolean'
      ? allowColorModeToggle
      : DEFAULT_THEME_CONFIGURATION.allowColorModeToggle
  const resolvedCustomCSS = typeof customCSS === 'string' ? customCSS : null
  const preset = allThemePresets.find((candidate) => candidate.name === resolvedTheme)
  const baseLightMode = preset?.lightMode ?? DEFAULT_THEME_CONFIGURATION.lightMode
  const baseDarkMode = preset?.darkMode ?? DEFAULT_THEME_CONFIGURATION.darkMode
  const resolvedLightMode = mergeColorModes(baseLightMode, lightMode)
  const resolvedDarkMode = mergeColorModes(baseDarkMode, darkMode)
  // Accept an already-resolved configuration too (callers often resolve once and
  // pass the result to several helpers): its typography is final, keep it as is.
  const typographyIsResolved =
    typography !== null &&
    typeof typography === 'object' &&
    typeof (typography as { fontFamily?: unknown }).fontFamily === 'string'
  const resolvedTypography = typographyIsResolved
    ? (typography as unknown as ThemeTypographyPreset)
    : (mergeTypography(preset?.typography, typography) ?? preset?.typography ?? null)
  const isSet = (value: unknown) => typeof value === 'string' && value !== '' && value !== 'preset'
  const typographyOverridden = typographyIsResolved
    ? cfg.typographyOverridden === true
    : Boolean(
        typography &&
          [
            typography.bodyFont,
            typography.headingFont,
            typography.baseFontSize,
            typography.lineHeight,
            typography.headingWeight,
            typography.letterSpacing,
          ].some(isSet),
      )
  const fontSelections = typographyIsResolved
    ? (cfg.fontSelections ?? [])
    : [typography?.bodyFont, typography?.headingFont].filter(
        (value): value is string =>
          typeof value === 'string' && value !== 'preset' && value !== 'custom',
      )

  // Every stack names its family, so the font renders without the site
  // defining a `--font-*` variable (see `normalizeFontStack`).
  const typographyWithFonts: ThemeTypographyPreset | null = resolvedTypography
    ? {
        ...resolvedTypography,
        fontFamily:
          normalizeFontStack(resolvedTypography.fontFamily) ?? resolvedTypography.fontFamily,
        headingFamily:
          normalizeFontStack(resolvedTypography.headingFamily) ?? resolvedTypography.headingFamily,
      }
    : null
  // The face each stack renders with: its first catalog font, not its fallbacks.
  const fontsInUse = [
    ...new Set(
      [typographyWithFonts?.fontFamily, typographyWithFonts?.headingFamily]
        .map((stack) => catalogFontsInStack(stack)[0])
        .filter((value): value is string => Boolean(value)),
    ),
  ]

  // Pass visualEffects and componentStyles through as-is (no normalization needed)
  const resolvedVisualEffects = visualEffects ?? null
  const resolvedComponentStyles = componentStyles ?? null

  const loose = cfg as unknown as {
    containerWidth?: string | null
    typography?: {
      typeScale?: string | null
      measure?: string | null
      textWrap?: boolean | null
      tabularNumbers?: boolean | null
    } | null
    designSystem?: DesignSystemInput
  }
  const designSystem: DesignSystemInput = loose.designSystem ?? {
    typeScale: loose.typography?.typeScale ?? null,
    measure: loose.typography?.measure ?? null,
    textWrap: loose.typography?.textWrap ?? null,
    tabularNumbers: loose.typography?.tabularNumbers ?? null,
    containerWidth: loose.containerWidth ?? null,
    baseFontPx: toPx(typographyWithFonts?.baseFontSize),
    spacing: resolvedSpacing,
    shadowIntensity:
      (resolvedVisualEffects as ResolvedVisualEffects | null)?.shadowIntensity ?? null,
    animationLevel: resolvedAnimationLevel,
  }

  return {
    theme: resolvedTheme,
    colorMode: resolvedMode,
    allowColorModeToggle: resolvedAllowToggle,
    borderRadius: resolvedBorderRadius,
    fontScale: resolvedFontScale,
    spacing: resolvedSpacing,
    animationLevel: resolvedAnimationLevel,
    customCSS: resolvedCustomCSS,
    lightMode: resolvedLightMode,
    darkMode: resolvedDarkMode,
    typography: typographyWithFonts,
    fontSelections,
    fontsInUse,
    typographyOverridden,
    visualEffects: resolvedVisualEffects,
    componentStyles: resolvedComponentStyles,
    designSystem,
    customFonts: resolveCustomFonts(
      (cfg as unknown as { customFonts?: unknown; typography?: { customFonts?: unknown } | null })
        .customFonts ??
        (cfg as unknown as { typography?: { customFonts?: unknown } | null }).typography
          ?.customFonts,
    ),
  }
}

function mergeColorModes(
  base?: ThemeColorConfiguration,
  overrides?: GenericThemeConfiguration['lightMode'],
): ThemeColorConfiguration | undefined {
  const merged: Record<string, string> = {}

  if (base) {
    Object.entries(base).forEach(([key, value]) => {
      if (typeof value === 'string' && value.trim().length > 0) {
        merged[key] = value
      }
    })
  }

  if (overrides) {
    Object.entries(overrides).forEach(([key, value]) => {
      if (typeof value === 'string' && value.trim().length > 0) {
        merged[key] = value
      } else if (value === null) {
        delete merged[key]
      }
    })
  }

  return Object.keys(merged).length > 0 ? (merged as ThemeColorConfiguration) : undefined
}

function mergeTypography(
  base?: ThemeTypographyPreset | null,
  overrides?: ThemeTypographyOverride | null,
): ThemeTypographyPreset | null {
  if (!base && !overrides) {
    return base ?? null
  }

  const result: ThemeTypographyPreset = {
    fontFamily: base?.fontFamily ?? fontFamilyFor('Inter')!,
    headingFamily: base?.headingFamily ?? fontFamilyFor('Outfit')!,
    baseFontSize: toFontSizeCss(base?.baseFontSize) ?? '16px',
    lineHeight: base?.lineHeight ?? '1.6',
    headingWeight: base?.headingWeight,
    headingLetterSpacing: base?.headingLetterSpacing,
    headingTransform: base?.headingTransform,
    fontWeights: { ...(base?.fontWeights ?? {}) },
    letterSpacing: { ...(base?.letterSpacing ?? {}) },
  }

  if (overrides) {
    const resolvedBodyFont = resolveFontSelection(
      overrides.bodyFont,
      overrides.bodyFontCustom,
      base?.fontFamily,
    )
    if (resolvedBodyFont) {
      result.fontFamily = resolvedBodyFont
    }

    const resolvedHeadingFont = resolveFontSelection(
      overrides.headingFont,
      overrides.headingFontCustom,
      base?.headingFamily,
    )
    if (resolvedHeadingFont) {
      result.headingFamily = resolvedHeadingFont
    }

    const baseFontSize = toFontSizeCss(overrides.baseFontSize)
    if (baseFontSize) {
      result.baseFontSize = baseFontSize
    }

    if (overrides.lineHeight && overrides.lineHeight !== 'preset') {
      result.lineHeight = overrides.lineHeight
    }

    if (overrides.headingWeight && overrides.headingWeight !== 'preset') {
      result.headingWeight = overrides.headingWeight
    }

    const tracking = overrides.letterSpacing
      ? LETTER_SPACING_TO_CSS[overrides.letterSpacing]
      : undefined
    if (tracking !== undefined) {
      result.headingLetterSpacing = tracking
      result.headingTransform = overrides.letterSpacing === 'wider' ? 'uppercase' : 'none'
    }
  }

  return result
}

function resolveFontSelection(
  selection?: string | null,
  custom?: string | null,
  fallback?: string | null,
): string | null {
  if (!selection || selection === 'preset') {
    return fallback ?? null
  }

  if (selection === 'custom') {
    const trimmed = custom?.trim()
    return trimmed && trimmed.length > 0 ? trimmed : (fallback ?? null)
  }

  return getFontCatalogEntry(selection)?.fontFamily ?? fallback ?? null
}
