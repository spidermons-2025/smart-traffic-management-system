/**
 * Multilingual Dictionary & Locale Formatters for SmartTraffic 3.0.
 *
 * Supported languages:
 * - en: English (en-IN)
 * - bn: Bengali / বাংলা (bn-IN)
 * - hi: Hindi / हिन्दी (hi-IN)
 *
 * Architectural Rule:
 * Database IDs, vehicle registration plates, and canonical Firestore status codes
 * remain untranslated in English; only UI labels and display formatting are localized.
 */

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English', nativeLabel: 'English', locale: 'en-IN' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', locale: 'bn-IN' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', locale: 'hi-IN' },
]

export const TRANSLATIONS = {
  en: {
    'app.title': 'SmartTraffic 3.0',
    'app.subtitle': 'Intelligent Urban Mobility & Traffic Operations',
    'nav.commandCenter': 'Command Center',
    'nav.digitalTwin': '3D Digital Twin',
    'nav.liveMap': 'Live Traffic Map',
    'nav.junctions': 'Junction Management',
    'nav.signalSimulator': 'Signal Simulator',
    'nav.emergency': 'Emergency Ops',
    'nav.incidents': 'Incident Management',
    'nav.vehicles': 'Vehicle Registry',
    'nav.violations': 'Violation Management',
    'nav.evidence': 'Evidence Vault',
    'nav.challans': 'E-Challan Management',
    'nav.appeals': 'Challan Appeals',
    'nav.payments': 'Payment Records',
    'nav.analytics': 'Analytics & Reports',
    'nav.reports': 'Report Studio',
    'nav.auditLogs': 'Audit Logs',
    'nav.settings': 'Settings',
    'nav.publicTransparency': 'Public Transparency',
    'nav.signIn': 'Sign In',
    'nav.signOut': 'Sign Out',
    'cmd.searchPlaceholder': 'Search vehicles, challans, incidents, commands...',
    'cmd.quickCommand': 'Command Palette',
    'common.language': 'Language',
    'common.reportIncident': 'Report Incident',
    'common.exportCsv': 'Export CSV',
    'common.printPdf': 'Print / Save PDF',
    'common.resetDefaults': 'Reset Defaults',
    'common.customizeDashboard': 'Customize Widgets',
    'citizen.portal': 'Citizen Portal',
    'officer.portal': 'Official Portal',
    'admin.portal': 'Admin Portal',
  },
  bn: {
    'app.title': 'স্মার্টট্রাফিক ৩.০',
    'app.subtitle': 'বুদ্ধিমান নগর পরিবহন ও ট্রাফিক পরিচালনা প্ল্যাটফর্ম',
    'nav.commandCenter': 'কমান্ড সেন্টার',
    'nav.digitalTwin': '৩ডি ডিজিটাল টুইন',
    'nav.liveMap': 'লাইভ ট্রাফিক ম্যাপ',
    'nav.junctions': 'জংশন ব্যবস্থাপনা',
    'nav.signalSimulator': 'সিগন্যাল সিমুলেটর',
    'nav.emergency': 'জরুরি করিডর',
    'nav.incidents': 'ঘটনা ও ডিসপ্যাচ',
    'nav.vehicles': 'যানবাহন নিবন্ধন',
    'nav.violations': 'আইন লঙ্ঘন ব্যবস্থাপনা',
    'nav.evidence': 'ডিজিটাল প্রমাণ ভল্ট',
    'nav.challans': 'ই-চালান ব্যবস্থাপনা',
    'nav.appeals': 'চালান আপিল',
    'nav.payments': 'পেমেন্ট রেকর্ড',
    'nav.analytics': 'বিশ্লেষণ ও পূর্বাভাস',
    'nav.reports': 'রিপোর্ট স্টুডিও',
    'nav.auditLogs': 'অডিট লগ',
    'nav.settings': 'সেটিংস',
    'nav.publicTransparency': 'জনস্বচ্ছতা পোর্টাল',
    'nav.signIn': 'সাইন ইন',
    'nav.signOut': 'সাইন আউট',
    'cmd.searchPlaceholder': 'গাড়ি, চালান, ঘটনা বা কমান্ড খুঁজুন...',
    'cmd.quickCommand': 'কমান্ড প্যালেট',
    'common.language': 'ভাষা',
    'common.reportIncident': 'ঘটনা রিপোর্ট করুন',
    'common.exportCsv': 'CSV এক্সপোর্ট',
    'common.printPdf': 'প্রিন্ট / PDF সংরক্ষণ',
    'common.resetDefaults': 'ডিফল্ট রিসেট',
    'common.customizeDashboard': 'উইজেট কাস্টমাইজ',
    'citizen.portal': 'নাগরিক পোর্টাল',
    'officer.portal': 'অফিসার পোর্টাল',
    'admin.portal': 'অ্যাডমিন পোর্টাল',
  },
  hi: {
    'app.title': 'स्मार्टट्रैफिक 3.0',
    'app.subtitle': 'बुद्धिमान शहरी यातायात एवं ट्रैफिक संचालन मंच',
    'nav.commandCenter': 'कमांड सेंटर',
    'nav.digitalTwin': '3D डिजिटल ट्विन',
    'nav.liveMap': 'लाइव ट्रैफिक मैप',
    'nav.junctions': 'जंक्शन प्रबंधन',
    'nav.signalSimulator': 'सिग्नल सिम्युलेटर',
    'nav.emergency': 'आपातकालीन कॉरिडोर',
    'nav.incidents': 'घटना एवं डिस्पैच',
    'nav.vehicles': 'वाहन पंजीकरण',
    'nav.violations': 'उल्लंघन प्रबंधन',
    'nav.evidence': 'डिजिटल साक्ष्य वॉल्ट',
    'nav.challans': 'ई-चालान प्रबंधन',
    'nav.appeals': 'चालान अपील',
    'nav.payments': 'भुगतान रिकॉर्ड',
    'nav.analytics': 'विश्लेषण एवं रिपोर्ट',
    'nav.reports': 'रिपोर्ट स्टूडियो',
    'nav.auditLogs': 'ऑडिट लॉग',
    'nav.settings': 'सेटिंग्स',
    'nav.publicTransparency': 'जन पारदर्शिता पोर्टल',
    'nav.signIn': 'साइन इन',
    'nav.signOut': 'साइन आउट',
    'cmd.searchPlaceholder': 'वाहन, चालान, घटना या कमांड खोजें...',
    'cmd.quickCommand': 'कमांड पैलेट',
    'common.language': 'भाषा',
    'common.reportIncident': 'घटना दर्ज करें',
    'common.exportCsv': 'CSV निर्यात',
    'common.printPdf': 'प्रिंट / PDF सहेजें',
    'common.resetDefaults': 'डिफ़ॉल्ट रीसेट',
    'common.customizeDashboard': 'विजेट कस्टमाइज़',
    'citizen.portal': 'नागरिक पोर्टल',
    'officer.portal': 'अधिकारी पोर्टल',
    'admin.portal': 'एडमिन पोर्टल',
  },
}

export function translateKey(lang, key, fallback = '') {
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.en
  return dict[key] || TRANSLATIONS.en[key] || fallback || key
}

export function getLocaleForLanguage(lang) {
  const match = SUPPORTED_LANGUAGES.find((l) => l.code === lang)
  return match ? match.locale : 'en-IN'
}

export function formatLocalizedNumber(value, lang = 'en') {
  const num = Number(value)
  if (!Number.isFinite(num)) return String(value ?? '0')
  return new Intl.NumberFormat(getLocaleForLanguage(lang)).format(num)
}

export function formatLocalizedCurrency(amount, lang = 'en') {
  const num = Number(amount)
  if (!Number.isFinite(num)) return '₹0'
  return new Intl.NumberFormat(getLocaleForLanguage(lang), {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num)
}

export function formatLocalizedDate(dateInput, lang = 'en') {
  if (!dateInput) return '—'
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (Number.isNaN(date.getTime())) return String(dateInput)
  return new Intl.DateTimeFormat(getLocaleForLanguage(lang), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}
