'use client'

import { useFormFields } from '@payloadcms/ui'
import { useRef } from 'react'

export type ThemeFormFields = Record<string, { value?: unknown } | undefined>

const THEME_PREFIX = 'themeConfiguration'

/**
 * The form state of the theme group only (`themeConfiguration` and every path
 * under it), as one object that keeps its identity until one of those fields
 * changes.
 *
 * The appearance fields used to select the *whole* form state, so a keystroke
 * anywhere in the document — an SEO description, a phone number on a
 * site-settings tab — re-rendered the preview, the contrast audit, the export
 * and the preset pickers. Payload replaces only the state object of the field
 * that changed, so comparing the theme fields by identity is enough to tell
 * whether anything of ours moved.
 */
export function useThemeFormFields(prefix: string = THEME_PREFIX): ThemeFormFields {
  const lastRef = useRef<{ fields: ThemeFormFields; keys: string[] } | null>(null)

  return useFormFields(([fields]) => {
    const all = (fields ?? {}) as ThemeFormFields
    const keys: string[] = []
    const nested = `${prefix}.`
    for (const key in all) {
      if (key === prefix || key.startsWith(nested)) keys.push(key)
    }

    const last = lastRef.current
    if (
      last &&
      last.keys.length === keys.length &&
      keys.every((key, index) => last.keys[index] === key && last.fields[key] === all[key])
    ) {
      return last.fields
    }

    const picked: ThemeFormFields = {}
    for (const key of keys) picked[key] = all[key]
    lastRef.current = { fields: picked, keys }
    return picked
  })
}
