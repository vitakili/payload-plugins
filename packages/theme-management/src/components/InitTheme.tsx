import React from 'react'
import Script from 'next/script'
import { modeLocalStorageKey } from '../providers/Theme/shared.js'

/**
 * Client-side theme initialization script
 * Prevents FOUC by applying theme mode before React hydration
 * Handles:
 * - System preference detection
 * - User preference from localStorage
 * - Admin-controlled color mode toggle
 * - Auto mode with system preference fallback
 *
 * Note: Uses Next.js Script component with beforeInteractive strategy
 * to ensure theme is applied before React hydration, preventing flash of unstyled content.
 */
export const InitTheme: React.FC = () => {
  const scriptContent = `
  (function () {
    var root = document.documentElement
    var dark = window.matchMedia('(prefers-color-scheme: dark)')

    function modeIsValid(mode) {
      return mode === 'light' || mode === 'dark'
    }

    // Storage can be blocked (privacy settings, sandboxed iframes): reading it
    // must not stop the theme from being applied.
    function storedMode() {
      try {
        return window.localStorage.getItem('${modeLocalStorageKey}')
      } catch (e) {
        return null
      }
    }

    // The site's setting, as rendered by the server, before anything overrides it.
    var configuredMode = root.getAttribute('data-theme-mode')
    var allowToggle = root.getAttribute('data-allow-color-mode-toggle') === 'true'

    // Follows the system: the site is set to auto and the visitor has not
    // picked a mode (a stored pick only counts where the toggle is offered).
    function followsSystem() {
      return !(allowToggle && modeIsValid(storedMode()))
    }

    var mode = configuredMode
    if (allowToggle && modeIsValid(storedMode())) {
      mode = storedMode()
    } else if (configuredMode === 'auto') {
      mode = dark.matches ? 'dark' : 'light'
    }

    if (modeIsValid(mode)) {
      root.setAttribute('data-theme-mode', mode)
    }

    // The resolved mode replaces 'auto' on <html>, so later changes are judged
    // against the configured mode captured above, not the attribute.
    if (configuredMode === 'auto') {
      dark.addEventListener('change', function (e) {
        if (followsSystem()) {
          root.setAttribute('data-theme-mode', e.matches ? 'dark' : 'light')
        }
      })
    }
  })();
  `

  return (
    <Script id="theme-script" strategy="beforeInteractive">
      {scriptContent}
    </Script>
  )
}
