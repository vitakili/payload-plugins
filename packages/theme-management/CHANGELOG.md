# Changelog

## [Unreleased]

### 🐛 Fixes

- **Motion tokens no longer override Tailwind v4.** 2.6.0 emitted `--ease-out`
  and `--ease-in-out`, which Tailwind v4 defines in its default theme; set on
  `:root[data-theme]` they won, and every `ease-out` / `ease-in-out` utility on
  the site took the theme's curve. They are now `--motion-ease-out`,
  `--motion-ease-in-out` and `--motion-duration-fast/base/slow`. A test fails if
  a design token takes a name from Tailwind's default theme again.
- **The contrast check no longer stops seeders.** 2.6.0 refused any write that
  made a text pair drop below AA, including writes without a user — a demo seed
  whose palette had a weak pair failed, and with it the whole tenant's
  provisioning. The check now applies to saves by a signed-in user only (the
  admin); pass `context: { skipContrastCheck: true }` to skip it for one write.

## [2.6.0] - 2026-12-10

### 🎨 Colour, built in OKLCH

- **The palette generator keeps your brand colour exactly.** It rebuilt it at
  HSL lightness 50 %, so `#ffcc00` came back as mustard and a navy as a bright
  blue. It now works in OKLCH: the brand hex is the light primary byte for
  byte, greys carry its hue (*Pure grey* / *Hint of the brand* / *Tinted*),
  every text colour is moved in lightness only until it reaches 4.5:1, and dark
  mode keeps the brand where it is readable.
- **Stored hex is emitted unchanged.** It was converted to `hsl()` with whole
  numbers, which moved an exact brand colour by a shade.
- New optional colours: success, warning, information (+ text on them) and
  five chart colours. Left empty they are derived, so existing themes get them
  without a save. Sidebar tokens, 50–950 tonal scales and a tinted shadow
  colour are always emitted.
- tweakcn import keeps chart and status colours, and gamut-maps instead of
  clipping channels (which shifted the hue of vivid colours).
- The contrast check shows APCA (Lc) beside the WCAG ratio.
- The live preview simulates colour-vision deficiencies.
- **Saving a change that makes text unreadable asks first** (see README →
  *Design tokens*). Old palettes that already fail do not block.
- Gradient stops have no default any more: new sites get primary → accent
  instead of the same violet → cyan whatever the brand.

### 🔤 Type, space, elevation, motion

- Heading sizes as a modular, fluid scale (`--step-*`), with leading and
  tracking that tighten as text grows; line length for articles; balanced line
  breaks; aligned digits for prices and tables.
- **Your own fonts** (option `fontUploads: { collection }`): upload a licensed
  face, then use its name in a custom font stack.
- Spacing scale (`--space-*`), content width, elevation (`--elevation-*`, in
  the page's shadow colour) and motion tokens.
- Element rules only for explicit choices; untouched sites render as before.

### ✍️ Plainer admin

- Labels and descriptions say what a setting does on the site ("Top bar —
  the bar with your logo and menu"), not what it is in CSS ("Navbar visual
  style", "translate up", "viewport"). Sentence case throughout.
- Strong looks (frosted glass, soft relief, clay, gradient buttons, 3D tilt)
  say what they are for and that they date quickly; the link style explains
  WCAG 1.4.1. No stored value changed.
- Content width sits in one row with corner rounding and spacing.
- Field descriptions and inactive sub-tabs on this screen are raised from
  Payload's 2.8–2.9:1 grey to a step that passes AA (found with
  `impeccable detect` against a running admin).

### Database

New optional columns: the extra colours, `typography.typeScale`, `measure`,
`textWrap`, `tabularNumbers`, `containerWidth`; with `fontUploads` a
`customFonts` table. Mongo needs nothing; on Postgres/SQLite create a
migration.

## [2.5.0] - 2026-12-09

### 🔒 Security

- **Editor values can no longer run a script on the site.** Custom CSS, the 22 colour tokens and custom font stacks went unescaped into the `<style>` element in `<head>`, so `red}</style><script>…` ran on every page — past any "custom code" permission the app has. CSS is now escaped at every output (`ServerThemeInjector`, `ThemeFontFaces`; `ThemeLivePreviewSync` writes `textContent`), colour and font-stack fields reject `; { } < > \` and comments with a translated message, stored values that could leave their declaration are dropped, and theme names are quoted in selectors.
- **The revalidation endpoint is no longer open.** Without `cacheRevalidation.secret` anyone could flush the theme cache. It now accepts a signed-in user, or the secret in `x-theme-revalidate-secret` — `cacheRevalidation.secret` when set, otherwise the app's existing `PAYLOAD_SECRET`. No new environment variable.
- **No open redirect from the preview route.** `?pageSlug=/evil.example` redirected to `//evil.example`; slugs are now same-origin path segments. Secrets are compared in constant time.

### ⚡ Admin performance

- **Typing anywhere no longer re-renders the appearance fields.** Six fields (preview, theme and style pickers, palette generator, contrast audit, export) subscribed to the whole form; they now follow `themeConfiguration.*` only (`useThemeFormFields`).
- **Lighter admin bundle.** Client fields imported the package root (plugin, every preset, server endpoints): `ThemeTokenSelectField` pulled ~513 KiB of modules, now ~142 KiB; `ThemePreviewField` ~563 → ~204 KiB. `fetchThemeConfiguration` lives in its own module (still exported from the root).
- **~46 KB less in every admin page's config.** The built-in presets are no longer copied into `admin.custom`; only a consumer's own `themePresets` are.
- Colour-token fields in one form share a single request.

### 🐛 Fixes

- Opening the appearance settings no longer marks the form as modified (colour pickers echoed the loaded value back). Colour fields now show their validation error.
- `auto` colour mode follows a system light/dark switch also when the visitor toggle is off; blocked `localStorage` no longer stops the theme script. `ThemeProvider` ignores a stored visitor choice when the toggle is off, as the init script does.
- The injected preview route (`livePreview.injectRoute`) was registered at `/theme/revalidate`; it is `/theme/preview` as documented.
- A re-run of the plugin removes only its own tab (found by its `themeConfiguration` field), not an app tab that happens to be labelled "Appearance" / "Vzhled".
- `revalidateTag(tag, { expire: 0 })` for Next 16 (same immediate expiry as before; Next 15 ignores the argument).
- The font stylesheet cache reads no clock, so `ServerThemeInjector` no longer breaks a Cache Components prerender on that account.

### 🧩 Options

- `animationLevel` is shown to every editor; `enableAdvancedFeatures` now only gates the custom CSS editor.
- `includeColorModeToggle: false` hides only the visitor colour-mode settings; palettes, contrast audit and export stay. **Postgres:** with that option off, the palette columns now exist — create a migration.
- New `access` option for the standalone global. `includeBrandIdentity` is deprecated (it never did anything).

### 🎨 Colour tokens without configuration

- **New `GET /api/theme-management/palette?tenant=<id>`.** The plugin knows where the theme lives (target collection or standalone global), reads it with the editor's own access (`overrideAccess: false`, signed-in users only) and returns the resolved light and dark palette.
- **`ThemeTokenSelectField` uses it by default.** A header, footer or newsletter colour field no longer has to be pointed at the right collection; without that, it used to fall back to six generic swatches. `admin.custom.fetchThemeConfigurationOptions` still overrides the source. New `tenantField` option (default `livePreview.tenantField`).

### 🌍 Field labels in any language

- **`i18n.fields`** adds languages to field labels, descriptions and select options (or rewords English / Czech), keyed by field path (`'componentStyles.buttonVariant'`, `'#tab:colours'`). Labels stay static objects, so stored data and the client config keep their shape. `getThemeFieldTranslationTemplate()` lists every key with its English text.

### 📖 Developer experience

- README: **Markup hooks** — which element needs `data-btn`, `data-card`, `themed-image`, `themed-link` for each option to work on the site; the revalidation endpoint's auth; the palette endpoint.
- Removed dead code that shipped in `dist` but nothing imported: the old `globals/ThemeSettings` font picker (with its own unregistered `/api/google-fonts` route) and its docs.

### 🐛 More fixes

- **Choosing a theme preset crashed the appearance tab** ("Maximum update depth exceeded") and put the old colours back. A colour picker reacted to the form value changing and wrote its own, older value over the preset's; a unit test now covers a preset write.
- The revalidation endpoint answers 401 (not 500) to a call without a JSON body, reads the body secret also when the request carries real `Headers`, and never accepts `PAYLOAD_SECRET` from the query string.
- The standalone global's admin group is translated (`{ en: 'Settings', cs: 'Nastavení' }`). If your app files other globals under a plain `'Settings'` group, a Czech admin now shows them in two groups — give yours the same object.
- **Vignette image style** was invisible on `<img>` (an inset shadow paints under the image); it is now a radial mask, in the admin preview too.

## [2.4.0] - 2026-11-02

Published to npm as 2.3.0 (2026-10-25), 2.3.1 (2026-10-27) and 2.4.0 (2026-11-02).

### 🗂️ The appearance tab is split into sub-tabs

- **Colours · Typography · Style & effects · Components · Advanced** instead of one column of collapsibles. The tabs are unnamed, so they are presentational only: every value keeps its `themeConfiguration.*` path and no stored document changes shape (no migration).
- **The live preview stays put.** It sits outside the sub-tabs, so on wide admins it remains the sticky right-hand column whichever tab is open; on narrow ones it comes first.
- **Advanced is for developers**: custom CSS, custom sections and the JSON preset import. Motion (`animationLevel`) moved to *Style & effects*, and so do loose `customThemeConfigurationFields` — they are appearance options of the consumer's site, not developer settings.
- The colour-mode collapsible is now *Fine-tune colours* under the theme picker; *Visual effects* opens by default.
- **No more untranslated "Theme Configuration"** heading above the controls — the group is `label: false`, the tab names it.
- **Layout no longer depends on the admin theme.** Admin themes that make every `.render-fields` a two-column grid (payload-theme) squeezed the controls into half the width beside an empty column; the group now opts out with selectors that outrank them.

### 🐛 Fixes

- **The site's colour mode was ignored on the client.** With no stored visitor preference, `ThemeProvider` applied the plugin default (`auto`) on mount instead of the `initialMode` it was given, so a site configured as `dark` rendered light for every visitor whose system prefers light. It now applies `initialMode` first; a visitor's stored choice still wins, and `auto` still follows the system.

### ✨ Fonts — zero setup, light, no build cost

- **Fonts work out of the box, presets included.** Presets named fonts by variable only (`var(--font-outfit)`, even the Next.js starter's `var(--font-geist-sans)`), so they rendered only if the site happened to define that variable — and the plugin never loaded a preset's fonts. Stacks are now normalised to the catalog form (`var(--font-outfit, "Outfit"), …`) and `resolveThemeConfiguration` reports `fontsInUse` (body + heading font, preset or picked), which is what gets loaded.
- **Inlined and trimmed.** `ServerThemeInjector` (default `'self-hosted'`) inlines the `@font-face` rules instead of linking a stylesheet: Latin + Latin Extended only (`fontSubsets` to change), a variable font's per-weight rules folded into one (`font-weight: 300 800`). Two fonts: ~18 KiB / 50 rules → ~4 KiB / 10, with no render-blocking request. The body font's file is preloaded (`preloadFonts`).
- **No memory spent on font files.** The file endpoint caches on disk (OS temp dir) instead of keeping up to 300 files in memory; files stay `immutable` for a year.
- **`ThemeFontFaces`** (server) + **`fontFamilyFor()`** for pages with their own fonts.
- **Lato draws Czech háčky in Lato.** Google still serves Lato 1, whose Latin Extended file lacks ě š č ř ž ů ť ď ň, so they fell back to a system font. That subset is now Lato 2.0 shipped with the plugin, cut to Central European letters (~9 KiB per weight, loaded lazily by the file endpoint, nothing at build time). Every other catalog font passes the same coverage check.

- **`selfHostedFonts` on `ServerThemeInjector` and `ThemeLivePreviewSync`** (and `exclude` on `buildThemeFontsHref`): name the catalog fonts your app already hosts (e.g. `next/font/local` with the catalog's `--font-*` variable) and the injector requests only the rest. A theme that uses only hosted fonts links no font stylesheet at all — before, the stylesheet (~23 KiB, one `@font-face` per subset) blocked the first paint even though every face in it went unused.

## [2.3.0] - 2026-10-21

### 🐛 Fixes

- **Every style preset broke Save.** Style presets wrote font names, sizes, line heights and a spacing value the fields did not accept ("5 invalid fields"). All presets now write valid options, and a unit test guards it.
- **Chosen fonts never reached the site.** Font picks are now loaded (see *Fonts* below) and applied; `baseFontSize` is emitted with a unit (`18px` instead of `18`).
- **Spacing "Comfortable" was ignored** (resolved to *medium*). It now resolves to `spacious`.
- `resolveThemeConfiguration` accepts an already-resolved configuration without losing the custom typography.
- `ThemeLivePreviewSync` now also syncs the effect / component `data-*` attributes and the fonts, so Visual Effects and Component Styles update live.
- The admin preview no longer falls back to the system font when a font variable is undefined.
- Outlined buttons use the primary colour (as documented); ghost buttons now have rules.

### ✨ Diverse looks

- **17 complete style presets** (new: Luxury, Tech, Poster). Each sets fonts, size, heading weight and tracking, radius, spacing, effects and all component styles (buttons and size, cards, hover, navbar, footer, links, images).
- **Typography:** 30 curated fonts with Czech diacritics (sans, serif, display, mono), grouped in the picker; new **Heading weight** and **Heading letter spacing** fields ("Extra wide" sets headings in capitals).
- Live preview shows a card with text, an image (image style), spacing, heading weight and tracking; the brand gradient falls back to primary → accent like on the site. Style cards render each style's real fonts.
- **Font selects match Payload's selects:** full column width (they ignored the row's 50% width), same height and border, faces rendered in their own font, grouped by category, one-line samples, and the list opens towards the side with room. Duplicate group headings ("Typography" under "Typografie") are gone; Visual effects rows are regrouped so glass-only fields no longer leave gaps; editor-facing descriptions no longer mention CSS selectors.
- **Native Live Preview takes over.** When Payload Live Preview is configured, the mock preview is replaced by an *Open Live Preview* button and disappears while the panel is open (fields get the full width).
- Sections reordered: style → typography → shape → effects → components → colour tokens → custom presets → advanced.

### 🔤 Fonts (GDPR-friendly, zero setup)

- **Self-hosted by default:** new `/api/theme-fonts/css` and `/api/theme-fonts/file` endpoints fetch Google Fonts on the server, cache them and serve them from your domain. Only catalog fonts and `fonts.gstatic.com` files are served (no open proxy). The admin uses them too.
- **`next/font` option:** `@kilivi/payloadcms-theme-management/next-fonts` exports `themeFontVariables` (all catalog fonts, `preload: false`); use it with `fontLoading="none"`.
- `ServerThemeInjector` / `ThemeLivePreviewSync`: new `fontLoading` (`'self-hosted' | 'google' | 'none'`) and `apiRoute` props. The stylesheet uses React 19 `precedence` (hoisted, de-duplicated).

### ↩️ Compatibility

- Stored values keep working: every previous font, size and line-height option still exists, `comfortable` stays the stored spacing value, `Source Sans Pro` / `Helvetica Neue` map to the catalog.
- Base typography and card-border rules are emitted only when the editor chose them, so untouched sites render as before.
- **Database:** two new optional columns (`typography.headingWeight`, `typography.letterSpacing`) and more select options. SQLite/Mongo need nothing; on Postgres create a migration (`payload migrate:create`).
- Visible changes only where the editor had made an explicit choice that was previously ignored: *Comfortable* spacing, outlined/ghost buttons, a picked font (e.g. *Inter* no longer falls back to Geist).

## [2.2.0] - 2026-09-24

### 📦 Package name

- **Published as `@kilivi/payloadcms-theme-management` again.** The `@kilivi-dev` scope (used for 1.x–2.1.x) is no longer updated. The API and stored data are unchanged. Swap the dependency, replace the import prefix and regenerate the import map (see *Migrating from `@kilivi-dev`* in the README).

### ✨ Locks and undo

- **"Keep my: Colours · Fonts · Style" locks** apply to every bulk action: theme preset, style preset and palette generator.
  - The **colour lock** skips colour writes and disables *Generate palette*, with an explanation.
  - The **font lock** pins the current preset font before a theme switch, so the font really does stay the same.
  - The **style lock** skips effects, components, radius, motion and spacing.
  - Locks last for the editing session only. Nothing new is stored.
- **One-step undo.** After each bulk action an *Applied: … · Undo* bar appears. It lasts 10 s and pauses on hover or focus. Undo restores exactly the fields the action changed.

### 🧭 Layout

- **One live preview.** The effects preview now also renders the theme's fonts, base size and line height, so it replaces the separate colours and typography panel inside the tab.
- **Sticky preview column.** When the settings group is at least 960 px wide (a container query), the preview gets its own sticky right-hand column spanning the whole tab. On narrower screens it follows the theme picker.
- **New field order:** theme → live preview → style preset → radius and spacing → fine-tuning sections. *Colour mode* (44 token fields) is now collapsed by default.

### ♿ Accessibility

- The font picker, font select and token select can be operated with the keyboard. The two selects follow the WAI-ARIA select-only combobox pattern (arrow keys, Home/End, Enter, Escape, type-ahead).
- Presets, style cards, device, mode and swatch toggles expose `aria-pressed`. The colour popover closes on Escape and returns focus.
- Focus rings use Payload's `--accessibility-outline`. Every admin field respects `prefers-reduced-motion`.
- Status colours use Payload's `--theme-success/warning/error-*` tokens, so they work in the dark admin.
- The preview mock-ups are `inert`, so their sample buttons are no longer dead tab stops.

### 🌍 Czech and English

- Localised labels resolve to the admin language first (previously English was preferred).
- Now fully translated:
  - the import drawer
  - both font guides
  - the colour pickers and preview sample copy
  - font-weight options and the theme validation message
- Czech terminology is consistent (*motiv*, *styl*, *vzhled*) and uses the formal address throughout.

### 🐛 Fixes

- FontPicker buttons no longer submit the Payload form (they were missing `type="button"`).
- Imported custom presets now appear in the theme picker, as the field description promised.
- Contrast chips measure a colour against its paired token instead of plain white and black, so they no longer contradict the audit.
- Failures are reported instead of passing silently:
  - clipboard copy in the export
  - Google Fonts loading (with a *Try again* button)
  - logo image decoding
- The palette generator seed follows the current primary colour after a preset is applied.
- Section icons are inlined SVGs instead of files from the jsdelivr CDN, so they work under a strict CSP and offline.

## [2.1.0] - 2026-08-21

### 🎨 Cleaner Appearance Settings UI

- **Palette generator moved into the Theme Selection field.** It is no longer a separate UI field inside *Color Mode Settings*; `ThemePreviewField` renders it at the top of the preset column, as its own card — editors start from a brand colour / logo and pick or fine-tune a preset directly below it.
- **The theme preset list is collapsible.** A summary row shows the active preset (label, key and its colour swatches) and opens the scrollable preset list on click. Collapsed by default so the live preview stays the focal point. The duplicated "active preset swatches" card was removed — that information now lives in the summary row and in the preview itself.
- **The preset column and the live preview always share one row.** The layout moved from `flex-wrap` to CSS grid (`minmax(260px, 360px) / 1fr`), so the preview panel can no longer drop below the preset list; it collapses to a single column below 1024px.
- **Theme Selection is localized.** Its label and description are now resolved against the active Payload admin language instead of always falling back to `en` — previously it was the only part of the tab that stayed English. Consumer-supplied label objects are respected, with `en` as the fallback.
- Chevron toggles use lucide icons instead of text glyphs; the preview toggle moved from inline styles into `ThemePreviewField.css`.
- New i18n keys (en + cs): `ui.themePresets`, `ui.choosePreset`, `ui.presetCount`.

## [1.2.0] - 2026-05-04

### ✨ New: Extended Theme Presets & Appearance Controls

#### 8 New Visual-Style Theme Presets

Added to `tweakcn-special-themes.ts` — available automatically via `allThemePresets`:

| Key             | Label               | Style                                      |
| --------------- | ------------------- | ------------------------------------------ |
| `glassmorphism` | Glassmorphism       | Frosted glass with alpha-transparent cards |
| `claymorphism`  | Claymorphism        | Chunky clay shadows, vibrant colours       |
| `neumorphism`   | Neumorphism Soft UI | Monochromatic inset/outset shadows         |
| `aurora`        | Aurora Borealis     | Northern-lights teal-violet palette        |
| `luxury`        | Luxury Gold         | Editorial gold with near-black dark mode   |
| `healthcare`    | Healthcare Clean    | Clinical blue, high-contrast, calm         |
| `nordic`        | Nordic Minimal      | Cold Scandinavian near-greyscale           |
| `warm-earth`    | Warm Earth Tones    | Terracotta, sage, golden straw             |

All presets use OKLCH colour format and include shadow control tokens (`shadow-color`, `shadow-opacity`, `shadow-blur`, `shadow-spread`, `shadow-offset-x/y`) and optional `font-sans`/`font-serif` hints.

#### 3 New Appearance Control Sections

Three new collapsible sections added to the **Appearance Settings** tab (`themeConfigurationField.ts`):

**1. ✨ Visual Effects** (`themeConfiguration.visualEffects`)

- `effectStyle` — flat / elevated / glass / neumorphic / clay
- `shadowIntensity` — none / subtle / medium / strong / dramatic
- `backdropBlur` — none / slight / medium / strong / heavy
- `borderStyle` — none / solid / dashed / dotted / double
- `borderWidth` — 0px / 1px / 2px / 3px / 4px
- `glassOpacity` — 0–100 (conditional on glass effect)

**2. 🖼️ Hero & Background** (`themeConfiguration.heroBackground`)

- `heroStyle` — solid / gradient / radial / mesh / image-overlay / video
- `heroHeight` — small / medium / large / full
- `gradientDirection` — 6 directions (conditional)
- `overlayOpacity` — 0–100 (conditional)
- `backgroundPattern` — 9 patterns (none / dots / grid / cross / lines-h / lines-d / noise / waves / hexagons)
- `patternOpacity` — 0–100 (conditional)
- `sectionDivider` — none / line / wave / diagonal / chevron / curved / zigzag
- `enableParallax` — boolean

**3. 🧩 Component Styles** (`themeConfiguration.componentStyles`)

- `buttonVariant` — filled / outlined / ghost / gradient / pill / brutal
- `buttonSize` — small / medium / large / xl
- `cardStyle` — elevated / flat / bordered / glass / neumorphic / gradient-border
- `cardHoverEffect` — none / lift / scale / shadow / glow / tilt
- `imageStyle` — default / rounded / circle / vignette / grayscale / duotone / polaroid
- `iconSet` — lucide / heroicons / phosphor / tabler / font-awesome
- `navbarStyle` — solid / transparent / blur / floating / minimal
- `footerStyle` — standard / minimal / dark / gradient-top / full-color
- `enableScrollReveal` — boolean
- `enableHoverAnimations` — boolean

#### New TypeScript Types

Three new exported interfaces in `payload-types.ts` and re-exported from `index.ts`:

- `ThemeVisualEffects`
- `ThemeHeroBackground`
- `ThemeComponentStyles`

`SiteThemeConfiguration` extended with optional `visualEffects`, `heroBackground`, `componentStyles` fields.

#### New Documentation

- [`docs/APPEARANCE_CONTROLS.md`](./docs/APPEARANCE_CONTROLS.md) — full field reference, CSS mapping guide, Next.js resolver example
- [`docs/THEME_PRESETS_EXTENDED.md`](./docs/THEME_PRESETS_EXTENDED.md) — per-preset colour docs and pairing suggestions

---

## [1.1.0] - 2025-12-20

### 🔧 Fixes & Improvements

- **ThemeTokenSelectField:** Fix preview swatch by resolving CSS variable references (e.g., `var(--primary)`) to computed colors so the preview shows the real color in the admin. ✅
- **Robust fetching:** If initial fetch from the configured collection returns no configuration, we now retry fetching from the standalone global (`useGlobal: true`) — default `appearance-settings` or `field.admin.custom.collectionSlug` if provided. This makes the field work correctly with both collection-based and standalone global setups.
- **Field overrides:** Respect `field.admin.custom` overrides (`fetchThemeConfigurationOptions`, `fetchOptions`, `collectionSlug`, `useGlobal`) to make theme config lookup configurable per-field.
- **Types & safety:** Update `buildOptionsFromConfiguration` to accept `SiteThemeConfiguration` and prevent unnecessary type casts.

### 🧪 Notes

- Build and tests were run locally to validate the changes. If you want me to publish this package to npm, confirm and I'll proceed with tagging and publishing.

---

## [0.6.0] - 2025-12-17

### ✨ NEW: Standalone Global Support with Theme Selection Hook

#### Added

- **Standalone Global Mode** - Create a separate "Appearance Settings" global instead of adding as a tab
  - New option: `useStandaloneCollection` - Enable standalone global mode (default: `false`)
  - New option: `standaloneCollectionSlug` - Custom slug for standalone global (default: `'appearance-settings'`)
  - New option: `standaloneCollectionLabel` - Custom label for standalone global (default: `'Appearance Settings'`)
  - Supports i18n labels with `Record<string, string>` format
  - Created global includes access control and is grouped under "Settings"
  - Full multi-tenant support with automatic tenant isolation

- **Theme Selection Hook** - Auto-populate Light/Dark Mode colors (**NEW**)
  - When user selects a theme, Light Mode and Dark Mode color fields are automatically populated
  - Uses `beforeChange` hook at global level
  - Smart logic: Only populates if colors haven't been manually edited
  - Supports all 19 color tokens (background, foreground, primary, etc.)
  - Works with all theme presets (Cool, Brutal, Neon, Solar, etc.)

- **Enhanced fetchThemeConfiguration function**
  - New option: `useGlobal` - Set to `true` when fetching from standalone global (default: `false`)
  - Multi-tenant support with `tenantSlug` parameter
  - Works seamlessly with both collection and global modes

#### Architecture Changes

- Changed from Collection-based to Global-based for standalone mode
- Globals are better suited for singleton settings like appearance
- Removed unnecessary `themeConfiguration` group wrapping to flatten data structure
- Data structure now cleaner: `themeConfiguration` directly contains settings (no double-nesting)
- Improved performance for theme configuration retrieval
- Better compatibility with Payload CMS patterns

#### Bug Fixes

- ✅ Fixed data structure nesting issue (was `themeConfiguration.themeConfiguration`)
- ✅ Ensured Light/Dark Mode colors populate correctly from theme presets
- ✅ Proper smart detection of manually edited colors

#### Benefits

- **Separation of Concerns** - Keep theme settings separate from other site settings
- **Cleaner Admin UI** - Dedicated global instead of nested tab
- **Auto-Configuration** - Theme presets now auto-populate color modes
- **Better Performance** - Direct global access vs collection queries
- **Multi-Tenant Ready** - Built-in support for multi-tenant applications
- **Better Access Control** - Apply specific permissions to appearance settings
- **Flexible Configuration** - Choose between tab-based or standalone approach

#### Usage Examples

**Standalone Global (New):**

```typescript
themeManagementPlugin({
  useStandaloneCollection: true,
  standaloneCollectionSlug: 'appearance-settings',
  standaloneCollectionLabel: 'Appearance Settings',
})
```

**Fetching with useGlobal:**

```typescript
// When using standalone global:
const theme = await fetchThemeConfiguration({
  collectionSlug: 'appearance-settings',
  useGlobal: true,
  tenantSlug: 'tenant-123', // For multi-tenant
})

// Access auto-populated colors
console.log(theme.themeConfiguration.lightMode.primary) // '#3b82f6'
console.log(theme.themeConfiguration.darkMode.primary) // '#60a5fa'
```

**Tab-based (Default - Backward Compatible):**

```typescript
themeManagementPlugin({
  targetCollection: 'site-settings',
})
```

#### Documentation

- Added comprehensive `STANDALONE_GLOBAL.md` guide
- Added new `MULTI_TENANT_GUIDE.md` for multi-tenant setups
- Added new `THEME_SELECTION_HOOK.md` documenting auto-population feature
- Added new `TAILWIND_INTEGRATION.md` with complete Tailwind CSS configuration
- Updated README with:
  - Complete `tailwind.config.mjs` with all color tokens and responsive utilities
  - Full `globals.css` with CSS variables, animations, and FOUC prevention
  - Tailwind class examples for using theme colors
- Updated API reference with `useGlobal` parameter

#### Database Schema

- Fixed PostgreSQL identifier length issues by adding `dbName` properties to 8 select fields
- No migration required - schema properly handles both old and new fields
- Cleaner enum names (e.g., `border_radius` instead of `appearance_settings_theme_configuration_border_radius`)

## [0.2.1] - 2025-10-09

### 🔧 CRITICAL FIX: Proper Tabs Integration

#### Fixed

- **Plugin now correctly integrates with existing tabs field**
  - When `tabs` field exists in collection, plugin adds "Nastavení vzhledu" (Appearance Settings) as a new tab
  - When no `tabs` field exists, plugin creates a `group` field instead
  - No more nested tabs or structural issues!

#### How It Works Now

**Scenario 1: Collection with existing tabs** (SiteSettings with General, SEO tabs)

```typescript
// Before plugin:
fields: [
  {
    type: 'tabs',
    tabs: [
      { name: 'general', label: 'General', fields: [...] },
      { name: 'seo', label: 'SEO', fields: [...] }
    ]
  }
]

// After plugin:
fields: [
  {
    type: 'tabs',
    tabs: [
      { name: 'general', label: 'General', fields: [...] },
      { name: 'seo', label: 'SEO', fields: [...] },
      { name: 'themeConfiguration', label: '🎨 Nastavení vzhledu', fields: [...] }  // ✅ Added!
    ]
  }
]
```

**Scenario 2: Collection without tabs**

```typescript
// Before plugin:
fields: [
  { name: 'title', type: 'text' }
]

// After plugin:
fields: [
  { name: 'title', type: 'text' },
  { name: 'themeConfiguration', type: 'group', label: '🎨 Nastavení vzhledu', fields: [...] }  // ✅ Added as group!
]
```

#### Testing

- ✅ Test with existing tabs - PASSED
- ✅ Test without tabs - PASSED
- ✅ All validation tests - PASSED

---

## [0.2.0] - 2025-10-09

### 🎨 MAJOR UPDATE: Tabs Structure & Extended Theme Support

#### Breaking Changes

- **Plugin now returns `tabs` field instead of `group` field**
  - Theme configuration is now inside a tab named "Nastavení vzhledu" (Appearance Settings)
  - This fixes the runtime error: "right-hand side of 'in' should be an object, got undefined"
  - Users with existing configurations may need to adjust their payload config

#### Added

- ✅ **Extended Theme Configuration** with OKLCH color support
  - Full shadcn/ui color token support (19+ semantic tokens)
  - Compatible with https://ui.shadcn.com/themes and https://tweakcn.com/editor/theme
  - OKLCH color format for better color interpolation
  - Separate light/dark mode extended configurations
- ✅ **Chart Colors** support
  - 5 customizable chart colors for data visualization
  - OKLCH format for consistent color rendering
- ✅ **New Extended Theme Fields**:
  - `extendedTheme` - Extended theme selection
  - `extendedLightMode` - Advanced light mode OKLCH colors
  - `extendedDarkMode` - Advanced dark mode OKLCH colors
  - `chartColors` - Data visualization color palette

#### Enhanced

- 🎨 Better field organization with collapsible sections
- 🎨 Improved Czech/English localization
- 🎨 Enhanced field descriptions for better UX

#### Testing

- ✅ Added comprehensive validation scripts
- ✅ All automated tests pass
- ✅ Field structure validated
- ✅ Tabs integration tested
- ✅ Extended theme configuration verified

### Migration Guide

If you're upgrading from v0.1.x:

**Before (v0.1.x):**

```typescript
// Plugin added a group field directly to the collection
fields: [
  { name: 'siteName', type: 'text' },
  { name: 'themeConfiguration', type: 'group', fields: [...] }
]
```

**After (v0.2.0):**

```typescript
// Plugin adds a tabs field with "Nastavení vzhledu" tab
fields: [
  { name: 'siteName', type: 'text' },
  {
    type: 'tabs',
    tabs: [
      {
        name: 'themeConfiguration',
        label: { cs: 'Nastavení vzhledu' },
        fields: [...]
      }
    ]
  }
]
```

**What to update:**

1. Your Payload config should handle tabs structure
2. Data access changes from `doc.themeConfiguration.theme` to `doc.themeConfiguration.theme` (stays the same, as the tab name is `themeConfiguration`)
3. Enable extended theme features by setting `enableAdvancedFeatures: true` in plugin options

---

## [0.1.18] - 2025-10-08

### Fixed

- Extended theme system completion
- Client-side JS application matching silicondeck pattern
- Component path syntax validation

### Added

- Troubleshooting documentation
- Error resolution guides for Payload CMS bug #12867

---

## [0.1.17] - 2025-10-07

### Added

- Extended theme presets with OKLCH support
- Theme helpers and utilities
- Tailwind CSS variable references

---

## [0.1.16] - 2025-10-06

### Added

- Extended theme presets infrastructure
- OKLCH color format support
- Chart color tokens

---

## [0.1.15] - 2025-10-05

### Enhanced

- Theme configuration field improvements
- Better TypeScript types

---

## [0.1.14] - 2025-10-04

### Added

- Initial extended theme system
- Client-side theme application

---

**For full documentation, see [README.md](./README.md)**
