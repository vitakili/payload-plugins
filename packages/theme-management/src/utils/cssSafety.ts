/**
 * Guards for editor-supplied values that end up inside a `<style>` element.
 *
 * Colours, font stacks and custom CSS are written by editors (in a multi-tenant
 * app: by customers) and rendered into the site's `<head>`. Without these
 * guards a value such as `red}</style><script>…` closes the style element and
 * runs a script on the site — past any "custom code" permission the app has.
 */

/**
 * Makes CSS text safe to embed in a `<style>` element: `<` becomes the CSS
 * escape `\3c `, so `</style>` can no longer end the element. CSS itself has no
 * use for a bare `<`; inside a string (`content: "<"`) the escape renders the
 * same character, so valid stylesheets keep their meaning.
 */
export function escapeStyleText(css: string): string {
  return css.includes('<') ? css.replace(/</g, '\\3c ') : css
}

/**
 * Characters that let a single value leave its declaration: end it (`;`), open
 * or close a block (`{` `}`), start a tag (`<` `>`), escape (`\`) or open a
 * comment. A colour (`#1d4ed8`, `oklch(0.6 0.2 250)`, `hsl(220 80% 50% / .5)`,
 * `var(--brand)`) or a font stack (`"IBM Plex Sans", sans-serif`) never needs them.
 */
const UNSAFE_VALUE = /[<>{};\\]|\/\*|\*\//

/** True for an empty value or one that stays inside its CSS declaration. */
export function isSafeCssValue(value: unknown): boolean {
  if (value === null || value === undefined) return true
  if (typeof value !== 'string') return false
  return !UNSAFE_VALUE.test(value)
}

/** The trimmed value when it is safe and non-empty, otherwise `undefined`. */
export function safeCssValue(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed && isSafeCssValue(trimmed) ? trimmed : undefined
}

type ValidateOptions = { req?: { i18n?: { language?: string } } }

const INVALID_MESSAGE: Record<string, string> = {
  en: 'Use a plain colour or font value — the characters ; { } < > \\ and comments are not allowed.',
  cs: 'Zadejte jen barvu nebo písmo — znaky ; { } < > \\ a komentáře nejsou povolené.',
}

/** Payload `validate` for colour and font-stack text fields. */
export const validateCssValue = (value: unknown, options?: ValidateOptions): true | string => {
  if (isSafeCssValue(value)) return true
  const language = options?.req?.i18n?.language ?? 'en'
  return INVALID_MESSAGE[language] ?? INVALID_MESSAGE.en
}

/**
 * Compares two secrets without leaking, through timing, how much of the
 * guess was right. Plain JS so it also runs where `node:crypto` is absent.
 */
export function secretsMatch(provided: string | undefined, expected: string | undefined): boolean {
  if (!provided || !expected) return false
  let diff = provided.length ^ expected.length
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i % Math.max(provided.length, 1))
  }
  return diff === 0
}

/**
 * A value for a single-quoted CSS string, such as an attribute selector
 * (`[data-theme='…']`). Theme names come from editors' own JSON presets.
 */
export function cssStringContent(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/[\n\r\f]/g, ' ')
}
