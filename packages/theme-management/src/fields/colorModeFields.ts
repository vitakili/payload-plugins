import type { Field } from 'payload'
import { validateCssValue } from '../utils/cssSafety.js'

const themeColorPickerComponentPath =
  '@kilivi/payloadcms-theme-management/fields/ThemeColorPickerField'

type LocalizedText = Record<string, string>

const colorFieldKeys = [
  'background',
  'foreground',
  'primary',
  'primaryForeground',
  'card',
  'cardForeground',
  'popover',
  'popoverForeground',
  'secondary',
  'secondaryForeground',
  'muted',
  'mutedForeground',
  'accent',
  'accentForeground',
  'destructive',
  'destructiveForeground',
  'border',
  'input',
  'ring',
  'gradientFrom',
  'gradientVia',
  'gradientTo',
] as const

type ColorToken = (typeof colorFieldKeys)[number]

interface ColorFieldDefinition {
  name: ColorToken
  label: LocalizedText
  description: LocalizedText
}

type ColorPalette = Record<ColorToken, string>

const colorFieldDefinitions: ColorFieldDefinition[] = [
  {
    name: 'background',
    label: { en: 'Background', cs: 'Pozadí' },
    description: { en: 'Main background color', cs: 'Hlavní barva pozadí' },
  },
  {
    name: 'foreground',
    label: { en: 'Foreground', cs: 'Popředí' },
    description: { en: 'Main text color', cs: 'Hlavní barva textu' },
  },
  {
    name: 'primary',
    label: { en: 'Primary', cs: 'Primární' },
    description: {
      en: 'Primary brand color for buttons, links',
      cs: 'Primární barva značky pro tlačítka, odkazy',
    },
  },
  {
    name: 'primaryForeground',
    label: { en: 'Primary Foreground', cs: 'Primární popředí' },
    description: {
      en: 'Text color on primary background',
      cs: 'Barva textu na primárním pozadí',
    },
  },
  {
    name: 'card',
    label: { en: 'Card', cs: 'Karta' },
    description: { en: 'Card background color', cs: 'Barva pozadí karty' },
  },
  {
    name: 'cardForeground',
    label: { en: 'Card Foreground', cs: 'Karta popředí' },
    description: {
      en: 'Text color on card background',
      cs: 'Barva textu na pozadí karty',
    },
  },
  {
    name: 'popover',
    label: { en: 'Popover', cs: 'Popover' },
    description: { en: 'Popover background color', cs: 'Barva pozadí popoveru' },
  },
  {
    name: 'popoverForeground',
    label: { en: 'Popover Foreground', cs: 'Popover popředí' },
    description: {
      en: 'Text color on popover background',
      cs: 'Barva textu na pozadí popoveru',
    },
  },
  {
    name: 'secondary',
    label: { en: 'Secondary', cs: 'Sekundární' },
    description: { en: 'Secondary UI elements', cs: 'Sekundární UI prvky' },
  },
  {
    name: 'secondaryForeground',
    label: { en: 'Secondary Foreground', cs: 'Sekundární popředí' },
    description: {
      en: 'Text color on secondary background',
      cs: 'Barva textu na sekundárním pozadí',
    },
  },
  {
    name: 'muted',
    label: { en: 'Muted', cs: 'Ztlumený' },
    description: { en: 'Muted backgrounds', cs: 'Ztlumená pozadí' },
  },
  {
    name: 'mutedForeground',
    label: { en: 'Muted Foreground', cs: 'Ztlumené popředí' },
    description: { en: 'Muted text color', cs: 'Ztlumená barva textu' },
  },
  {
    name: 'accent',
    label: { en: 'Accent', cs: 'Akcent' },
    description: { en: 'Accent color for highlights', cs: 'Akcentová barva pro zvýraznění' },
  },
  {
    name: 'accentForeground',
    label: { en: 'Accent Foreground', cs: 'Akcent popředí' },
    description: {
      en: 'Text color on accent background',
      cs: 'Barva textu na akcentovém pozadí',
    },
  },
  {
    name: 'destructive',
    label: { en: 'Destructive', cs: 'Destruktivní' },
    description: { en: 'Error and destructive actions', cs: 'Chyby a destruktivní akce' },
  },
  {
    name: 'destructiveForeground',
    label: { en: 'Destructive Foreground', cs: 'Destruktivní popředí' },
    description: {
      en: 'Text color on destructive background',
      cs: 'Barva textu na destruktivním pozadí',
    },
  },
  {
    name: 'border',
    label: { en: 'Border', cs: 'Okraj' },
    description: { en: 'Border color', cs: 'Barva okraje' },
  },
  {
    name: 'input',
    label: { en: 'Input', cs: 'Vstup' },
    description: { en: 'Input border color', cs: 'Barva okraje vstupů' },
  },
  {
    name: 'ring',
    label: { en: 'Ring', cs: 'Prstenec' },
    description: { en: 'Focus ring color', cs: 'Barva focus prstence' },
  },
  {
    name: 'gradientFrom',
    label: { en: 'Gradient · From', cs: 'Gradient · Od' },
    description: {
      en: 'Start colour of the brand gradient (--gradient-from)',
      cs: 'Počáteční barva brandového gradientu (--gradient-from)',
    },
  },
  {
    name: 'gradientVia',
    label: { en: 'Gradient · Via', cs: 'Gradient · Přes' },
    description: {
      en: 'Optional middle colour of the brand gradient (--gradient-via)',
      cs: 'Volitelná prostřední barva gradientu (--gradient-via)',
    },
  },
  {
    name: 'gradientTo',
    label: { en: 'Gradient · To', cs: 'Gradient · Do' },
    description: {
      en: 'End colour of the brand gradient (--gradient-to)',
      cs: 'Koncová barva brandového gradientu (--gradient-to)',
    },
  },
]

// Light Mode Default Colors (Shadcn UI inspired defaults)
export const lightModeDefaults: ColorPalette = {
  background: '#ffffff',
  foreground: '#0a0a0a',
  card: '#ffffff',
  cardForeground: '#0a0a0a',
  popover: '#ffffff',
  popoverForeground: '#0a0a0a',
  primary: '#9372f7',
  primaryForeground: '#fafafa',
  secondary: '#f4f4f5',
  secondaryForeground: '#18181b',
  muted: '#f4f4f5',
  mutedForeground: '#71717a',
  accent: '#f4f4f5',
  accentForeground: '#18181b',
  destructive: '#ef4444',
  destructiveForeground: '#fafafa',
  border: '#e4e4e7',
  input: '#e4e4e7',
  ring: '#18181b',
  gradientFrom: '#9372f7',
  gradientVia: '#7c6ff0',
  gradientTo: '#22d3ee',
}

// Dark Mode Default Colors (Shadcn UI inspired defaults)
export const darkModeDefaults: ColorPalette = {
  background: '#0a0a0a',
  foreground: '#fafafa',
  card: '#09090b',
  cardForeground: '#fafafa',
  popover: '#09090b',
  popoverForeground: '#fafafa',
  primary: '#9372f7',
  primaryForeground: '#09090b',
  secondary: '#27272a',
  secondaryForeground: '#fafafa',
  muted: '#27272a',
  mutedForeground: '#a1a1aa',
  accent: '#27272a',
  accentForeground: '#fafafa',
  destructive: '#7f1d1d',
  destructiveForeground: '#fafafa',
  border: '#27272a',
  input: '#27272a',
  ring: '#d4d4d8',
  gradientFrom: '#9372f7',
  gradientVia: '#7c6ff0',
  gradientTo: '#22d3ee',
}

/**
 * Optional since 2.6: left empty, each is derived from the palette in OKLCH
 * (see utils/colorTokens.ts), so existing themes get them without a save.
 */
const extraColorFieldDefinitions: Array<{ name: string; label: LocalizedText; description: LocalizedText }> = [
  {
    name: 'success',
    label: { en: 'Success', cs: 'Úspěch' },
    description: {
      en: 'Confirmations ("Saved", "Booked"). Empty: a green that suits the palette.',
      cs: 'Potvrzení („Uloženo“, „Zarezervováno“). Prázdné: zelená laděná k paletě.',
    },
  },
  {
    name: 'successForeground',
    label: { en: 'Text on success', cs: 'Text na úspěchu' },
    description: { en: 'Empty: black or white, whichever reads better.', cs: 'Prázdné: černá nebo bílá podle čitelnosti.' },
  },
  {
    name: 'warning',
    label: { en: 'Warning', cs: 'Upozornění' },
    description: {
      en: 'Notices that need attention. Empty: an amber that suits the palette.',
      cs: 'Upozornění, která chtějí pozornost. Prázdné: jantarová laděná k paletě.',
    },
  },
  {
    name: 'warningForeground',
    label: { en: 'Text on warning', cs: 'Text na upozornění' },
    description: { en: 'Empty: black or white, whichever reads better.', cs: 'Prázdné: černá nebo bílá podle čitelnosti.' },
  },
  {
    name: 'info',
    label: { en: 'Information', cs: 'Informace' },
    description: { en: 'Neutral notices and tips. Empty: a calm blue.', cs: 'Neutrální oznámení a tipy. Prázdné: klidná modrá.' },
  },
  {
    name: 'infoForeground',
    label: { en: 'Text on information', cs: 'Text na informaci' },
    description: { en: 'Empty: black or white, whichever reads better.', cs: 'Prázdné: černá nebo bílá podle čitelnosti.' },
  },
  ...[1, 2, 3, 4, 5].map((i) => ({
    name: `chart${i}`,
    label: { en: `Chart colour ${i}`, cs: `Barva grafu ${i}` },
    description:
      i === 1
        ? {
            en: 'Series colours for charts. Empty: your brand colour, then four hues spread evenly at the same lightness.',
            cs: 'Barvy řad v grafech. Prázdné: barva značky a čtyři rovnoměrně rozložené odstíny stejné světlosti.',
          }
        : { en: 'Empty: derived from the palette.', cs: 'Prázdné: odvozeno z palety.' },
  })),
]

function createColorFields(defaults: ColorPalette): Field[] {
  return [...createBaseColorFields(defaults), ...createExtraColorFields()]
}

function createExtraColorFields(): Field[] {
  return extraColorFieldDefinitions.map(({ name, label, description }) => ({
    name,
    type: 'text',
    label,
    validate: validateCssValue,
    admin: {
      components: { Field: themeColorPickerComponentPath },
      description,
    },
  }))
}

// No default for the gradient stops: empty, the site's --gradient-brand runs
// from the primary to the accent colour. The old defaults (violet → cyan) put
// the same gradient on every new site, whatever its brand.
const NO_DEFAULT: ReadonlySet<string> = new Set(['gradientFrom', 'gradientVia', 'gradientTo'])

function createBaseColorFields(defaults: ColorPalette): Field[] {
  return colorFieldDefinitions.map(({ name, label, description }) => ({
    name,
    type: 'text',
    label,
    defaultValue: NO_DEFAULT.has(name) ? undefined : defaults[name],
    validate: validateCssValue,
    admin: {
      components: {
        Field: themeColorPickerComponentPath,
      },
      description,
    },
  }))
}

export const lightModeField: Field = {
  type: 'collapsible',
  label: {
    en: 'Light Mode Colors',
    cs: 'Barvy světlého režimu',
  },
  admin: {
    initCollapsed: true,
    description: {
      en: 'Configure colors for light mode',
      cs: 'Nakonfigurujte barvy pro světlý režim',
    },
  },
  fields: [
    {
      name: 'lightMode',
      type: 'group',
      fields: createColorFields(lightModeDefaults),
    },
  ],
}

export const darkModeField: Field = {
  type: 'collapsible',
  label: {
    en: 'Dark Mode Colors',
    cs: 'Barvy tmavého režimu',
  },
  admin: {
    initCollapsed: true,
    description: {
      en: 'Configure colors for dark mode',
      cs: 'Nakonfigurujte barvy pro tmavý režim',
    },
  },
  fields: [
    {
      name: 'darkMode',
      type: 'group',
      fields: createColorFields(darkModeDefaults),
    },
  ],
}
