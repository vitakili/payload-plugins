import { act, render } from '@testing-library/react'
import type { TextFieldClientProps } from 'payload'
import React from 'react'
import ThemeColorPickerField from '../../src/fields/ThemeColorPickerField.js'

/**
 * The form value this test controls. `useField` is mocked to read it, so a
 * rerender with a new value is what a bulk write (theme preset, palette
 * generator, undo) looks like to the field.
 */
let formValue = '#2f3437'
const setValue = jest.fn((next: string) => {
  formValue = next
})

jest.mock('@payloadcms/ui', () => ({
  useField: jest.fn(() => ({ value: formValue, setValue })),
  useFormFields: jest.fn((selector) => selector([{}])),
  useTranslation: jest.fn(() => ({ t: (key: string) => key, i18n: { language: 'en' } })),
}))

// `utils/contrast` pulls in the ESM-only `color` package, which Jest cannot
// transform; these tests are about the value flow, not contrast maths.
jest.mock('../../src/utils/contrast.js', () => ({
  getContrastRatio: () => null,
  cssColorToHex: (value: string) => value,
}))

const props = {
  path: 'themeConfiguration.lightMode.primary',
  field: { name: 'primary', type: 'text', label: { en: 'Primary' } },
} as unknown as TextFieldClientProps

describe('ThemeColorPickerField', () => {
  beforeEach(() => {
    formValue = '#2f3437'
    setValue.mockClear()
  })

  it('does not write the loaded value back (the form stays unmodified)', () => {
    render(<ThemeColorPickerField {...props} />)
    expect(setValue).not.toHaveBeenCalled()
  })

  it('keeps a colour written by a preset instead of restoring its own old one', () => {
    const { rerender } = render(<ThemeColorPickerField {...props} />)
    // A theme preset writes a new colour into the form.
    act(() => {
      formValue = '#007fc5'
      rerender(<ThemeColorPickerField {...props} />)
    })
    // Before the fix the field wrote '#2f3437' back — undoing the preset and,
    // with every picker doing so, looping until React gave up.
    expect(setValue).not.toHaveBeenCalledWith('#2f3437')
    expect(formValue).toBe('#007fc5')
  })
})
