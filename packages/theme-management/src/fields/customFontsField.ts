import type { Field } from 'payload'
import { isSafeFontFamily, isSafeFontWeight } from '../utils/customFonts.js'

const idOf = (value: unknown): string | number | undefined => {
  if (value && typeof value === 'object' && 'id' in value)
    return (value as { id: string | number }).id
  return typeof value === 'string' || typeof value === 'number' ? value : undefined
}

/**
 * Editor-supplied font files. Each row is one face (a weight and style of a
 * family); the site loads them with `@font-face`, and the family can then be
 * chosen as a custom font stack, e.g. `'Brand Sans', system-ui, sans-serif`.
 */
export function createCustomFontsField(collection: string): Field {
  return {
    name: 'customFonts',
    type: 'array',
    label: { en: 'Your own fonts', cs: 'Vlastní písma' },
    labels: {
      singular: { en: 'Font file', cs: 'Soubor písma' },
      plural: { en: 'Font files', cs: 'Soubory písma' },
    },
    admin: {
      initCollapsed: true,
      description: {
        en: 'Upload a font you hold a web licence for (WOFF2 is best). Then pick "Custom" as the body or heading font and type its name first, e.g. \'Brand Sans\', sans-serif. It shows in the preview after saving.',
        cs: "Nahrajte písmo, ke kterému máte webovou licenci (nejlépe WOFF2). Pak u písma textu nebo nadpisů zvolte „Vlastní“ a napište jeho název na začátek, např. 'Brand Sans', sans-serif. V náhledu se objeví po uložení.",
      },
    },
    fields: [
      {
        type: 'row',
        fields: [
          {
            name: 'family',
            type: 'text',
            required: true,
            label: { en: 'Font name', cs: 'Název písma' },
            admin: { width: '40%' },
            validate: (value: unknown) =>
              isSafeFontFamily(value) || 'Letters, digits, spaces, - and _ only (max 64).',
          },
          {
            name: 'weight',
            type: 'text',
            defaultValue: '400',
            label: { en: 'Weight', cs: 'Řez' },
            admin: {
              width: '30%',
              description: {
                en: '400 regular, 700 bold; "300 800" for a variable font.',
                cs: '400 běžný, 700 tučný; „300 800“ pro variabilní písmo.',
              },
            },
            validate: (value: unknown) =>
              value == null ||
              value === '' ||
              isSafeFontWeight(value) ||
              'e.g. 400, 700 or 300 800',
          },
          {
            name: 'style',
            type: 'select',
            defaultValue: 'normal',
            label: { en: 'Style', cs: 'Styl' },
            options: [
              { label: { en: 'Upright', cs: 'Stojaté' }, value: 'normal' },
              { label: { en: 'Italic', cs: 'Kurzíva' }, value: 'italic' },
            ],
            admin: { width: '30%' },
          },
        ],
      },
      {
        name: 'file',
        type: 'upload',
        relationTo: collection,
        required: true,
        label: { en: 'Font file', cs: 'Soubor písma' },
      },
      {
        // The file's public URL, copied on save so the site can read the
        // theme without populating the upload.
        name: 'url',
        type: 'text',
        admin: { hidden: true },
        hooks: {
          beforeChange: [
            async ({ siblingData, req }) => {
              const id = idOf(siblingData?.file)
              if (id === undefined) return null
              try {
                const doc = (await req.payload.findByID({
                  collection,
                  id,
                  depth: 0,
                  overrideAccess: true,
                  req,
                })) as { url?: string | null } | null
                return doc?.url ?? null
              } catch {
                return null
              }
            },
          ],
        },
      },
    ],
  }
}
