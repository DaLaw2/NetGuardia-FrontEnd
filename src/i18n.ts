import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import zhTW from './locales/zh-TW/common.json'
import zhCN from './locales/zh-CN/common.json'
import en from './locales/en/common.json'
import ja from './locales/ja/common.json'

const savedLang = typeof window !== 'undefined' ? localStorage.getItem('language') || 'zh-TW' : 'zh-TW'

i18n.use(initReactI18next).init({
  resources: {
    'zh-TW': { translation: zhTW },
    'zh-CN': { translation: zhCN },
    en: { translation: en },
    ja: { translation: ja },
  },
  lng: savedLang,
  fallbackLng: 'zh-TW',
  interpolation: { escapeValue: false },
})

export default i18n
