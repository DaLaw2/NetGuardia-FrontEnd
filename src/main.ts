import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { library } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { fas } from '@fortawesome/free-solid-svg-icons'
import { far } from '@fortawesome/free-regular-svg-icons'
import { fab } from '@fortawesome/free-brands-svg-icons'

import App from './App.vue'
import router from './router'
import zhTW from './locales/zh-TW/common.json'
import zhCN from './locales/zh-CN/common.json'
import en from './locales/en/common.json'
import ja from './locales/ja/common.json'

import './styles/globals.css'
import 'flag-icons/css/flag-icons.min.css'

library.add(fas, far, fab)

const savedLang = localStorage.getItem('netguardia_language') || 'zh-TW'

export const i18n = createI18n({
  legacy: false,
  locale: savedLang,
  fallbackLocale: 'en',
  messages: {
    'zh-TW': zhTW,
    'zh-CN': zhCN,
    'en': en,
    'ja': ja,
  },
})

const app = createApp(App)

app.use(createPinia())
app.use(router)
app.use(i18n)
app.component('font-awesome-icon', FontAwesomeIcon)

app.mount('#app')
