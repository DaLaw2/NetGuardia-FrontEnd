<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useThemeStore, type Theme } from '@/stores/theme'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import Skeleton from '@/components/Skeleton.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'

interface EnforceMode {
  mode: 'monitor' | 'ml_only' | 'enforce'
}

interface SystemConfig {
  network: Record<string, string>
  http: Record<string, string>
  inference: Record<string, string>
  xdp: Record<string, string>
  models: Record<string, string>
  misc: Record<string, string>
  pipeline: Record<string, string>
  smtp: Record<string, string>
  soar: Record<string, string>
  ml: Record<string, string>
  telegram: Record<string, string>
  dns: Record<string, string>
}

interface TelegramConfig {
  configured: boolean
  bot_token_redacted?: string
  chat_id?: string
}

const { t, locale } = useI18n()
const authStore = useAuthStore()
const themeStore = useThemeStore()
const toast = useToastStore()
const { get, put, post } = useApi()

// --- State ---
const activeTab = ref('general')
const enforceMode = ref<EnforceMode | null>(null)
const sysConfig = ref<SystemConfig | null>(null)
const editConfig = ref<Record<string, string>>({})
const savingConfig = ref(false)
const isLoading = ref(true)
const testingSmtp = ref(false)

// Log level — buffered until save, like other settings
const logLevel = ref('info')
const pendingLogLevel = ref<string | null>(null)

// System control state
const showShutdownDialog = ref(false)
const showRestartDialog = ref(false)
const shuttingDown = ref(false)
const restarting = ref(false)

// Restart/redirect overlay state
const showRestartOverlay = ref(false)
const restartProgress = ref(0)
const restartTargetUrl = ref('')
const restartIsPortChange = ref(false)

// Telegram state
const telegramConfig = ref<TelegramConfig | null>(null)
const telegramTesting = ref(false)
const botToken = ref('')
const chatId = ref('')

const canWrite = computed(() => authStore.hasPermission('system', 'write'))

const tabs = computed(() => [
  { id: 'general', label: t('settings.tab_general'), icon: 'fa-solid fa-sliders' },
  { id: 'network', label: t('settings.tab_network'), icon: 'fa-solid fa-network-wired' },
  { id: 'notifications', label: t('settings.tab_notifications'), icon: 'fa-solid fa-bell' },
  { id: 'engine', label: t('settings.tab_engine'), icon: 'fa-solid fa-microchip' },
])

// --- Per-tab edit tracking ---
const tabSections: Record<string, string[]> = {
  general: ['http'],
  network: ['network'],
  notifications: ['smtp'],
  engine: ['inference', 'soar', 'ml', 'telegram', 'dns'],
}

// Check if the current tab has unsaved edits
const currentTabHasEdits = computed(() => {
  const sections = tabSections[activeTab.value] || []
  const hasConfigEdits = Object.keys(editConfig.value).some(key => {
    const sec = key.split('.')[0]
    return sections.includes(sec)
  })
  if (activeTab.value === 'general') {
    return hasConfigEdits || pendingTheme.value !== null || pendingLang.value !== null || pendingEnforceMode.value !== null || pendingLogLevel.value !== null
  }
  if (activeTab.value === 'notifications') {
    return hasConfigEdits || botToken.value.trim() !== '' || (chatId.value !== (telegramConfig.value?.chat_id || '') && chatId.value.trim() !== '')
  }
  return hasConfigEdits
})

const anyTabHasEdits = computed(() =>
  Object.keys(editConfig.value).length > 0
  || pendingTheme.value !== null
  || pendingLang.value !== null
  || pendingEnforceMode.value !== null
  || pendingLogLevel.value !== null
  || botToken.value.trim() !== ''
)

// Tab switching with unsaved check
const showTabSwitchDialog = ref(false)
let pendingTabSwitch: string | null = null

function switchTab(tabId: string) {
  if (tabId === activeTab.value) return
  if (currentTabHasEdits.value) {
    pendingTabSwitch = tabId
    showTabSwitchDialog.value = true
  } else {
    activeTab.value = tabId
  }
}

function confirmTabSwitch() {
  showTabSwitchDialog.value = false
  // Discard current tab's edits
  const sections = tabSections[activeTab.value] || []
  const newEdit = { ...editConfig.value }
  for (const key of Object.keys(newEdit)) {
    if (sections.includes(key.split('.')[0])) {
      delete newEdit[key]
    }
  }
  editConfig.value = newEdit
  if (activeTab.value === 'general') {
    pendingTheme.value = null
    pendingLang.value = null
    pendingEnforceMode.value = null
    pendingLogLevel.value = null
  }
  if (activeTab.value === 'notifications') {
    botToken.value = ''
    chatId.value = telegramConfig.value?.chat_id || ''
  }
  if (pendingTabSwitch) {
    activeTab.value = pendingTabSwitch
    pendingTabSwitch = null
  }
}

function cancelTabSwitch() {
  showTabSwitchDialog.value = false
  pendingTabSwitch = null
}

onMounted(async () => {
  isLoading.value = true
  try {
    const [em, cfg, tg] = await Promise.all([
      get<EnforceMode>(urls.system.enforceMode),
      get<SystemConfig>(urls.system.config).catch(() => null),
      get<TelegramConfig>(urls.notifications.telegramConfig).catch(() => null),
    ])
    enforceMode.value = em
    sysConfig.value = cfg
    telegramConfig.value = tg
    if (tg?.chat_id) chatId.value = tg.chat_id
    // Load log level
    try {
      const ll = await get<{ level: string }>(urls.system.logLevel)
      logLevel.value = ll?.level || 'info'
    } catch { /* ignore */ }
  } catch (err) {
    console.error('Failed to load system info:', err)
  } finally {
    isLoading.value = false
  }
})

// Pending enforce mode and log level (buffered until save, like theme/lang)
const pendingEnforceMode = ref<EnforceMode['mode'] | null>(null)

function bufferEnforceMode(newMode: EnforceMode['mode']) {
  if (enforceMode.value?.mode === newMode) {
    pendingEnforceMode.value = null
  } else {
    pendingEnforceMode.value = newMode
  }
}

function bufferLogLevel(level: string) {
  if (level === logLevel.value) {
    pendingLogLevel.value = null
  } else {
    pendingLogLevel.value = level
  }
}

async function shutdownSystem() {
  showShutdownDialog.value = false
  shuttingDown.value = true
  try {
    await post(urls.system.shutdown, {})
  } catch { /* server will close connection */ }
}

async function restartSystem() {
  showRestartDialog.value = false
  restarting.value = true
  try {
    await post(urls.system.restart, {})
  } catch { /* server will close connection */ }
  showRestartProgress(window.location.port || (httpProtocol === 'https' ? '443' : '80'), window.location.href, false)
}

const httpProtocol = window.location.protocol.replace(':', '')
const hostname = window.location.hostname

function showRestartProgress(port: string, targetUrl: string, isPortChange: boolean) {
  restartTargetUrl.value = targetUrl
  restartIsPortChange.value = isPortChange
  restartProgress.value = 0
  showRestartOverlay.value = true
  pollNewPort(port)
}

function pollNewPort(port: string) {
  const readyUrl = `${httpProtocol}://${hostname}:${port}/health/ready`
  const startTime = Date.now()

  const steps = [
    { sec: 0, pct: 5 },
    { sec: 2, pct: 20 },
    { sec: 5, pct: 40 },
    { sec: 10, pct: 60 },
    { sec: 15, pct: 80 },
    { sec: 25, pct: 90 },
  ]

  function updateProgress() {
    const elapsed = (Date.now() - startTime) / 1000
    const currentStep = [...steps].reverse().find(s => elapsed >= s.sec)
    if (currentStep) {
      restartProgress.value = currentStep.pct
    }
  }

  function tick() {
    updateProgress()
    fetch(readyUrl)
      .then(async r => {
        if (!r.ok) { scheduleNext(); return }
        try {
          const data = await r.json()
          if (data?.ready === true) {
            restartProgress.value = 100
            setTimeout(() => {
              window.location.href = restartTargetUrl.value
            }, 600)
            return
          }
        } catch { /* not JSON */ }
        scheduleNext()
      })
      .catch(() => scheduleNext())
  }

  function scheduleNext() {
    setTimeout(tick, 2000)
  }

  setTimeout(tick, 3000)
}

async function saveCurrentTab() {
  savingConfig.value = true
  try {
    // Save config edits for current tab's sections
    const sections = tabSections[activeTab.value] || []
    const payload: Record<string, Record<string, string>> = {}
    for (const [dotKey, value] of Object.entries(editConfig.value)) {
      const [sec, key] = dotKey.split('.')
      if (sections.includes(sec)) {
        if (!payload[sec]) payload[sec] = {}
        payload[sec][key] = value
      }
    }

    // Track if http port changed
    const httpPortChanged = editConfig.value['http.http_port'] && editConfig.value['http.http_port'] !== getConfigValue('http', 'http_port')

    if (Object.keys(payload).length > 0) {
      const response = await put<any>(urls.system.config, payload)

      // Handle server restart (port change or other HTTP config change)
      if (response?.restarting) {
        if (httpPortChanged) {
          const newPort = editConfig.value['http.http_port']
          const targetUrl = `${httpProtocol}://${hostname}:${newPort}`
          showRestartProgress(newPort, targetUrl, true)
        } else {
          const currentPort = window.location.port || (httpProtocol === 'https' ? '443' : '80')
          showRestartProgress(currentPort, window.location.href, false)
        }
        return
      }
    }

    // Tab-specific saves
    if (activeTab.value === 'general') {
      if (pendingTheme.value !== null) {
        themeStore.setTheme(pendingTheme.value)
        pendingTheme.value = null
      }
      if (pendingLang.value !== null) {
        locale.value = pendingLang.value
        localStorage.setItem('netguardia_language', pendingLang.value)
        pendingLang.value = null
      }
      if (pendingEnforceMode.value !== null) {
        try {
          const data = await put<any>(urls.system.enforceMode, { mode: pendingEnforceMode.value })
          enforceMode.value = { mode: data?.mode || pendingEnforceMode.value }
        } catch { /* ignore */ }
        pendingEnforceMode.value = null
      }
      if (pendingLogLevel.value !== null) {
        try {
          await put(urls.system.logLevel, { level: pendingLogLevel.value })
          logLevel.value = pendingLogLevel.value
        } catch { /* ignore */ }
        pendingLogLevel.value = null
      }
    }

    if (activeTab.value === 'notifications' && botToken.value.trim() && chatId.value.trim()) {
      await post(urls.notifications.telegramConfig, {
        bot_token: botToken.value.trim(),
        chat_id: chatId.value.trim(),
      })
      botToken.value = ''
      try {
        const data = await get<TelegramConfig>(urls.notifications.telegramConfig)
        telegramConfig.value = data
      } catch { /* ignore */ }
    }

    toast.success(t('settings.config_saved'))
    // Clear saved edits for this tab
    const newEdit = { ...editConfig.value }
    for (const key of Object.keys(newEdit)) {
      if (sections.includes(key.split('.')[0])) {
        delete newEdit[key]
      }
    }
    editConfig.value = newEdit
    // Refresh config
    try {
      const cfg = await get<SystemConfig>(urls.system.config)
      sysConfig.value = cfg
    } catch { /* ignore */ }
  } catch { /* ignore */ } finally {
    savingConfig.value = false
  }
}

async function testSmtp() {
  testingSmtp.value = true
  try {
    const data = await post<any>(urls.notifications.smtpTest, {})
    toast.success(data?.message || t('settings.smtp_test_success'))
  } catch (err: any) {
    toast.error(err?.message || t('settings.smtp_test_failed'))
  } finally {
    testingSmtp.value = false
  }
}

async function testTelegram() {
  telegramTesting.value = true
  try {
    await post(urls.notifications.telegramTest, {})
    toast.success(t('notifications.test_success'))
  } catch {
    toast.error(t('notifications.test_failed'))
  } finally {
    telegramTesting.value = false
  }
}

function getConfigValue(section: string, key: string): string {
  return (sysConfig.value as any)?.[section]?.[key] || ''
}

function setEditValue(editKey: string, value: string) {
  editConfig.value = { ...editConfig.value, [editKey]: value }
}

function getForceHttps(): boolean {
  const editVal = editConfig.value['http.force_https']
  if (editVal !== undefined) return editVal === 'true'
  return getConfigValue('http', 'force_https') === 'true'
}

function toggleForceHttps(val: boolean) {
  setEditValue('http.force_https', val ? 'true' : 'false')
}

// Pending appearance changes (buffered until save)
const pendingTheme = ref<Theme | null>(null)
const pendingLang = ref<string | null>(null)

function changeLanguage(lang: string) {
  pendingLang.value = lang
}

function changeTheme(newTheme: Theme) {
  pendingTheme.value = newTheme
}

// --- Setting definitions ---
const networkSettings = computed(() => [
  { section: 'network', key: 'ingress_interface', label: t('settings.cfg_ingress') },
  { section: 'network', key: 'egress_interface', label: t('settings.cfg_egress') },
  { section: 'network', key: 'refresh_interval', label: t('settings.cfg_refresh_interval') },
])

const httpSettings = computed(() => [
  { section: 'http', key: 'http_port', label: t('settings.cfg_http_port') },
  { section: 'http', key: 'jwt_expiry_hours', label: t('settings.cfg_jwt_expiry') },
])

const inferenceSettings = computed(() => [
  { section: 'inference', key: 'inference_interval_secs', label: t('settings.cfg_inference_interval') },
  { section: 'inference', key: 'inference_batch_size', label: t('settings.cfg_batch_size') },
  { section: 'inference', key: 'traffic_logging_mode', label: t('settings.cfg_traffic_logging') },
])

const soarSettings = computed(() => [
  { section: 'soar', key: 'soar_max_auto_block_cap', label: t('settings.cfg_soar_max_blocks', 'Max Auto Block Cap') },
  { section: 'soar', key: 'soar_max_ttl_secs', label: t('settings.cfg_soar_max_ttl', 'Max TTL (seconds)') },
])

const mlSettings = computed(() => [
  { section: 'ml', key: 'ml_drift_window_secs', label: t('settings.cfg_drift_window', 'Drift Window (seconds)') },
])

const telegramLimitSettings = computed(() => [
  { section: 'telegram', key: 'telegram_rate_limit_max_messages', label: t('settings.cfg_telegram_rate_max', 'Max Messages / Window') },
  { section: 'telegram', key: 'telegram_rate_limit_window_secs', label: t('settings.cfg_telegram_rate_window', 'Rate Limit Window (seconds)') },
])

const dnsSettings = computed(() => [
  { section: 'dns', key: 'dns_max_domains_per_request', label: t('settings.cfg_dns_max_domains', 'Max Domains / Request') },
])

const smtpSettings = computed(() => [
  { section: 'smtp', key: 'smtp_host', label: t('settings.smtp_host') },
  { section: 'smtp', key: 'smtp_port', label: t('settings.smtp_port') },
  { section: 'smtp', key: 'smtp_username', label: t('settings.smtp_username') },
  { section: 'smtp', key: 'smtp_password', label: t('settings.smtp_password'), type: 'password' },
  { section: 'smtp', key: 'smtp_sender', label: t('settings.smtp_sender') },
  { section: 'smtp', key: 'smtp_recipient', label: t('settings.smtp_recipient') },
])

// Unsaved changes guard (route leave)
const showLeaveDialog = ref(false)
let leaveResolver: ((val: boolean) => void) | null = null

onBeforeRouteLeave(() => {
  if (!anyTabHasEdits.value) return true
  showLeaveDialog.value = true
  return new Promise<boolean>((resolve) => {
    leaveResolver = resolve
  })
})

function confirmLeave() {
  showLeaveDialog.value = false
  pendingTheme.value = null
  pendingLang.value = null
  pendingEnforceMode.value = null
  pendingLogLevel.value = null
  editConfig.value = {}
  botToken.value = ''
  leaveResolver?.(true)
  leaveResolver = null
}

function cancelLeave() {
  showLeaveDialog.value = false
  leaveResolver?.(false)
  leaveResolver = null
}
</script>

<template>
  <div class="space-y-4">
    <div>
      <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('settings.title') }}</h1>
      <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('settings.subtitle') }}</p>
    </div>

    <!-- Tabs -->
    <div class="flex border-b border-slate-200 dark:border-slate-700 gap-1">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        @click="switchTab(tab.id)"
        :class="['px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px flex items-center gap-2',
          activeTab === tab.id
            ? 'border-blue-500 text-blue-600 dark:text-blue-400'
            : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300']"
      >
        <font-awesome-icon :icon="tab.icon" class="text-xs" />
        {{ tab.label }}
      </button>
    </div>

    <Skeleton v-if="isLoading" type="table" :columns="2" :rows="3" />

    <div v-else class="space-y-4">

      <!-- ==================== GENERAL TAB ==================== -->
      <template v-if="activeTab === 'general'">
        <!-- Enforce Mode -->
        <div class="ng-card">
          <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
            <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.enforce_mode') }}</h2>
          </div>
          <div class="px-4 py-4 flex items-center justify-between">
            <div>
              <div class="flex items-center gap-2">
                <span :class="['inline-block w-2 h-2 rounded-full', {
                  'bg-green-400': (pendingEnforceMode ?? enforceMode?.mode) === 'enforce',
                  'bg-amber-400': (pendingEnforceMode ?? enforceMode?.mode) === 'ml_only',
                  'bg-slate-400': (pendingEnforceMode ?? enforceMode?.mode) === 'monitor'
                }]" />
                <span class="text-sm font-medium text-slate-800 dark:text-slate-200">
                  {{ (pendingEnforceMode ?? enforceMode?.mode) === 'enforce' ? t('settings.enforce') : (pendingEnforceMode ?? enforceMode?.mode) === 'ml_only' ? t('settings.ml_only') : t('settings.monitor') }}
                </span>
              </div>
              <p class="text-xs text-slate-500 mt-1">
                {{ (pendingEnforceMode ?? enforceMode?.mode) === 'enforce' ? t('settings.enforce_desc') : (pendingEnforceMode ?? enforceMode?.mode) === 'ml_only' ? t('settings.ml_only_desc') : t('settings.monitor_desc') }}
              </p>
            </div>
            <select
              v-if="canWrite"
              :value="pendingEnforceMode ?? enforceMode?.mode"
              @change="bufferEnforceMode(($event.target as HTMLSelectElement).value as EnforceMode['mode'])"
              class="px-3 py-2 text-sm font-medium rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
            >
              <option value="monitor">{{ t('settings.monitor') }}</option>
              <option value="ml_only">{{ t('settings.ml_only') }}</option>
              <option value="enforce">{{ t('settings.enforce') }}</option>
            </select>
          </div>
        </div>

        <!-- Appearance -->
        <div class="ng-card">
          <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
            <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.appearance') }}</h2>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
            <div class="px-4 py-2.5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/50">
              <span class="text-sm text-slate-500 dark:text-slate-400">{{ t('settings.theme') }}</span>
              <div class="flex bg-slate-100 dark:bg-slate-700 rounded overflow-hidden">
                <button
                  v-for="opt in [
                    { value: 'light', label: t('settings.theme_light') },
                    { value: 'dark', label: t('settings.theme_dark') },
                    { value: 'system', label: t('settings.theme_system') },
                  ]"
                  :key="opt.value"
                  @click="changeTheme(opt.value as Theme)"
                  :class="['px-3 py-1.5 text-xs font-medium transition-colors', (pendingTheme ?? themeStore.theme) === opt.value ? 'bg-blue-500 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600']"
                >{{ opt.label }}</button>
              </div>
            </div>
            <div class="px-4 py-2.5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/50">
              <span class="text-sm text-slate-500 dark:text-slate-400">{{ t('settings.language') }}</span>
              <select
                :value="pendingLang ?? locale"
                @change="changeLanguage(($event.target as HTMLSelectElement).value)"
                class="px-3 py-1.5 bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                <option value="zh-TW">繁體中文</option>
                <option value="zh-CN">简体中文</option>
                <option value="en">English</option>
                <option value="ja">日本語</option>
              </select>
            </div>
          </div>
        </div>

        <!-- HTTP -->
        <div v-if="sysConfig" class="ng-card">
          <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
            <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">HTTP</h2>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
            <div v-for="s in httpSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
              <div class="px-4 py-2.5 flex items-center justify-between gap-4">
                <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
                <input
                  v-if="canWrite"
                  type="text"
                  :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
                  @input="setEditValue(`${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
                  class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <span v-else class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ getConfigValue(s.section, s.key) || '\u2014' }}</span>
              </div>
            </div>
            <!-- Force HTTPS toggle -->
            <div class="border-b border-slate-200 dark:border-slate-800/50">
              <div class="px-4 py-2.5 flex items-center justify-between gap-4">
                <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ t('settings.cfg_force_https', 'Force HTTPS') }}</span>
                <button
                  v-if="canWrite"
                  @click="toggleForceHttps(!getForceHttps())"
                  :class="['relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-slate-800',
                    getForceHttps() ? 'bg-blue-500' : 'bg-slate-300 dark:bg-slate-600']"
                >
                  <span
                    :class="['inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-sm',
                      getForceHttps() ? 'translate-x-6' : 'translate-x-1']"
                  />
                </button>
                <span v-else class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ getForceHttps() ? 'On' : 'Off' }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Log Level -->
        <div class="ng-card">
          <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
            <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.log_level_title') }}</h2>
          </div>
          <div class="px-4 py-4 flex items-center justify-between">
            <p class="text-sm text-slate-500 dark:text-slate-400">{{ t('settings.log_level_desc') }}</p>
            <select
              v-if="canWrite"
              :value="pendingLogLevel ?? logLevel"
              @change="bufferLogLevel(($event.target as HTMLSelectElement).value)"
              class="px-3 py-2 text-sm font-medium rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
            >
              <option value="trace">Trace</option>
              <option value="debug">Debug</option>
              <option value="info">Info</option>
              <option value="warn">Warn</option>
              <option value="error">Error</option>
            </select>
            <span v-else class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ logLevel }}</span>
          </div>
        </div>

        <!-- System Control -->
        <div v-if="canWrite" class="ng-card">
          <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
            <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.system_control', 'System Control') }}</h2>
          </div>
          <div class="px-4 py-4 flex items-center gap-3">
            <button
              @click="showRestartDialog = true"
              :disabled="restarting || shuttingDown"
              class="px-4 py-2 text-sm font-medium rounded bg-amber-500 text-white hover:bg-amber-600 disabled:opacity-50 transition-colors flex items-center gap-2"
            >
              <font-awesome-icon icon="fa-solid fa-rotate" class="text-xs" />
              {{ restarting ? t('settings.restarting', 'Restarting...') : t('settings.restart_btn', 'Restart') }}
            </button>
            <button
              @click="showShutdownDialog = true"
              :disabled="shuttingDown || restarting"
              class="px-4 py-2 text-sm font-medium rounded bg-red-500 text-white hover:bg-red-600 disabled:opacity-50 transition-colors flex items-center gap-2"
            >
              <font-awesome-icon icon="fa-solid fa-power-off" class="text-xs" />
              {{ shuttingDown ? t('settings.shutting_down', 'Shutting down...') : t('settings.shutdown_btn', 'Shutdown') }}
            </button>
          </div>
        </div>
      </template>

      <!-- ==================== NETWORK TAB ==================== -->
      <template v-if="activeTab === 'network'">
        <div v-if="sysConfig" class="ng-card">
          <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
            <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.configuration') }}</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{{ t('settings.config_desc') }}</p>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
            <div v-for="s in networkSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
              <div class="px-4 py-2.5 flex items-center justify-between gap-4">
                <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
                <input
                  v-if="canWrite"
                  type="text"
                  :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
                  @input="setEditValue(`${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
                  class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <span v-else class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ getConfigValue(s.section, s.key) || '\u2014' }}</span>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- ==================== NOTIFICATIONS TAB ==================== -->
      <template v-if="activeTab === 'notifications'">
        <!-- SMTP -->
        <div v-if="sysConfig && canWrite" class="ng-card">
          <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50 flex items-center gap-2">
            <font-awesome-icon icon="fa-solid fa-envelope" class="text-xs text-blue-500" />
            <div>
              <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.smtp_title') }}</h2>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{{ t('settings.smtp_desc') }}</p>
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
            <div v-for="s in smtpSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
              <div class="px-4 py-2.5 flex items-center justify-between gap-4">
                <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
                <input
                  :type="s.type || 'text'"
                  :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
                  @input="setEditValue(`${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
                  class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>
          <div class="px-4 py-3 border-t border-slate-200 dark:border-slate-700 flex justify-end">
            <button
              @click="testSmtp"
              :disabled="testingSmtp"
              class="px-4 py-2 text-sm font-medium rounded bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-50 transition-colors flex items-center gap-2"
            >
              <font-awesome-icon icon="fa-solid fa-paper-plane" class="text-xs" />
              {{ testingSmtp ? t('settings.smtp_testing') : t('settings.smtp_test') }}
            </button>
          </div>
        </div>

        <!-- Telegram -->
        <div class="ng-card">
          <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50 flex items-center gap-2">
            <font-awesome-icon icon="fa-brands fa-telegram" class="text-xs text-blue-500" />
            <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">Telegram</h2>
          </div>

          <div class="px-4 py-4">
            <!-- Status -->
            <div class="flex items-center gap-3 mb-3">
              <div :class="['w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0', telegramConfig?.configured ? 'bg-emerald-500/15' : 'bg-slate-500/15']">
                <font-awesome-icon
                  :icon="telegramConfig?.configured ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-xmark'"
                  :class="['text-sm', telegramConfig?.configured ? 'text-emerald-500' : 'text-slate-400 dark:text-slate-500']"
                />
              </div>
              <p :class="['text-sm font-medium', telegramConfig?.configured ? 'text-emerald-500/60' : 'text-slate-500 dark:text-slate-400']">
                {{ telegramConfig?.configured ? t('notifications.yes') : t('notifications.no') }}
              </p>
            </div>

            <!-- Current config display -->
            <div v-if="telegramConfig?.bot_token_redacted || telegramConfig?.chat_id" class="divide-y divide-slate-200 dark:divide-slate-700 border-t border-slate-200 dark:border-slate-700 mb-3">
              <div v-if="telegramConfig?.bot_token_redacted" class="py-2 flex items-center justify-between">
                <span class="text-sm text-slate-500 dark:text-slate-400">Bot Token</span>
                <span class="font-mono text-sm text-slate-600 dark:text-slate-300">{{ telegramConfig.bot_token_redacted }}</span>
              </div>
              <div v-if="telegramConfig?.chat_id" class="py-2 flex items-center justify-between">
                <span class="text-sm text-slate-500 dark:text-slate-400">Chat ID</span>
                <span class="font-mono text-sm text-slate-600 dark:text-slate-300">{{ telegramConfig.chat_id }}</span>
              </div>
            </div>

            <!-- Config inputs -->
            <div v-if="canWrite" class="space-y-3 border-t border-slate-200 dark:border-slate-700 pt-3">
              <div>
                <label class="block text-xs text-slate-500 dark:text-slate-400 mb-1">Bot Token</label>
                <input
                  type="password"
                  v-model="botToken"
                  :placeholder="telegramConfig?.configured ? t('notifications.token_placeholder_existing') : t('notifications.token_placeholder')"
                  class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label class="block text-xs text-slate-500 dark:text-slate-400 mb-1">Chat ID</label>
                <input
                  type="text"
                  v-model="chatId"
                  :placeholder="t('notifications.chat_id_placeholder')"
                  class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div v-if="telegramConfig?.configured" class="flex justify-end">
                <button
                  @click="testTelegram"
                  :disabled="telegramTesting"
                  class="px-4 py-2 text-sm font-medium rounded bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-50 transition-colors flex items-center gap-2"
                >
                  <font-awesome-icon icon="fa-solid fa-paper-plane" class="text-xs" />
                  {{ telegramTesting ? t('notifications.testing') : t('notifications.test') }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- ==================== ENGINE TAB ==================== -->
      <template v-if="activeTab === 'engine'">
        <!-- Inference -->
        <div v-if="sysConfig" class="ng-card">
          <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
            <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.inference_section') }}</h2>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
            <div v-for="s in inferenceSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
              <div class="px-4 py-2.5 flex items-center justify-between gap-4">
                <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
                <input
                  v-if="canWrite"
                  type="text"
                  :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
                  @input="setEditValue(`${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
                  class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <span v-else class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ getConfigValue(s.section, s.key) || '\u2014' }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- SOAR -->
        <div v-if="sysConfig" class="ng-card">
          <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
            <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">SOAR</h2>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
            <div v-for="s in soarSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
              <div class="px-4 py-2.5 flex items-center justify-between gap-4">
                <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
                <input
                  v-if="canWrite"
                  type="text"
                  :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
                  @input="setEditValue(`${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
                  class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <span v-else class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ getConfigValue(s.section, s.key) || '\u2014' }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- ML -->
        <div v-if="sysConfig" class="ng-card">
          <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
            <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">ML</h2>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
            <div v-for="s in mlSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
              <div class="px-4 py-2.5 flex items-center justify-between gap-4">
                <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
                <input
                  v-if="canWrite"
                  type="text"
                  :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
                  @input="setEditValue(`${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
                  class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <span v-else class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ getConfigValue(s.section, s.key) || '\u2014' }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Telegram Rate Limit -->
        <div v-if="sysConfig" class="ng-card">
          <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
            <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">Telegram</h2>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
            <div v-for="s in telegramLimitSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
              <div class="px-4 py-2.5 flex items-center justify-between gap-4">
                <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
                <input
                  v-if="canWrite"
                  type="text"
                  :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
                  @input="setEditValue(`${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
                  class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <span v-else class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ getConfigValue(s.section, s.key) || '\u2014' }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- DNS -->
        <div v-if="sysConfig" class="ng-card">
          <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
            <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">DNS</h2>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
            <div v-for="s in dnsSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
              <div class="px-4 py-2.5 flex items-center justify-between gap-4">
                <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
                <input
                  v-if="canWrite"
                  type="text"
                  :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
                  @input="setEditValue(`${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
                  class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <span v-else class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ getConfigValue(s.section, s.key) || '\u2014' }}</span>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- Save button (per-tab, visible when current tab has edits) -->
      <div v-if="canWrite && currentTabHasEdits" class="flex justify-end">
        <button
          @click="saveCurrentTab"
          :disabled="savingConfig"
          class="px-4 py-2 text-sm font-medium rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50 transition-colors"
        >{{ savingConfig ? t('common.saving') : t('settings.save_config') }}</button>
      </div>
    </div>

    <!-- Tab switch unsaved dialog -->
    <ConfirmDialog
      :is-open="showTabSwitchDialog"
      :title="t('settings.unsaved_title', '未儲存的變更')"
      :message="t('settings.unsaved_warning')"
      :confirm-label="t('settings.leave', '離開')"
      variant="warning"
      @close="cancelTabSwitch"
      @confirm="confirmTabSwitch"
    />

    <!-- Route leave unsaved dialog -->
    <ConfirmDialog
      :is-open="showLeaveDialog"
      :title="t('settings.unsaved_title', '未儲存的變更')"
      :message="t('settings.unsaved_warning')"
      :confirm-label="t('settings.leave', '離開')"
      variant="warning"
      @close="cancelLeave"
      @confirm="confirmLeave"
    />

    <!-- Shutdown confirm dialog -->
    <ConfirmDialog
      :is-open="showShutdownDialog"
      :title="t('settings.shutdown_confirm_title', '確認關閉')"
      :message="t('settings.shutdown_confirm_msg', '確定要關閉系統？')"
      :confirm-label="t('settings.shutdown_btn', 'Shutdown')"
      variant="danger"
      @close="showShutdownDialog = false"
      @confirm="shutdownSystem"
    />

    <!-- Restart confirm dialog -->
    <ConfirmDialog
      :is-open="showRestartDialog"
      :title="t('settings.restart_confirm_title', '確認重啟')"
      :message="t('settings.restart_confirm_msg', '確定要重啟系統？')"
      :confirm-label="t('settings.restart_btn', 'Restart')"
      variant="warning"
      @close="showRestartDialog = false"
      @confirm="restartSystem"
    />

    <!-- Restart / port redirect overlay -->
    <div v-if="showRestartOverlay" class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div class="bg-white dark:bg-slate-800 rounded-xl shadow-2xl p-8 max-w-md w-full mx-4 text-center">
        <div class="w-12 h-12 mx-auto mb-4 rounded-full bg-blue-500/15 flex items-center justify-center">
          <font-awesome-icon icon="fa-solid fa-rotate" :class="['text-xl text-blue-500', restartProgress < 100 ? 'animate-spin' : '']" />
        </div>
        <h3 class="text-lg font-semibold text-slate-800 dark:text-slate-200 mb-2">
          <template v-if="restartProgress >= 100">{{ t('settings.port_redirect_ready') }}</template>
          <template v-else-if="restartIsPortChange">{{ t('settings.port_redirect_title') }}</template>
          <template v-else>{{ t('settings.restarting') }}</template>
        </h3>
        <p class="text-sm text-slate-500 dark:text-slate-400 mb-4">
          <template v-if="restartProgress >= 100">
            {{ restartIsPortChange ? t('settings.port_redirect_done', 'Redirecting...') : t('settings.port_redirect_ready') }}
          </template>
          <template v-else>
            {{ restartIsPortChange ? t('settings.port_redirect_desc') : t('settings.restart_wait', 'Waiting for the server to come back up...') }}
          </template>
        </p>
        <div class="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2 mb-2 overflow-hidden">
          <div
            class="h-full rounded-full transition-all duration-500 ease-out"
            :style="{
              width: `${restartProgress}%`,
              backgroundColor: restartProgress >= 100 ? '#10b981' : '#3b82f6',
            }"
          />
        </div>
        <p class="text-xs text-slate-500 mt-2">{{ restartProgress }}%</p>
      </div>
    </div>
  </div>
</template>
