import type { Field, GlobalConfig } from 'payload'
import type { ThemeManagementI18nOptions } from './i18n.js'
import type { ThemePreset } from './presets.js'

export type { ThemeManagementI18nOptions, ThemeManagementI18nTranslations } from './i18n.js'

export interface ThemeManagementLivePreviewUrlArgs {
  /** Resolved preview page document (if found) */
  page?: Record<string, unknown>
  /** Resolved preview page slug */
  pageSlug: string
  /** Inferred tenant identifier (if available) */
  tenantSlug?: string
  /** Current Payload request */
  req: {
    payload: {
      find: (args: Record<string, unknown>) => Promise<{ docs?: Array<Record<string, unknown>> }>
      logger?: {
        warn?: (...args: unknown[]) => void
      }
    }
    query?: unknown
    headers?: unknown
    user?: unknown
  }
}

export interface ThemeManagementLivePreviewOptions {
  /** Enable Payload admin live preview for the target config (default: true) */
  enabled?: boolean
  /** Inject a Payload endpoint for live preview (enables `/api/theme/preview`) (default: false) */
  injectRoute?: boolean
  /** Endpoint path under Payload API (default: '/theme/preview') */
  routePath?: string
  /** Collection slug containing preview pages (default: 'pages') */
  pageCollection?: string
  /** Preferred page slug for preview (default: 'home') */
  pageSlug?: string
  /** Fallback to first page if preferred slug does not exist (default: true) */
  fallbackToFirstPage?: boolean
  /** Tenant field name used for filtering in multi-tenant setups (default: 'tenant') */
  tenantField?: string
  /** Query param name appended to default URL when tenant is resolved (default: 'tenant') */
  tenantQueryParam?: string
  /**
   * Device breakpoints shown in Payload's Live Preview toolbar (iframe size presets).
   * Use this to make preview sizing more practical for your editors.
   */
  breakpoints?: Array<{
    name: string
    label: string
    width: number | string
    height: number | string
  }>
  /**
   * Custom URL resolver for Payload live preview.
   * Defaults to `/${slug}` (or `/` for `home`) with optional tenant query param.
   */
  url?: (args: ThemeManagementLivePreviewUrlArgs) => string | Promise<string>
}

export interface ThemeManagementCacheRevalidationOptions {
  /** Enable cache revalidation support (default: true for standalone mode, false for tab mode) */
  enabled?: boolean
  /** Inject a Payload endpoint for manual/external revalidation triggers (default: true) */
  injectRoute?: boolean
  /** Endpoint path under Payload API (default: '/theme/revalidate') */
  routePath?: string
  /**
   * Shared secret for the revalidation endpoint, sent as the
   * `x-theme-revalidate-secret` header (or `secret` in the body/query).
   * Default: the app's PAYLOAD_SECRET (`config.secret`). A signed-in user may
   * always call it.
   */
  secret?: string
  /** Additional tags to revalidate together with the default global tag */
  tags?: string[]
  /** Optional paths to revalidate together with tags */
  paths?: string[]
}

export interface ThemeManagementPluginOptions {
  /** Whether the plugin should register itself */
  enabled?: boolean
  /**
   * Let editors upload their own font files (a licensed brand face) into this
   * upload collection, e.g. `{ collection: 'media' }`. Off by default.
   * Postgres/SQLite: adds a `customFonts` table, so create a migration.
   */
  fontUploads?: { collection: string }
  /** Collection slug that stores site-level settings (default: `site-settings`) */
  targetCollection?: string
  /** Create a standalone collection instead of adding as a tab (default: false) */
  useStandaloneCollection?: boolean
  /** Name of the standalone collection (default: 'appearance-settings') */
  standaloneCollectionSlug?: string
  /**
   * Access control for the standalone global (`useStandaloneCollection`).
   * Default: public read, any signed-in user may update.
   */
  access?: GlobalConfig['access']
  /** Label for the standalone collection (default: 'Appearance Settings') */
  standaloneCollectionLabel?: string | Record<string, string>
  /**
   * Field on the target collection that names the tenant (multi-tenant apps).
   * Used by the palette endpoint that colour-token fields read. Default:
   * `livePreview.tenantField`, i.e. `'tenant'`.
   */
  tenantField?: string
  /** Theme presets available to editors */
  themePresets?: ThemePreset[]
  /** Default preset name when no value is stored */
  defaultTheme?: string
  /**
   * Offer the visitor's colour mode settings (default mode, light/dark toggle).
   * The light and dark palettes, the contrast audit and the export are shown
   * either way.
   */
  includeColorModeToggle?: boolean
  /** Expose custom CSS editor */
  includeCustomCSS?: boolean
  /** Additional custom fields appended inside `themeConfiguration` group */
  customThemeConfigurationFields?: Field[]
  /** Additional custom collapsible sections appended inside `themeConfiguration` group */
  customThemeConfigurationSections?: Array<{
    label: string | Record<string, string>
    fields: Field[]
    initCollapsed?: boolean
    description?: string | Record<string, string>
  }>
  /**
   * @deprecated Has never done anything; it will be removed in the next major.
   * Brand identity (logo, favicon, name) belongs to the app's own settings.
   */
  includeBrandIdentity?: boolean
  /**
   * Developer-facing controls in the *Advanced* tab: the custom CSS editor (with
   * `includeCustomCSS`). Editor options such as the animation level are always shown.
   */
  enableAdvancedFeatures?: boolean
  /** Log helpful messages during config mutation */
  enableLogging?: boolean
  /** Configure Payload admin live preview URL generation */
  livePreview?: boolean | ThemeManagementLivePreviewOptions
  /** Configure cache revalidation route and tags for Next.js `unstable_cache` usage */
  cacheRevalidation?: boolean | ThemeManagementCacheRevalidationOptions
  /**
   * Extend or override the plugin's admin i18n. Built-in languages are English (`en`)
   * and Czech (`cs`); add more or override individual strings here. Translations are
   * merged into Payload's native `config.i18n.translations` under the
   * `theme-management` namespace.
   */
  i18n?: ThemeManagementI18nOptions
}

export interface FetchThemeConfigurationOptions {
  /** Optional tenant identifier if your project is multi-tenant */
  tenantSlug?: string
  /** Collection/Global slug override (default: `site-settings`) */
  collectionSlug?: string
  /** Depth parameter passed to Payload REST API */
  depth?: number
  /** Locale parameter passed to Payload REST API */
  locale?: string
  /** Include draft documents */
  draft?: boolean
  /** Extra query parameters to append to the request */
  queryParams?: Record<string, string | number | boolean>
  /** Set to true if using standalone global instead of collection (default: false) */
  useGlobal?: boolean
  /** Optional AbortSignal to cancel the in-flight request */
  signal?: AbortSignal
}

/** Minimal logger interface accepted by internal plugin utilities */
export interface PluginLogger {
  info?: (...args: unknown[]) => void
  error?: (...args: unknown[]) => void
}
