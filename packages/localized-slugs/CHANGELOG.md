# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### 🐛 Fixes

- **A page saved with `_status: 'draft'` but without `draft: true` got no
  map on the document.** Payload writes the document itself in that case (and
  seeders do exactly this), but the hook took it for a draft save and updated
  only the version, so public reads had no `localizedSlugs`. The document and
  its latest version now each get the map of their own stored slugs, whatever
  kind of save it was.

## [1.2.0] - 2026-12-10

Planned as 2.0.0 and published as 1.2.0. It contains the breaking changes
listed below, so an app that depends on `^1.1.x` receives them on its next
install: follow *Upgrading* before reinstalling, or pin `1.1.9`.

The plugin now does the whole job. Every app using 1.x wrote its own localized
`slug` field, its own `fullPath` with the parent's path, its own uniqueness
check, a resync script, and its own copies of the hreflang / sitemap / switcher
path logic; none of that is needed any more.

### 🐛 Fixed

- **`generateFromTitle` flattened nested paths and ignored edited slugs.** It
  wrote `/${slugify(title)}` into `localizedSlugs`, so a page at
  `/pokoje/dvouluzkovy-pokoj` was mirrored as `/dvouluzkovy-pokoj` — and every
  hreflang tag, sitemap entry and language-switcher link built from the map
  pointed at a URL that does not exist. The map now always mirrors the stored
  `slug` / `fullPath`.
- **1 + N writes per save.** The hook called `payload.update` once per locale
  for a field that is not localized, each call creating a version and running
  every other `afterChange` hook of the app (revalidation, e-mails) again. It
  now writes once, through the database adapter, and only when the map changed.
- **Drafts were skipped**, so draft mode and live preview showed the previous
  paths. Draft saves now update the latest version.
- **Stale entries survived.** A locale with no slug left its old entry behind
  (a group update merges). Every locale is written, `null` where empty.
- Letters accent stripping cannot handle were dropped: `Łódź` → `odz`. They are
  transliterated (`lodz`, `strasse`, `aero`). Everything else slugifies exactly
  as before, so existing URLs do not move.
- The `./providers/*` export pointed at `.ts` files that are `.tsx`.

### ✨ Added

- **`slug`, `slugFromTitle` and `fullPath` fields**, added to a collection that
  does not define them: localized, generated per locale from the title,
  editor-overridable, nested under the `parent` (nested-docs), unique among
  siblings per locale and tenant, children re-saved when a path changes.
  `createSlugFields()` for placing them yourself.
- **`@kilivi/payloadcms-localized-slugs/server`**: `findByLocalizedPath`,
  `getAlternateLanguages` (Next.js `alternates.languages`), `getLocalizedPaths`,
  `localeSwitchHref`, `buildLocalizedHref`, `resyncLocalizedSlugs`.
- `locales` defaults to the config's `localization.locales`.
- Integration tests against a real Payload on SQLite and MongoDB (replica set).

### 💥 Breaking

- `generateFromTitle` no longer changes what `localizedSlugs` holds; it is the
  default of the plugin's own "generate from title" checkbox. A collection with
  its own slug field generates slugs with its own hooks, as before.
- `localizedSlugs.<locale>.fullPath` is always normalised: leading slash, no
  trailing slash, `/` for the home page. Previously it held whatever the field
  stored (`o-nas`, `''`).
- `generateLocalizedSlugs(page, fallback)` without `locales` no longer assumes
  `['en', 'cs']`; pass the locales.
- The hook no longer calls `payload.update`, so code that relied on a second
  `afterChange` round with `context.skipLocalizedSlugHook` will not see one.
  The flag is still honoured.
- Removed the 1.x guide files (their content described 1.x behaviour); the
  README covers 2.0.

### Upgrading

1. Bump the dependency. Collections with their own `slug` / `fullPath` keep
   them; nothing else is required.
2. Run `resyncLocalizedSlugs(payload, { collection, dryRun: true })` and then
   without `dryRun`, once per collection, to fix maps written by 1.x (with
   `generateFromTitle` they hold flat paths).
3. Optionally delete your own slug / fullPath fields and their hooks to let the
   plugin own them. The stored data has the same shape (localized text fields
   named `slug` and `fullPath`), so no migration is needed — but the plugin
   writes `fullPath` with a leading slash, and a home page as `/`.
4. Replace hand-written hreflang / switcher / path-lookup code with the
   `./server` and `./client` helpers.

**Postgres / SQLite:** an added `slugFromTitle` (and `slug` / `fullPath` if the
plugin adds them) needs a migration (`payload migrate:create`).

## [1.1.7] - 2026-09-08

### Reverted

- Reverted the brief `@kilivi-dev` npm scope rename - the package stays published as
  `@kilivi/payloadcms-localized-slugs`.

## [1.1.6] - 2026-09-08

### 🐛 Fixed

- **Slug no longer stale after the first save** - `afterChange` re-fetched the current
  locale's document via `findByID` without passing `req`, so the read could race the
  still-open transaction of the very save that triggered the hook and come back with
  the *previous* value. In practice this made `localizedSlugs` appear to populate
  correctly only on document creation, then stop reflecting further slug edits.
  The hook now reads the current locale directly from the already-saved `doc`
  (always accurate, no extra round-trip) and passes `req` through to the remaining
  `findByID`/`update` calls for other locales so they stay inside the same
  transaction.

## [1.1.0] - 2025-11-07

### ✨ New Features & Configuration API

#### Added

- **Simplified configuration API** - Match your exact requirements:
  ```typescript
  localizedSlugsPlugin({
    enabled: true,
    locales: ['cs', 'en'],
    defaultLocale: 'cs',
    collections: [
      {
        collection: 'pages',
        generateFromTitle: false,
        titleField: 'title',
        fullPathField: 'path',
      },
      { collection: 'categories' },
      { collection: 'products' },
    ],
    enableLogging: true,
  })
  ```
- **`generateFromTitle` option** - Generate slugs from title field when needed
  - Set `generateFromTitle: true` to auto-generate slugs from title
  - Set `generateFromTitle: false` to copy from existing slug/fullPath fields (default)
  - Works with both localized and non-localized title fields
- **`titleField` option** - Specify custom title field name (default: 'title')
- **Flexible collection configuration** - Mix string slugs with detailed configs

#### Changed

- Configuration now supports `enabled`, `locales`, `defaultLocale`, `collections`, and `enableLogging` at top level
- Collection config now properly typed for both simple strings and detailed objects
- Improved TypeScript types for better IDE autocomplete

#### Notes

- All existing 38 tests pass ✅
- Fully backward compatible with v1.0.0 multitenant fixes
- Works with both Payload CMS 3.58.0 and newer versions

## [1.0.0] - 2025-11-07

### 🎉 Major Release - Infinite Loop Fix & Multitenant Support

#### Breaking Changes

- **Hook now returns document instead of calling `req.payload.update()`**
  - This is the fix for infinite loops in multitenant environments
  - Payload CMS automatically persists the returned document
  - Old custom hooks relying on `req.payload.update()` need to be updated

#### Fixed

- **🔄 Infinite loop issue** - Hook was recursively calling itself in multitenant environments
  - Root cause: `afterChange` hook was calling `req.payload.update()`, which triggered another `afterChange`
  - Solution: Hook now only returns modified document, Payload handles persistence
- **🌍 Multitenant compatibility** - Full support for multitenant plugins
  - Added request context flag to prevent recursive hook execution
  - Works seamlessly with multitenant plugin order
  - Properly handles tenant-specific revalidations

- **📋 Empty `localizedSlugs` field** - Plugin now properly detects localized vs non-localized fields
  - Detects both localized and non-localized field types
  - Detailed logging for field detection debugging

#### Added

- **Localization detection** - Smart detection of field types (localized vs non-localized)
- **Request context flag** - Prevents recursive hook execution in multitenant environments
- **Comprehensive documentation**
  - `INTEGRATION_GUIDE.md` - Complete setup and best practices
  - `HOOK_INJECTION_GUIDE.md` - How to properly inject hooks in Payload CMS
  - `TROUBLESHOOTING.md` - Detailed troubleshooting guide
- **Enhanced logging** - Diagnostic logs for field detection and hook execution

#### Changed

- Hook internals refactored for safety and reliability
- Removed database update calls - uses Payload's automatic persistence instead

#### Improved

- Performance - No extra database calls
- Reliability - No race conditions in multitenant environments
- Debuggability - Detailed logs for troubleshooting

### Migration from Previous Versions

If upgrading from an earlier version:

1. Update: `pnpm update @kilivi/payloadcms-localized-slugs@latest`
2. Configuration stays the same
3. Plugin still works the same way for end users
4. If you have custom hooks, ensure they return documents instead of calling `req.payload.update()`

### Testing

✅ All 38 tests passing

- Hook correctly copies slug and fullPath values
- Handles localized and non-localized fields
- Prevents infinite loops
- Compatible with Payload CMS multitenant environments

---

## [0.1.0] - 2024-10-23

### Added

- Initial release of `@kilivi/payloadcms-localized-slugs`
- Multi-locale slug support (Czech, English, and extensible)
- Automatic slug generation from title fields
- Diacritic character mapping and normalization
- Full path generation for hierarchical content
- Configurable per-collection settings
- TypeScript support with full type safety
- Zero dependencies (Payload only)
- Comprehensive documentation and examples

### Features

- 🌐 Multi-locale slug management
- 🔤 Automatic title-to-slug conversion
- 🎯 Diacritic normalization
- 🔗 Hierarchical path generation
- ⚙️ Per-collection configuration
- ✅ Full type safety
