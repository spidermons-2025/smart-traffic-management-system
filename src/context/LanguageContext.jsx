import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  formatLocalizedCurrency,
  formatLocalizedDate,
  formatLocalizedNumber,
  SUPPORTED_LANGUAGES,
  translateKey,
  translateUiLabel,
} from '../i18n/translations'
import { LanguageContext } from './languageContextStore'

const LANGUAGE_STORAGE_KEY = 'smarttraffic.language.v1'

function readInitialLanguage() {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY)
    if (saved && SUPPORTED_LANGUAGES.some((l) => l.code === saved)) {
      return saved
    }
  } catch {
    // ignore
  }
  return 'en'
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(readInitialLanguage)

  const setLanguage = useCallback((nextLang) => {
    if (!SUPPORTED_LANGUAGES.some((l) => l.code === nextLang)) return
    setLanguageState(nextLang)
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLang)
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language
    }
  }, [language])

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      languages: SUPPORTED_LANGUAGES,
      t: (key, fallback) => translateKey(language, key, fallback),
      tLabel: (englishLabel) => translateUiLabel(language, englishLabel),
      formatNumber: (n) => formatLocalizedNumber(n, language),
      formatCurrency: (n) => formatLocalizedCurrency(n, language),
      formatDate: (d) => formatLocalizedDate(d, language),
    }),
    [language, setLanguage]
  )

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  )
}
