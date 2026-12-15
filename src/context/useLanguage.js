import { useContext } from 'react'
import { LanguageContext } from './languageContextStore'
import {
  formatLocalizedCurrency,
  formatLocalizedDate,
  formatLocalizedNumber,
  SUPPORTED_LANGUAGES,
  translateKey,
  translateUiLabel,
} from '../i18n/translations'

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (ctx) return ctx
  return {
    language: 'en',
    setLanguage: () => {},
    languages: SUPPORTED_LANGUAGES,
    t: (key, fallback) => translateKey('en', key, fallback),
    tLabel: (englishLabel) => translateUiLabel('en', englishLabel),
    formatNumber: (n) => formatLocalizedNumber(n, 'en'),
    formatCurrency: (n) => formatLocalizedCurrency(n, 'en'),
    formatDate: (d) => formatLocalizedDate(d, 'en'),
  }
}
