import { describe, expect, it } from 'vitest'
import { computeLocalizedSlugs, localizedSlugsEqual } from '../../src/core/sync'
import {
  buildLocalizedHref,
  getAlternateLanguages,
  getLocalizedPaths,
  joinPath,
  localeSwitchHref,
  normalizePath,
} from '../../src/utils/paths'
import { generateSlugFromTitle, slugify } from '../../src/utils/slugify'

const opts = { locales: ['cs', 'en'], slugField: 'slug', fullPathField: 'fullPath', homeSlugs: ['home'] }

describe('slugify', () => {
  it('transliterates letters that NFD leaves alone', () => {
    expect(slugify('Łódź')).toBe('lodz')
    expect(slugify('Straße')).toBe('strasse')
    expect(slugify('Søren Ærø')).toBe('soren-aero')
  })

  it('keeps the 1.x output for everything else, so existing URLs stay put', () => {
    expect(slugify('Dvoulůžkový pokoj')).toBe('dvouluzkovy-pokoj')
    expect(slugify('Verze 2.0')).toBe('verze-20')
    expect(slugify('Hello & World!')).toBe('hello-world')
    expect(slugify('  -- O nás --  ')).toBe('o-nas')
    expect(generateSlugFromTitle('Ä', { Ä: 'ae' })).toBe('ae')
  })
})

describe('paths', () => {
  it('normalises every stored shape', () => {
    expect(normalizePath('o-nas')).toBe('/o-nas')
    expect(normalizePath('/o-nas/')).toBe('/o-nas')
    expect(normalizePath('')).toBe('/')
    expect(normalizePath(undefined)).toBeUndefined()
    expect(joinPath('/pokoje', 'double')).toBe('/pokoje/double')
    expect(joinPath('/', 'double')).toBe('/double')
  })

  it('builds hrefs with and without a prefix for the default locale', () => {
    expect(buildLocalizedHref('en', '/rooms')).toBe('/en/rooms')
    expect(buildLocalizedHref('en', '/')).toBe('/en')
    expect(buildLocalizedHref('cs', '/pokoje', { defaultLocale: 'cs', prefixDefaultLocale: false })).toBe(
      '/pokoje',
    )
  })

  it('reads localizedSlugs first and the document fields second', () => {
    const doc = {
      localizedSlugs: { cs: { slug: 'dvouluzkovy-pokoj', fullPath: '/pokoje/dvouluzkovy-pokoj' } },
      fullPath: { en: 'rooms/double-room' },
    }
    expect(getLocalizedPaths(doc, ['cs', 'en'])).toEqual({
      cs: '/pokoje/dvouluzkovy-pokoj',
      en: '/rooms/double-room',
    })
  })

  it('produces hreflang alternates with x-default', () => {
    const doc = {
      localizedSlugs: {
        cs: { slug: 'home', fullPath: '/' },
        en: { slug: 'home', fullPath: '/' },
      },
    }
    expect(
      getAlternateLanguages(doc, { locales: ['cs', 'en'], baseUrl: 'https://x.cz/', defaultLocale: 'cs' }),
    ).toEqual({ cs: 'https://x.cz/cs', en: 'https://x.cz/en', 'x-default': 'https://x.cz/cs' })
  })

  it('switches to the target locale path, or swaps the prefix when unknown', () => {
    const base = { locales: ['cs', 'en'], pathname: '/cs/pokoje/dvouluzkovy-pokoj' }
    expect(
      localeSwitchHref({ ...base, targetLocale: 'en', localizedSlugs: { en: '/rooms/double-room' } }),
    ).toBe('/en/rooms/double-room')
    expect(localeSwitchHref({ ...base, targetLocale: 'en', localizedSlugs: {} })).toBe(
      '/en/pokoje/dvouluzkovy-pokoj',
    )
  })
})

describe('computeLocalizedSlugs', () => {
  it('keeps the stored nested path and the edited slug (1.x flattened both)', () => {
    const source = {
      title: { cs: 'Dvoulůžkový pokoj', en: 'Double room' },
      slug: { cs: 'pokoj-pro-dva', en: 'double-room' },
      fullPath: { cs: '/pokoje/pokoj-pro-dva', en: 'rooms/double-room' },
    }
    expect(computeLocalizedSlugs(source, opts)).toEqual({
      cs: { slug: 'pokoj-pro-dva', fullPath: '/pokoje/pokoj-pro-dva' },
      en: { slug: 'double-room', fullPath: '/rooms/double-room' },
    })
  })

  it('lets the just-saved document win for its locale', () => {
    const source = { slug: { cs: 'stary', en: 'old' }, fullPath: { cs: '/stary', en: '/old' } }
    const current = { doc: { slug: 'novy', fullPath: '/novy' }, locale: 'cs' }
    expect(computeLocalizedSlugs(source, opts, current).cs).toEqual({ slug: 'novy', fullPath: '/novy' })
  })

  it('maps home to / and derives a missing fullPath from the slug', () => {
    const source = { slug: { cs: 'home', en: 'about' }, fullPath: { cs: '' } }
    expect(computeLocalizedSlugs(source, opts)).toEqual({
      cs: { slug: 'home', fullPath: '/' },
      en: { slug: 'about', fullPath: '/about' },
    })
  })

  it('writes nulls for a locale without a slug, so a stale entry is cleared', () => {
    const result = computeLocalizedSlugs({ slug: { cs: 'o-nas' } }, opts)
    expect(result.en).toEqual({ slug: null, fullPath: null })
    expect(localizedSlugsEqual({ en: { slug: 'old', fullPath: '/old' } }, result)).toBe(false)
    expect(localizedSlugsEqual(result, result)).toBe(true)
  })
})
