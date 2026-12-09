declare module '@payloadcms/ui' {
  import React from 'react'

  export const Button: React.FC<any>
  export const Drawer: React.FC<any>
  export function useModal(): {
    openModal: (slug?: string) => void
    closeModal: (slug?: string) => void
  }
  export function useField<T = any>(opts: any): {
    value: T
    setValue: (v: T, disableModifyingForm?: boolean) => void
    showError?: boolean
    errorMessage?: string
  }
  export function useForm(): any
  export function useConfig(): { config: { routes?: { api?: string } } & Record<string, any> }
  export function useFormFields<T = any>(selector?: (args: any) => T): T
  export function useTranslation(): {
    t: (key: string, options?: Record<string, unknown>) => string
    i18n: { language: string; [key: string]: any }
  }
}
