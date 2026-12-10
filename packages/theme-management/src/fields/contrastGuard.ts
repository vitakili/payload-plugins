import type { FieldHook } from 'payload'
import { findContrastFailures, type ContrastFailure } from '../utils/colorTokens.js'

export const CONTRAST_ACK_FIELD = 'acceptLowContrast'
/** `context` flag that skips the check for one write, e.g. an import run as a user. */
export const SKIP_CONTRAST_CHECK = 'skipContrastCheck'

const PAIR_NAMES: Record<string, { en: string; cs: string }> = {
  foreground: { en: 'body text', cs: 'běžný text' },
  cardForeground: { en: 'card text', cs: 'text na kartě' },
  mutedForeground: { en: 'secondary text', cs: 'vedlejší text' },
  primaryForeground: { en: 'primary button', cs: 'hlavní tlačítko' },
  secondaryForeground: { en: 'secondary button', cs: 'vedlejší tlačítko' },
  accentForeground: { en: 'highlighted item', cs: 'zvýrazněná položka' },
  destructiveForeground: { en: 'delete / error button', cs: 'tlačítko smazat / chyba' },
}

const key = (f: ContrastFailure) => `${f.mode}:${f.text}:${f.on}`

type Theme = {
  lightMode?: Record<string, string | null | undefined>
  darkMode?: Record<string, string | null | undefined>
} & Record<string, unknown>

/**
 * Stops a save that makes text *harder to read than it was* — a pair that
 * passed WCAG AA (4.5:1) and no longer does — unless the editor ticks
 * "Save even though…". Pairs that already failed before do not block, so a
 * site with an old low-contrast palette can still save unrelated changes.
 *
 * The audit above the checkbox already shows and fixes failures live; this is
 * the safety net for a save made without looking at it.
 */
export const checkNewContrastFailures: FieldHook = async ({ value, originalDoc, path, req, context }) => {
  const next = (value ?? {}) as Theme
  if (next[CONTRAST_ACK_FIELD] === true) return value
  // A safety net for people editing in the admin. Seeders, provisioning, jobs
  // and migrations write through the Local API without a user and are not
  // stopped: 2.6.0 refused a demo seed whose palette had a weak pair, and the
  // whole tenant failed to provision.
  if (!req?.user || context?.[SKIP_CONTRAST_CHECK]) return value

  const groupPath = Array.isArray(path) ? path : String(path ?? 'themeConfiguration').split('.')
  const previous = groupPath.reduce<unknown>(
    (acc, segment) =>
      acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[segment] : undefined,
    originalDoc,
  ) as Theme | undefined

  // Colours not in this request keep their saved value.
  const merged: Theme = {
    lightMode: { ...(previous?.lightMode ?? {}), ...(next.lightMode ?? {}) },
    darkMode: { ...(previous?.darkMode ?? {}), ...(next.darkMode ?? {}) },
  }
  const before = new Set(findContrastFailures(previous ?? {}).map(key))
  const introduced = findContrastFailures(merged).filter((f) => !before.has(key(f)))
  if (!introduced.length) return value

  const lang = req?.i18n?.language === 'cs' ? 'cs' : 'en'
  const modeName = (m: ContrastFailure['mode']) =>
    lang === 'cs'
      ? m === 'lightMode'
        ? 'světlý režim'
        : 'tmavý režim'
      : m === 'lightMode'
        ? 'light mode'
        : 'dark mode'
  const list = introduced
    .map((f) => `${PAIR_NAMES[f.text]?.[lang] ?? f.text} (${modeName(f.mode)}): ${f.ratio}:1`)
    .join(', ')
  const message =
    lang === 'cs'
      ? `Tato změna zhorší čitelnost pod 4,5:1 – ${list}. Použijte „Opravit“ v kontrole kontrastu, nebo zaškrtněte, že chcete uložit i tak.`
      : `This change drops readability below 4.5:1 – ${list}. Use "Fix" in the contrast check, or tick that you want to save anyway.`

  // Loaded only when needed: this module is part of the field config, which
  // tests and tooling import without a Payload runtime.
  const { ValidationError } = await import('payload')
  throw new ValidationError({
    errors: [{ message, path: [...groupPath, CONTRAST_ACK_FIELD].join('.') }],
  })
}
