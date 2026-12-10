# @kilivi/payloadcms-localized-slugs

Localized slugs and full paths for Payload CMS v3, working out of the box:

- **A slug per language, generated from that language's title.** `Dvoulůžkový pokoj` → `dvouluzkovy-pokoj`, `Double room` → `double-room`. An editor who types their own slug switches generation off for that language.
- **Nested paths.** A page under `/pokoje` lives at `/pokoje/dvouluzkovy-pokoj`, and its children follow when a parent is renamed.
- **Unique among siblings**, per language and per tenant (`cenik`, `cenik-2`).
- **One read for every language's URL.** Each document carries a `localizedSlugs` map — what a language switcher, `hreflang` tags and a sitemap need — kept up to date on every save, drafts included.
- **Helpers** for alternates, the switcher link, looking a page up by its path, and repairing old data.

Works with MongoDB and SQL adapters; the test suite runs against both.

## Install

```bash
pnpm add @kilivi/payloadcms-localized-slugs
```

```ts
// payload.config.ts
import { localizedSlugsPlugin } from '@kilivi/payloadcms-localized-slugs'

export default buildConfig({
  localization: { locales: ['cs', 'en'], defaultLocale: 'cs' },
  plugins: [
    localizedSlugsPlugin({
      collections: ['pages', 'posts'],
    }),
    // nested-docs (or any plugin adding a `parent` field) may come before or after
  ],
})
```

That is the whole setup. Locales come from `localization` unless you pass `locales`.

## What it adds to a collection

| Field | Localized | What it is |
|---|---|---|
| `slug` | yes | Generated from `title` in the language being saved. Sidebar. |
| `slugFromTitle` | yes | "Generate from title" checkbox, on by default. Unticked automatically when the editor types a different slug. |
| `fullPath` | yes | Parent's `fullPath` + own slug; `/` for a home slug. Read-only, computed on save. |
| `localizedSlugs` | no | `{ cs: { slug, fullPath }, en: { slug, fullPath } }`. Hidden. |

A collection that **already has** a `slug` or `fullPath` field keeps it: the plugin adds only what is missing (`addFields: 'auto'`) and mirrors whatever your fields store into `localizedSlugs`. Your own `fullPath` is taken as it is, nested part included.

### Options per collection

```ts
localizedSlugsPlugin({
  collections: [
    {
      collection: 'pages',
      titleField: 'title',      // what the slug is generated from
      slugField: 'slug',
      fullPathField: 'fullPath',
      generateFromTitle: true,  // default of the checkbox
      addFields: 'auto',        // true | false | 'auto'
      parentField: 'parent',    // used only if the collection has it at runtime; false = flat
      unique: true,             // among siblings, per locale and tenant
      tenantField: 'tenant',    // used only if the collection has it at runtime
      homeSlugs: ['home'],      // slugs whose path is `/`
      resaveChildren: true,     // re-save children when a path changes
    },
  ],
})
```

`parentField` and `tenantField` are checked against the final config at runtime, so it does not matter whether nested-docs or the multi-tenant plugin runs before or after this one.

If another plugin already re-saves children on every parent change (nested-docs does), you can set `resaveChildren: false` to avoid saving them twice. Leaving it on is harmless.

## Reading the paths

### Server (metadata, sitemap, routing)

```ts
import {
  findByLocalizedPath,
  getAlternateLanguages,
  getLocalizedPaths,
} from '@kilivi/payloadcms-localized-slugs/server'

// app/[locale]/[...slug]/page.tsx
const page = await findByLocalizedPath(payload, {
  collection: 'pages',
  path: `/${slug.join('/')}`,       // '/pokoje/dvouluzkovy-pokoj', '/' for home
  locale,
  where: { tenant: { equals: tenantId } },
  draft: isDraftMode,
})

export const generateMetadata = async () => ({
  alternates: {
    languages: getAlternateLanguages(page, {
      locales: ['cs', 'en'],
      defaultLocale: 'cs',
      baseUrl: 'https://example.cz',
    }),
    // → { cs: 'https://example.cz/cs/pokoje/…', en: 'https://example.cz/en/rooms/…', 'x-default': … }
  },
})

getLocalizedPaths(page, ['cs', 'en']) // { cs: '/pokoje/…', en: '/rooms/…' }
```

`findByLocalizedPath` matches a `fullPath` stored with or without the leading slash, so it works on data written by older versions too. A locale whose path is unknown is left out of the alternates rather than guessed.

Every helper takes `prefixDefaultLocale: false` (with `defaultLocale`) for sites that serve the default language without a prefix.

### Client (language switcher)

```tsx
// layout
import { SlugProvider } from '@kilivi/payloadcms-localized-slugs/client'
<SlugProvider>{children}</SlugProvider>

// page
import { ClientSlugHandler } from '@kilivi/payloadcms-localized-slugs/client'
<ClientSlugHandler localizedSlugs={page.localizedSlugs} />

// switcher
import { localeSwitchHref, useSlugContext } from '@kilivi/payloadcms-localized-slugs/client'
const { state } = useSlugContext()
const href = localeSwitchHref({
  localizedSlugs: state.localizedSlugs,
  targetLocale: 'en',
  pathname,               // usePathname()
  locales: ['cs', 'en'],
})
```

On a route that is not a CMS document, `localeSwitchHref` keeps the path and swaps the locale prefix.

## How `localizedSlugs` is kept current

After each save, one `afterChange` hook reads the stored document (all locales), computes the map and writes it **once, through the database adapter** — and only if it changed. No second operation runs, so no other hook fires, no extra version is created and access is not consulted: it is derived data, not an edit. A failure is logged and never fails the save.

- A publish (or a collection without drafts) updates the document.
- A collection with versions also updates the latest version, so draft mode and live preview show the new paths. A draft save touches only the version.

## Repairing existing data

```ts
import { resyncLocalizedSlugs } from '@kilivi/payloadcms-localized-slugs/server'

const report = await resyncLocalizedSlugs(payload, { collection: 'pages', dryRun: true })
console.log(report.changed) // [{ id, before, after }]
await resyncLocalizedSlugs(payload, { collection: 'pages' })
```

It recomputes `localizedSlugs` from the stored `slug` / `fullPath` without saving documents. To recompute `fullPath` itself (for example after adding the plugin's field), re-save the documents.

## Building blocks

For collections that place the fields themselves:

```ts
import { createSlugFields } from '@kilivi/payloadcms-localized-slugs'

const { slug, fromTitle, fullPath } = createSlugFields({ titleField: 'name' })
fields: [{ type: 'row', fields: [slug, fromTitle] }, fullPath]
```

Also exported: `slugify`, `generateSlugFromTitle`, `computeLocalizedSlugs`, `writeLocalizedSlugs`, `normalizePath`, `buildLocalizedHref`, `localeSwitchHref`.

`slugify` keeps the 1.x output (so existing URLs do not move) and additionally transliterates letters accent stripping cannot: `Łódź` → `lodz`, `Straße` → `strasse`.

## Translations

Field labels ship in English and Czech. Add a language:

```ts
import { registerTranslations } from '@kilivi/payloadcms-localized-slugs'

registerTranslations({
  de: { fields: { slugLabel: 'Slug', slugFromTitleLabel: 'Aus dem Titel erzeugen', fullPathLabel: 'Adresse' } },
})
```

Call it before `buildConfig`, since labels are read when the plugin runs.

## Upgrading from 1.1.x

See [CHANGELOG.md](./CHANGELOG.md).

## License

MIT
