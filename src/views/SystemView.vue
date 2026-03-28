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
  mode: 'monitor' | 'enforce'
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
}

const { t, locale } = useI18n()
const authStore = useAuthStore()
const themeStore = useThemeStore()
const toast = useToastStore()
const { get, put, post } = useApi()

const enforceMode = ref<EnforceMode | null>(null)
const sysConfig = ref<SystemConfig | null>(null)
const editConfig = ref<Record<string, string>>({})
const savingConfig = ref(false)
const isLoading = ref(true)
const switching = ref(false)
const showAdvanced = ref(false)
const testingSmtp = ref(false)

const canWrite = computed(() => authStore.hasPermission('system', 'write'))

onMounted(async () => {
  isLoading.value = true
  try {
    const [em, cfg] = await Promise.all([
      get<EnforceMode>(urls.system.enforceMode),
      get<SystemConfig>(urls.system.config).catch(() => null),
    ])
    enforceMode.value = em
    sysConfig.value = cfg
  } catch (err) {
    console.error('Failed to load system info:', err)
  } finally {
    isLoading.value = false
  }
})

async function toggleMode() {
  if (!enforceMode.value || switching.value) return
  const newMode = enforceMode.value.mode === 'monitor' ? 'enforce' : 'monitor'
  switching.value = true
  try {
    const data = await put<any>(urls.system.enforceMode, { mode: newMode })
    enforceMode.value = { mode: data?.mode || newMode }
    const modeLabel = newMode === 'monitor' ? t('settings.monitor') : t('settings.enforce')
    toast.success(t('settings.switched_to', { mode: modeLabel }))
  } catch { /* ignore */ } finally {
    switching.value = false
  }
}

async function saveConfig() {
  savingConfig.value = true
  const payload: Record<string, Record<string, string>> = {}
  for (const [dotKey, value] of Object.entries(editConfig.value)) {
    const [sec, key] = dotKey.split('.')
    if (!payload[sec]) payload[sec] = {}
    payload[sec][key] = value
  }
  try {
    // Save backend config if any
    if (Object.keys(payload).length > 0) {
      await put(urls.system.config, payload)
    }
    // Apply pending appearance changes
    if (pendingTheme.value !== null) {
      themeStore.setTheme(pendingTheme.value)
      pendingTheme.value = null
    }
    if (pendingLang.value !== null) {
      locale.value = pendingLang.value
      localStorage.setItem('netguardia_language', pendingLang.value)
      pendingLang.value = null
    }
    toast.success(t('settings.config_saved'))
    editConfig.value = {}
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

function getConfigValue(section: string, key: string): string {
  return (sysConfig.value as any)?.[section]?.[key] || ''
}

function setEditValue(editKey: string, value: string) {
  editConfig.value = { ...editConfig.value, [editKey]: value }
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

const xdpSettings = [
  { section: 'xdp', key: 'combined_queue_count', label: 'XDP Queue Count' },
  { section: 'xdp', key: 'channel_size', label: 'Channel Size' },
  { section: 'xdp', key: 'fill_queue_size', label: 'Fill Queue Size' },
  { section: 'xdp', key: 'comp_queue_size', label: 'Comp Queue Size' },
  { section: 'xdp', key: 'tx_queue_size', label: 'TX Queue Size' },
  { section: 'xdp', key: 'rx_queue_size', label: 'RX Queue Size' },
  { section: 'xdp', key: 'frame_size', label: 'Frame Size' },
  { section: 'xdp', key: 'frame_count', label: 'Frame Count' },
  { section: 'xdp', key: 'packet_buffer_size', label: 'Packet Buffer Size' },
  { section: 'xdp', key: 'buffer_pool_capacity', label: 'Buffer Pool Capacity' },
  { section: 'inference', key: 'max_concurrent_flows', label: 'Max Concurrent Flows' },
  { section: 'inference', key: 'min_packets_for_inference', label: 'Min Packets for Inference' },
  { section: 'inference', key: 'aggregator_window_secs', label: 'Aggregator Window (s)' },
]

const modelSettings = computed(() => [
  { section: 'models', key: 'deep_autoencoder_name', label: t('settings.cfg_autoencoder') },
  { section: 'models', key: 'classifier_name', label: t('settings.cfg_classifier') },
  { section: 'models', key: 'models_config_name', label: t('settings.cfg_models_config') },
])

const miscSettings = computed(() => [
  { section: 'misc', key: 'geoip_db_name', label: t('settings.cfg_geoip_db') },
])

const pipelineSettings = computed(() => [
  { section: 'pipeline', key: 'ingress', label: t('settings.cfg_pipeline_ingress') },
  { section: 'pipeline', key: 'egress', label: t('settings.cfg_pipeline_egress') },
])

const smtpSettings = computed(() => [
  { section: 'smtp', key: 'smtp_host', label: t('settings.smtp_host') },
  { section: 'smtp', key: 'smtp_port', label: t('settings.smtp_port') },
  { section: 'smtp', key: 'smtp_username', label: t('settings.smtp_username') },
  { section: 'smtp', key: 'smtp_password', label: t('settings.smtp_password'), type: 'password' },
  { section: 'smtp', key: 'smtp_recipient', label: t('settings.smtp_recipient') },
])

const trafficLogPath = computed(() => [
  { section: 'inference', key: 'traffic_log_csv_path', label: t('settings.cfg_traffic_log_path') },
])

const hasEdits = computed(() =>
  Object.keys(editConfig.value).length > 0
  || pendingTheme.value !== null
  || pendingLang.value !== null
)

// Unsaved changes guard
const showLeaveDialog = ref(false)
let leaveResolver: ((val: boolean) => void) | null = null

onBeforeRouteLeave(() => {
  if (!hasEdits.value) return true
  showLeaveDialog.value = true
  return new Promise<boolean>((resolve) => {
    leaveResolver = resolve
  })
})

function confirmLeave() {
  showLeaveDialog.value = false
  // Discard pending appearance changes
  pendingTheme.value = null
  pendingLang.value = null
  editConfig.value = {}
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

    <Skeleton v-if="isLoading" type="table" :columns="2" :rows="3" />

    <div v-else class="space-y-4">
      <!-- 1. Enforce Mode -->
      <div class="ng-card">
        <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
          <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.enforce_mode') }}</h2>
        </div>
        <div class="px-4 py-4 flex items-center justify-between">
          <div>
            <div class="flex items-center gap-2">
              <span :class="['inline-block w-2 h-2 rounded-full', enforceMode?.mode === 'enforce' ? 'bg-red-400' : 'bg-amber-400']" />
              <span class="text-sm font-medium text-slate-800 dark:text-slate-200">
                {{ enforceMode?.mode === 'enforce' ? t('settings.enforce') : t('settings.monitor') }}
              </span>
            </div>
            <p class="text-xs text-slate-500 mt-1">
              {{ enforceMode?.mode === 'enforce' ? t('settings.enforce_desc') : t('settings.monitor_desc') }}
            </p>
          </div>
          <button
            v-if="canWrite"
            @click="toggleMode"
            :disabled="switching"
            :class="['px-4 py-2 text-sm font-medium rounded transition-colors disabled:opacity-50', enforceMode?.mode === 'enforce' ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25' : 'bg-red-500/15 text-red-600 dark:text-red-400 hover:bg-red-500/25']"
          >
            {{ switching ? t('settings.switching') : enforceMode?.mode === 'enforce' ? t('settings.switch_to_monitor') : t('settings.switch_to_enforce') }}
          </button>
        </div>
      </div>

      <!-- 2. Appearance -->
      <div class="ng-card">
        <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
          <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.appearance') }}</h2>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
          <!-- Theme -->
          <div class="px-4 py-2.5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/50 md:border-b">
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
          <!-- Language -->
          <div class="px-4 py-2.5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/50 md:border-b">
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

      <!-- 3. Network Settings -->
      <div v-if="sysConfig" class="ng-card">
        <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
          <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.configuration') }}</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{{ t('settings.config_desc') }}</p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0 divide-y divide-slate-200 dark:divide-slate-700 md:divide-y-0">
          <div v-for="s in networkSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50 md:border-b">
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

      <!-- 4. HTTP Settings -->
      <div v-if="sysConfig" class="ng-card">
        <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
          <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">HTTP</h2>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0 divide-y divide-slate-200 dark:divide-slate-700 md:divide-y-0">
          <div v-for="s in httpSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50 md:border-b">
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

      <!-- 5. SMTP Settings -->
      <div v-if="sysConfig && canWrite" class="ng-card">
        <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
          <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.notification') }}</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{{ t('settings.notification_desc') }}</p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0 divide-y divide-slate-200 dark:divide-slate-700 md:divide-y-0">
          <div v-for="s in smtpSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50 md:border-b">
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
            class="ng-btn ng-btn-primary"
          >{{ testingSmtp ? t('settings.smtp_testing') : t('settings.smtp_test') }}</button>
        </div>
      </div>

      <!-- 6. Inference Settings -->
      <div v-if="sysConfig" class="ng-card">
        <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
          <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.inference_section') }}</h2>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0 divide-y divide-slate-200 dark:divide-slate-700 md:divide-y-0">
          <div v-for="s in inferenceSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50 md:border-b">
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

      <!-- 7. Advanced (collapsible) -->
      <div v-if="sysConfig && canWrite" class="ng-card">
        <div
          class="px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors"
          @click="showAdvanced = !showAdvanced"
        >
          <div>
            <span class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.advanced') }}</span>
            <p class="text-xs text-red-500 dark:text-red-400">{{ t('settings.advanced_warning') }}</p>
          </div>
          <span :class="['text-slate-400 transition-transform', showAdvanced ? 'rotate-180' : '']">&#9660;</span>
        </div>
        <div v-if="showAdvanced" class="border-t border-slate-200 dark:border-slate-700 bg-red-500/5">
          <!-- XDP -->
          <div class="px-4 py-2 bg-slate-50 dark:bg-slate-700/30">
            <span class="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">XDP</span>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
            <div v-for="s in xdpSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
              <div class="px-4 py-2.5 flex items-center justify-between gap-4">
                <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
                <input
                  type="text"
                  :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
                  @input="setEditValue(`${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
                  class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>
          <!-- Traffic Log Path -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
            <div v-for="s in trafficLogPath" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
              <div class="px-4 py-2.5 flex items-center justify-between gap-4">
                <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
                <input
                  type="text"
                  :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
                  @input="setEditValue(`${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
                  class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          <!-- Models -->
          <div class="px-4 py-2 bg-slate-50 dark:bg-slate-700/30 border-t border-slate-200 dark:border-slate-700">
            <span class="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{{ t('settings.models_section') }}</span>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
            <div v-for="s in modelSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
              <div class="px-4 py-2.5 flex items-center justify-between gap-4">
                <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
                <input
                  type="text"
                  :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
                  @input="setEditValue(`${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
                  class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          <!-- Pipeline -->
          <div class="px-4 py-2 bg-slate-50 dark:bg-slate-700/30 border-t border-slate-200 dark:border-slate-700">
            <span class="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{{ t('settings.pipeline_section') }}</span>
            <p class="text-xs text-slate-400 dark:text-slate-500">{{ t('settings.pipeline_desc') }}</p>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
            <div v-for="s in pipelineSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
              <div class="px-4 py-2.5 flex items-center justify-between gap-4">
                <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
                <input
                  type="text"
                  :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
                  @input="setEditValue(`${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
                  class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          <!-- Misc -->
          <div class="px-4 py-2 bg-slate-50 dark:bg-slate-700/30 border-t border-slate-200 dark:border-slate-700">
            <span class="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{{ t('settings.misc_section') }}</span>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
            <div v-for="s in miscSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
              <div class="px-4 py-2.5 flex items-center justify-between gap-4">
                <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
                <input
                  type="text"
                  :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
                  @input="setEditValue(`${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
                  class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Save button (global) -->
      <div v-if="canWrite && hasEdits" class="flex justify-end">
        <button
          @click="saveConfig"
          :disabled="savingConfig"
          class="px-4 py-2 text-sm font-medium rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50 transition-colors"
        >{{ savingConfig ? t('common.saving') : t('settings.save_config') }}</button>
      </div>
    </div>

    <!-- Unsaved changes dialog -->
    <ConfirmDialog
      :is-open="showLeaveDialog"
      :title="t('settings.unsaved_title', '未儲存的變更')"
      :message="t('settings.unsaved_warning')"
      :confirm-label="t('settings.leave', '離開')"
      variant="warning"
      @close="cancelLeave"
      @confirm="confirmLeave"
    />
  </div>
</template>
