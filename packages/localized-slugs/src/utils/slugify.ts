/**
 * The one slug function of the plugin. The field hooks, the localizedSlugs
 * mirror and `generateSlugFromTitle` all go through it, so a title produces the
 * same slug wherever it is turned into one.
 *
 * NFD decomposition strips the accents of most Latin letters (č → c, ü → u),
 * but a handful are separate letters rather than a base plus a mark and
 * survive it: "Łódź" used to come out as "odz". They are transliterated first.
 *
 * Otherwise the output is identical to 1.x on purpose: applications regenerate
 * slugs on every save, so any other change would move existing URLs.
 */
const TRANSLITERATIONS: Record<string, string> = {
  ł: 'l',
  Ł: 'l',
  đ: 'd',
  Đ: 'd',
  ð: 'd',
  Ð: 'd',
  ø: 'o',
  Ø: 'o',
  ß: 'ss',
  ẞ: 'ss',
  æ: 'ae',
  Æ: 'ae',
  œ: 'oe',
  Œ: 'oe',
  þ: 'th',
  Þ: 'th',
  ı: 'i',
  ħ: 'h',
  Ħ: 'h',
  ŀ: 'l',
  Ŀ: 'l',
}

export interface SlugifyOptions {
  /** Extra character replacements, applied before accents are stripped. */
  customReplacements?: Record<string, string>
  /** Longest slug to produce; cut at a word boundary when possible. */
  maxLength?: number
}

export function slugify(input: string, options: SlugifyOptions = {}): string {
  if (typeof input !== 'string') return ''
  const map = { ...TRANSLITERATIONS, ...(options.customReplacements ?? {}) }

  let out = Array.from(input)
    .map((char) => map[char] ?? char)
    .join('')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    // Exactly the 1.x rules, so a title keeps the slug it always had:
    // punctuation is dropped (not turned into a dash), whitespace becomes one.
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')

  if (options.maxLength && out.length > options.maxLength) {
    const cut = out.slice(0, options.maxLength)
    const lastDash = cut.lastIndexOf('-')
    out = (lastDash > options.maxLength / 2 ? cut.slice(0, lastDash) : cut).replace(/-+$/g, '')
  }

  return out
}

/**
 * Kept for compatibility: the second argument used to be the custom map.
 */
export function generateSlugFromTitle(
  title: string,
  customDiacriticsMap: Record<string, string> = {},
): string {
  return slugify(title, { customReplacements: customDiacriticsMap })
}

/** A slug as the plugin writes it: lowercase ASCII words joined by single dashes. */
export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
}
