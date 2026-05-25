<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useThemeStore, type Theme } from '@/stores/theme'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { useRestartPolling } from '@/composables/useRestartPolling'
import { urls } from '@/config'
import Skeleton from '@/components/Skeleton.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import GeneralTab from './GeneralTab.vue'
import NetworkTab from './NetworkTab.vue'
import NotificationsTab from './NotificationsTab.vue'
import DetectionTab from './DetectionTab.vue'
import SoarTab from './SoarTab.vue'
import MonitoringTab from './MonitoringTab.vue'

interface EnforceMode {
  mode: 'monitor' | 'ml_only' | 'enforce'
}

interface SystemConfig {
  [key: string]: Record<string, string>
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
const restart = useRestartPolling()

const activeTab = ref('general')
const enforceMode = ref<EnforceMode | null>(null)
const sysConfig = ref<SystemConfig | null>(null)
const editConfig = ref<Record<string, string>>({})
const savingConfig = ref(false)
const showAdvanced = ref(false)
const isLoading = ref(true)

const logLevel = ref('info')
const pendingLogLevel = ref<string | null>(null)
const pendingEnforceMode = ref<EnforceMode['mode'] | null>(null)
const pendingTheme = ref<Theme | null>(null)
const pendingLang = ref<string | null>(null)

const showShutdownDialog = ref(false)
const showRestartDialog = ref(false)
const shuttingDown = ref(false)
const restarting = ref(false)

const telegramConfig = ref<TelegramConfig | null>(null)
const botToken = ref('')
const chatId = ref('')

const canWrite = computed(() => authStore.hasPermission('system', 'write'))

const tabs = computed(() => [
  { id: 'general', label: t('settings.tab_general'), icon: 'fa-solid fa-sliders' },
  { id: 'network', label: t('settings.tab_network'), icon: 'fa-solid fa-network-wired' },
  { id: 'notifications', label: t('settings.tab_notifications'), icon: 'fa-solid fa-bell' },
  { id: 'detection', label: t('settings.tab_detection'), icon: 'fa-solid fa-brain' },
  { id: 'threat', label: t('settings.tab_threat'), icon: 'fa-solid fa-shield-halved' },
  { id: 'soar', label: t('settings.tab_soar'), icon: 'fa-solid fa-bolt' },
  { id: 'system', label: t('settings.tab_system'), icon: 'fa-solid fa-server' },
])

const tabSections: Record<string, string[]> = {
  general: ['http'],
  network: ['network', 'xdp', 'pipeline'],
  notifications: ['smtp', 'telegram'],
  detection: ['inference', 'ml', 'models', 'flow_trace', 'model_upload', 'detection'],
  threat: ['fusion', 'beaconing', 'correlation'],
  soar: ['soar', 'dns'],
  system: ['observability', 'suricata', 'misc'],
}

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

const showTabSwitchDialog = ref(false)
let pendingTabSwitch: string | null = null

function switchTab(tabId: string) {
  if (tabId === activeTab.value) return
  if (currentTabHasEdits.value) {
    pendingTabSwitch = tabId
    showTabSwitchDialog.value = true
  } else {
    activeTab.value = tabId
    showAdvanced.value = false
  }
}

function confirmTabSwitch() {
  showTabSwitchDialog.value = false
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
    showAdvanced.value = false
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
    try {
      const ll = await get<{ level: string }>(urls.system.logLevel)
      logLevel.value = ll?.level || 'info'
    } catch {}
  } catch (err) {
    console.error('Failed to load system info:', err)
  } finally {
    isLoading.value = false
  }
})

function setEditValue(key: string, value: string) {
  editConfig.value = { ...editConfig.value, [key]: value }
}

function bufferEnforceMode(newMode: string) {
  if (enforceMode.value?.mode === newMode) {
    pendingEnforceMode.value = null
  } else {
    pendingEnforceMode.value = newMode as EnforceMode['mode']
  }
}

function bufferLogLevel(level: string) {
  if (level === logLevel.value) {
    pendingLogLevel.value = null
  } else {
    pendingLogLevel.value = level
  }
}

const httpProtocol = window.location.protocol.replace(':', '')
const hostname = window.location.hostname

function getConfigValue(section: string, key: string): string {
  return (sysConfig.value as any)?.[section]?.[key] || ''
}

async function shutdownSystem() {
  showShutdownDialog.value = false
  shuttingDown.value = true
  try {
    await post(urls.system.shutdown, {})
  } catch {}
}

async function restartSystem() {
  showRestartDialog.value = false
  restarting.value = true
  try {
    await post(urls.system.restart, {})
  } catch {}
  restart.start(window.location.port || (httpProtocol === 'https' ? '443' : '80'), window.location.href, false)
}

function configLabel(key: string, section?: string): string {
  if (section) {
    const sectionKey = `settings.cfg_${section}_${key}`
    const sectionTranslated = t(sectionKey)
    if (sectionTranslated !== sectionKey) return sectionTranslated
  }
  const i18nKey = `settings.cfg_${key}`
  const translated = t(i18nKey)
  if (translated !== i18nKey) return translated
  return key
    .replace(/^(beaconing|correlation|detection|fusion|observability|flow_trace|model_upload|suricata|misc|xdp|soar|ml|health|log|smtp|telegram)_/, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase())
}

async function saveCurrentTab() {
  savingConfig.value = true
  try {
    const sections = tabSections[activeTab.value] || []
    const payload: Record<string, Record<string, string>> = {}
    for (const [dotKey, value] of Object.entries(editConfig.value)) {
      const [sec, key] = dotKey.split('.')
      if (sections.includes(sec)) {
        if (!payload[sec]) payload[sec] = {}
        payload[sec][key] = value
      }
    }

    const httpPortChanged = editConfig.value['http.http_port'] && editConfig.value['http.http_port'] !== getConfigValue('http', 'http_port')

    if (Object.keys(payload).length > 0) {
      const response = await put<{ restarting?: boolean }>(urls.system.config, payload)

      if (response?.restarting) {
        if (httpPortChanged) {
          const newPort = editConfig.value['http.http_port']
          const targetUrl = `${httpProtocol}://${hostname}:${newPort}`
          restart.start(newPort, targetUrl, true)
        } else {
          const currentPort = window.location.port || (httpProtocol === 'https' ? '443' : '80')
          restart.start(currentPort, window.location.href, false)
        }
        return
      }
    }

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
          const data = await put<{ mode?: string }>(urls.system.enforceMode, { mode: pendingEnforceMode.value })
          enforceMode.value = { mode: (data?.mode || pendingEnforceMode.value) as EnforceMode['mode'] }
        } catch {}
        pendingEnforceMode.value = null
      }
      if (pendingLogLevel.value !== null) {
        try {
          await put(urls.system.logLevel, { level: pendingLogLevel.value })
          logLevel.value = pendingLogLevel.value
        } catch {}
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
      } catch {}
    }

    toast.success(t('settings.config_saved'))
    const newEdit = { ...editConfig.value }
    for (const key of Object.keys(newEdit)) {
      if (sections.includes(key.split('.')[0])) {
        delete newEdit[key]
      }
    }
    editConfig.value = newEdit
    try {
      const cfg = await get<SystemConfig>(urls.system.config)
      sysConfig.value = cfg
    } catch {}
  } catch {} finally {
    savingConfig.value = false
  }
}

const primarySections: Record<string, Set<string>> = {
  general: new Set(['http']),
  network: new Set(['network']),
  notifications: new Set(['smtp']),
  detection: new Set(['inference']),
  threat: new Set(['fusion']),
  soar: new Set(['soar']),
  system: new Set(['observability']),
}

const sectionLabels = computed<Record<string, string>>(() => ({
  misc: t('settings.section_misc', 'GeoIP'),
  xdp: 'XDP',
  pipeline: t('settings.section_pipeline', 'Pipeline'),
  models: t('settings.section_models', '模型路徑'),
  ml: t('settings.section_ml', 'ML'),
  telegram: t('settings.section_telegram', 'Telegram'),
  dns: t('settings.section_dns', 'DNS'),
  detection: t('settings.section_detection', '清理'),
  fusion: t('settings.section_fusion', 'Fusion 融合引擎'),
  beaconing: t('settings.section_beaconing', '信標偵測'),
  correlation: t('settings.section_correlation', '關聯分析'),
  observability: t('settings.section_observability', '可觀測性'),
  flow_trace: t('settings.section_flow_trace', '流量錄製'),
  model_upload: t('settings.section_model_upload', '模型上傳'),
  suricata: t('settings.section_suricata', 'Suricata'),
}))

const advancedSections = computed(() => {
  if (!sysConfig.value) return []
  const tab = activeTab.value
  const allSections = tabSections[tab] || []
  const primary = primarySections[tab] || new Set()
  return allSections
    .filter(s => !primary.has(s))
    .map(sectionName => {
      const entries = sysConfig.value?.[sectionName]
      if (!entries || typeof entries !== 'object') return null
      const keys = Object.keys(entries)
      if (keys.length === 0) return null
      return {
        section: sectionName,
        label: sectionLabels.value[sectionName] || sectionName,
        settings: keys.map(key => ({ section: sectionName, key, label: configLabel(key, sectionName) })),
      }
    })
    .filter((x): x is { section: string; label: string; settings: { section: string; key: string; label: string }[] } => x !== null)
})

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
      <GeneralTab
        v-if="activeTab === 'general'"
        :sys-config="sysConfig"
        :edit-config="editConfig"
        :can-write="canWrite"
        :enforce-mode="enforceMode?.mode ?? null"
        :pending-enforce-mode="pendingEnforceMode"
        :log-level="logLevel"
        :pending-log-level="pendingLogLevel"
        :pending-theme="pendingTheme"
        :pending-lang="pendingLang"
        :shutting-down="shuttingDown"
        :restarting="restarting"
        @set-edit-value="setEditValue"
        @buffer-enforce-mode="bufferEnforceMode"
        @buffer-log-level="bufferLogLevel"
        @change-theme="(v: Theme) => pendingTheme = v"
        @change-language="(v: string) => pendingLang = v"
        @shutdown="showShutdownDialog = true"
        @restart="showRestartDialog = true"
      />

      <NetworkTab
        v-if="activeTab === 'network'"
        :sys-config="sysConfig"
        :edit-config="editConfig"
        :can-write="canWrite"
        @set-edit-value="setEditValue"
      />

      <NotificationsTab
        v-if="activeTab === 'notifications'"
        :sys-config="sysConfig"
        :edit-config="editConfig"
        :can-write="canWrite"
        :telegram-config="telegramConfig"
        :bot-token="botToken"
        :chat-id="chatId"
        @set-edit-value="setEditValue"
        @update:bot-token="(v: string) => botToken = v"
        @update:chat-id="(v: string) => chatId = v"
      />

      <DetectionTab
        v-if="activeTab === 'detection'"
        :sys-config="sysConfig"
        :edit-config="editConfig"
        :can-write="canWrite"
        @set-edit-value="setEditValue"
      />

      <SoarTab
        v-if="activeTab === 'soar'"
        :sys-config="sysConfig"
        :edit-config="editConfig"
        :can-write="canWrite"
        @set-edit-value="setEditValue"
      />

      <MonitoringTab
        v-if="activeTab === 'monitoring'"
        :sys-config="sysConfig"
        :edit-config="editConfig"
        :can-write="canWrite"
        @set-edit-value="setEditValue"
      />

      <!-- Advanced Sections (per-tab, collapsible) -->
      <template v-if="advancedSections.length > 0">
        <div class="ng-card">
          <button
            @click="showAdvanced = !showAdvanced"
            class="w-full px-4 py-3 flex items-center justify-between text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors"
          >
            <span class="flex items-center gap-2">
              <font-awesome-icon icon="fa-solid fa-sliders" class="text-xs text-slate-400" />
              {{ t('settings.advanced_settings') }}
              <span class="text-xs font-normal text-slate-400">({{ advancedSections.length }})</span>
            </span>
            <font-awesome-icon :icon="showAdvanced ? 'fa-solid fa-chevron-up' : 'fa-solid fa-chevron-down'" class="text-xs text-slate-400" />
          </button>
          <template v-if="showAdvanced">
            <div v-for="extra in advancedSections" :key="extra.section" class="border-t border-slate-200 dark:border-slate-800/50">
              <div class="px-4 py-2.5 bg-slate-50/50 dark:bg-slate-800/30">
                <h3 class="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{{ extra.label }}</h3>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
                <div v-for="s in extra.settings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
                  <div class="px-4 py-2.5 flex items-center justify-between gap-4">
                    <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
                    <input
                      v-if="canWrite"
                      type="text"
                      :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
                      @input="setEditValue(`${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
                      class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span v-else class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ getConfigValue(s.section, s.key) || '—' }}</span>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </div>
      </template>

      <!-- Save button -->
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
      :title="t('settings.shutdown_confirm_title')"
      :message="t('settings.shutdown_confirm')"
      :confirm-label="t('settings.shutdown')"
      variant="danger"
      @close="showShutdownDialog = false"
      @confirm="shutdownSystem"
    />

    <!-- Restart confirm dialog -->
    <ConfirmDialog
      :is-open="showRestartDialog"
      :title="t('settings.restart_confirm_title')"
      :message="t('settings.restart_confirm')"
      :confirm-label="t('settings.restart')"
      variant="warning"
      @close="showRestartDialog = false"
      @confirm="restartSystem"
    />

    <!-- Restart / port redirect overlay -->
    <div v-if="restart.showOverlay.value" class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div class="bg-white dark:bg-slate-800 rounded-xl shadow-2xl p-8 max-w-md w-full mx-4 text-center">
        <div class="w-12 h-12 mx-auto mb-4 rounded-full bg-blue-500/15 flex items-center justify-center">
          <font-awesome-icon icon="fa-solid fa-rotate" :class="['text-xl text-blue-500', restart.progress.value < 100 ? 'animate-spin' : '']" />
        </div>
        <h3 class="text-lg font-semibold text-slate-800 dark:text-slate-200 mb-2">
          <template v-if="restart.progress.value >= 100">{{ t('settings.port_redirect_ready') }}</template>
          <template v-else-if="restart.isPortChange.value">{{ t('settings.port_redirect_title') }}</template>
          <template v-else>{{ t('settings.restarting') }}</template>
        </h3>
        <p class="text-sm text-slate-500 dark:text-slate-400 mb-4">
          <template v-if="restart.progress.value >= 100">
            {{ restart.isPortChange.value ? t('settings.port_redirect_done', 'Redirecting...') : t('settings.port_redirect_ready') }}
          </template>
          <template v-else>
            {{ restart.isPortChange.value ? t('settings.port_redirect_desc') : t('settings.restart_wait', 'Waiting for the server to come back up...') }}
          </template>
        </p>
        <div class="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2 mb-2 overflow-hidden">
          <div
            class="h-full rounded-full transition-all duration-500 ease-out"
            :style="{
              width: `${restart.progress.value}%`,
              backgroundColor: restart.progress.value >= 100 ? '#10b981' : '#3b82f6',
            }"
          />
        </div>
        <p class="text-xs text-slate-500 mt-2">{{ restart.progress.value }}%</p>
      </div>
    </div>
  </div>
</template>
