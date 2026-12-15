import { Globe } from 'lucide-react'
import { useLanguage } from '../../context/useLanguage'

/**
 * Compact Multilingual Selector (English, Bengali, Hindi) for headers and settings.
 */
export function LanguageSelector({ variant = 'light' }) {
  const { language, setLanguage, languages, t } = useLanguage()

  return (
    <label className="inline-flex items-center gap-1.5 text-xs">
      <Globe
        className={`h-3.5 w-3.5 ${variant === 'dark' ? 'text-[#20C6D7]' : 'text-slate-500'}`}
        aria-hidden="true"
      />
      <span className="sr-only">{t('common.language', 'Language')}</span>
      <select
        aria-label={t('common.language', 'Language')}
        value={language}
        onChange={(e) => setLanguage(e.target.value)}
        className={`h-8 rounded-lg border px-2 text-xs font-medium focus:outline-none cursor-pointer ${
          variant === 'dark'
            ? 'border-slate-700 bg-[#101B32] text-slate-100 focus:border-[#20C6D7]'
            : 'border-slate-300 bg-white text-[#101B2D] focus:border-[#101B2D]'
        }`}
      >
        {languages.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.nativeLabel}
          </option>
        ))}
      </select>
    </label>
  )
}
