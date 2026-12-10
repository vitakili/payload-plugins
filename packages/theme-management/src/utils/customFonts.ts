import { cssStringContent } from './cssSafety.js'

/**
 * Fonts the editor uploads (a licensed brand face). Stored per row as family,
 * weight, style and the file's public URL, which a hook copies from the upload
 * on save, so reading the theme never needs to populate a relationship.
 */
export interface CustomFont {
  family: string
  url: string
  weight: string
  style: 'normal' | 'italic'
}

const SAFE_URL = /^(https?:\/\/|\/)[^\s'"()<>\;{}]+$/
const SAFE_FAMILY = /^[\p{L}\p{N} _-]{1,64}$/u
const SAFE_WEIGHT = /^[1-9]00( [1-9]00)?$/

export const isSafeFontFamily = (value: unknown): value is string =>
  typeof value === 'string' && SAFE_FAMILY.test(value.trim())

export const isSafeFontWeight = (value: unknown): value is string =>
  typeof value === 'string' && SAFE_WEIGHT.test(value.trim())

/** Keep only rows that can be written into CSS safely. */
export function resolveCustomFonts(raw: unknown): CustomFont[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((row) => {
    if (!row || typeof row !== 'object') return []
    const r = row as Record<string, unknown>
    const family = typeof r.family === 'string' ? r.family.trim() : ''
    const url = typeof r.url === 'string' ? r.url.trim() : ''
    if (!isSafeFontFamily(family) || !SAFE_URL.test(url)) return []
    return [
      {
        family,
        url,
        weight: isSafeFontWeight(r.weight) ? (r.weight as string).trim() : '400',
        style: r.style === 'italic' ? 'italic' : 'normal',
      },
    ]
  })
}

const FORMATS: Record<string, string> = {
  woff2: 'woff2',
  woff: 'woff',
  ttf: 'truetype',
  otf: 'opentype',
}

export function customFontFaceCSS(fonts: CustomFont[]): string {
  return fonts
    .map((f) => {
      const ext = f.url.split('?')[0].split('.').pop()?.toLowerCase() ?? ''
      const format = FORMATS[ext] ? ` format('${FORMATS[ext]}')` : ''
      return `@font-face {
  font-family: '${cssStringContent(f.family)}';
  src: url('${f.url}')${format};
  font-weight: ${f.weight};
  font-style: ${f.style};
  font-display: swap;
}`
    })
    .join('\n')
}
