import { createContext, useContext } from 'react'

const DEFAULTS_KEY = 'iq-defaults'

export function preferredLanguage() {
  try {
    return JSON.parse(localStorage.getItem(DEFAULTS_KEY) || '{}')?.language === 'vi-VN' ? 'vi-VN' : 'en-US'
  } catch {
    return 'en-US'
  }
}

export function savePreferredLanguage(language) {
  try {
    const current = JSON.parse(localStorage.getItem(DEFAULTS_KEY) || '{}')
    localStorage.setItem(DEFAULTS_KEY, JSON.stringify({ ...current, language }))
  } catch {
    // ignore storage errors
  }
}

export const LanguageContext = createContext({
  language: 'en-US',
  isVi: false,
  setLanguage: () => {},
  t: (en) => en,
})

export function useLanguage() {
  return useContext(LanguageContext)
}
