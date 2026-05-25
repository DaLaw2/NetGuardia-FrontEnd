<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useThemeStore, type Theme } from '@/stores/theme'

interface SystemConfig {
  [key: string]: Record<string, string>
}

const props = defineProps<{
  sysConfig: SystemConfig | null
  editConfig: Record<string, string>
  canWrite: boolean
  enforceMode: string | null
  pendingEnforceMode: string | null
  logLevel: string
  pendingLogLevel: string | null
  pendingTheme: Theme | null
  pendingLang: string | null
  shuttingDown: boolean
  restarting: boolean
}>()

const emit = defineEmits<{
  setEditValue: [key: string, value: string]
  bufferEnforceMode: [mode: string]
  bufferLogLevel: [level: string]
  changeTheme: [theme: Theme]
  changeLanguage: [lang: string]
  shutdown: []
  restart: []
}>()

const { t, locale } = useI18n()
const themeStore = useThemeStore()

const httpSettings = computed(() => [
  { section: 'http', key: 'http_port', label: t('settings.cfg_http_port') },
  { section: 'http', key: 'session_expiry_hours', label: t('settings.cfg_session_expiry') },
  { section: 'http', key: 'session_idle_timeout_minutes', label: t('settings.cfg_session_idle_timeout') },
])

function getConfigValue(section: string, key: string): string {
  return (props.sysConfig as any)?.[section]?.[key] || ''
}

function getForceHttps(): boolean {
  const editVal = props.editConfig['http.force_https']
  if (editVal !== undefined) return editVal === 'true'
  return getConfigValue('http', 'force_https') === 'true'
}

const displayEnforceMode = computed(() => props.pendingEnforceMode ?? props.enforceMode)
</script>

<template>
  <!-- Enforce Mode -->
  <div class="ng-card">
    <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
      <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.enforce_mode') }}</h2>
    </div>
    <div class="px-4 py-4 flex items-center justify-between">
      <div>
        <div class="flex items-center gap-2">
          <span :class="['inline-block w-2 h-2 rounded-full', {
            'bg-green-400': displayEnforceMode === 'enforce',
            'bg-amber-400': displayEnforceMode === 'ml_only',
            'bg-slate-400': displayEnforceMode === 'monitor'
          }]" />
          <span class="text-sm font-medium text-slate-800 dark:text-slate-200">
            {{ displayEnforceMode === 'enforce' ? t('settings.enforce') : displayEnforceMode === 'ml_only' ? t('settings.ml_only') : t('settings.monitor') }}
          </span>
        </div>
        <p class="text-xs text-slate-500 mt-1">
          {{ displayEnforceMode === 'enforce' ? t('settings.enforce_desc') : displayEnforceMode === 'ml_only' ? t('settings.ml_only_desc') : t('settings.monitor_desc') }}
        </p>
      </div>
      <select
        v-if="canWrite"
        :value="displayEnforceMode"
        @change="emit('bufferEnforceMode', ($event.target as HTMLSelectElement).value)"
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
            @click="emit('changeTheme', opt.value as Theme)"
            :class="['px-3 py-1.5 text-xs font-medium transition-colors', (pendingTheme ?? themeStore.theme) === opt.value ? 'bg-blue-500 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600']"
          >{{ opt.label }}</button>
        </div>
      </div>
      <div class="px-4 py-2.5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/50">
        <span class="text-sm text-slate-500 dark:text-slate-400">{{ t('settings.language') }}</span>
        <select
          :value="pendingLang ?? locale"
          @change="emit('changeLanguage', ($event.target as HTMLSelectElement).value)"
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
            @input="emit('setEditValue', `${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
            class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <span v-else class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ getConfigValue(s.section, s.key) || '—' }}</span>
        </div>
      </div>
      <!-- Force HTTPS toggle -->
      <div class="border-b border-slate-200 dark:border-slate-800/50">
        <div class="px-4 py-2.5 flex items-center justify-between gap-4">
          <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ t('settings.cfg_force_https', 'Force HTTPS') }}</span>
          <button
            v-if="canWrite"
            @click="emit('setEditValue', 'http.force_https', getForceHttps() ? 'false' : 'true')"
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
        @change="emit('bufferLogLevel', ($event.target as HTMLSelectElement).value)"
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
        @click="emit('restart')"
        :disabled="restarting || shuttingDown"
        class="px-4 py-2 text-sm font-medium rounded bg-amber-500 text-white hover:bg-amber-600 disabled:opacity-50 transition-colors flex items-center gap-2"
      >
        <font-awesome-icon icon="fa-solid fa-rotate" class="text-xs" />
        {{ restarting ? t('settings.restarting') : t('settings.restart') }}
      </button>
      <button
        @click="emit('shutdown')"
        :disabled="shuttingDown || restarting"
        class="px-4 py-2 text-sm font-medium rounded bg-red-500 text-white hover:bg-red-600 disabled:opacity-50 transition-colors flex items-center gap-2"
      >
        <font-awesome-icon icon="fa-solid fa-power-off" class="text-xs" />
        {{ shuttingDown ? t('settings.shutting_down') : t('settings.shutdown') }}
      </button>
    </div>
  </div>
</template>
