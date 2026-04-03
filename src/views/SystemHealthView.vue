<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useThemeStore } from '@/stores/theme'
import { useWebSocketStore } from '@/stores/websocket'

// --- Types ---
interface CpuCore { core_id: number; usage_percent: number; frequency: number }
interface CpuDetails { cpu_brand: string; core_count: number; cpu_usage: number; cpu_frequency: number; cores: CpuCore[] }
interface MemoryUsage { total: number; used: number; available: number; usage_percent: number; swap_total: number; swap_used: number }
interface NetworkInterface { interface: string; bytes_received: number; bytes_transmitted: number; packets_received: number; packets_transmitted: number; errors_received: number; errors_transmitted: number }
interface NetworkStats { ingress: NetworkInterface; egress: NetworkInterface; management: NetworkInterface }
interface LoadAverage { one_minute: number; five_minute: number; fifteen_minute: number }
interface SystemInfo { kernel_version: string; os_name: string; os_version: string; architecture: string; total_processes: number }
interface SystemHealthData {
  timestamp: number; boot_time?: number; uptime_seconds?: number
  system_info: SystemInfo; cpu_details?: CpuDetails; memory_usage: MemoryUsage
  network_stats: NetworkStats; load_average: LoadAverage | null; temperature: number
}

// --- Helpers ---
const reloadPage = () => window.location.reload()

const formatBytes = (bytes: number): string => {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  if (bytes === 0) return '0 B'
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`
}

const formatUptimeFromSeconds = (seconds: number, t: (key: string, opts?: any) => string): string => {
  const days = Math.floor(seconds / (24 * 3600))
  const hours = Math.floor((seconds % (24 * 3600)) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (days > 0) return t('home.uptime_days', { days, hours, minutes })
  if (hours > 0) return t('home.uptime_hours', { hours, minutes })
  return t('home.uptime_minutes', { minutes })
}

const getStatusFromValue = (value: number, type: 'cpu' | 'memory' | 'temperature' | 'load'): 'good' | 'warning' | 'critical' => {
  switch (type) {
    case 'cpu': return value < 50 ? 'good' : value < 80 ? 'warning' : 'critical'
    case 'memory': return value < 60 ? 'good' : value < 85 ? 'warning' : 'critical'
    case 'temperature': return value < 45 ? 'good' : value < 70 ? 'warning' : 'critical'
    case 'load': return value < 1.0 ? 'good' : value < 2.0 ? 'warning' : 'critical'
    default: return 'good'
  }
}

const getStatusColor = (status: string) => {
  switch (status) {
    case 'good': return { color: 'text-green-600', bgColor: 'bg-green-100', iconColor: 'text-green-500', dotColor: 'bg-green-500' }
    case 'warning': return { color: 'text-yellow-600', bgColor: 'bg-yellow-100', iconColor: 'text-yellow-500', dotColor: 'bg-yellow-500' }
    case 'critical': return { color: 'text-red-600', bgColor: 'bg-red-100', iconColor: 'text-red-500', dotColor: 'bg-red-500' }
    default: return { color: 'text-gray-600', bgColor: 'bg-gray-100', iconColor: 'text-gray-500', dotColor: 'bg-gray-500' }
  }
}

// --- Setup ---
withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })

const { t } = useI18n()
const themeStore = useThemeStore()
const wsStore = useWebSocketStore()
const isDark = computed(() => themeStore.isDark)

const systemHealth = ref<SystemHealthData | null>(null)
const isLoading = ref(false)
const error = ref<string | null>(null)
const isPaused = ref(false)
const lastUpdateTime = ref<Date | null>(null)
const connectionStatus = ref<'connecting' | 'connected' | 'error'>('connecting')
const currentTime = ref(new Date())

// Modal
const modalState = ref<{ isOpen: boolean; type: 'cpu' | 'memory' | 'temperature' | null }>({ isOpen: false, type: null })

let clockTimer: ReturnType<typeof setInterval> | null = null
onMounted(() => { clockTimer = setInterval(() => { currentTime.value = new Date() }, 1000) })
onUnmounted(() => { if (clockTimer) clearInterval(clockTimer) })

// Process WS data
function processSystemHealthData(rawData: any) {
  if (isPaused.value) return
  try {
    const parsed = typeof rawData === 'object' ? rawData : JSON.parse(rawData)
    if (parsed && typeof parsed === 'object') {
      const healthData: SystemHealthData = {
        timestamp: parsed.timestamp || Date.now() / 1000,
        boot_time: parsed.boot_time,
        uptime_seconds: parsed.uptime_seconds,
        system_info: {
          kernel_version: parsed.system_info?.kernel_version || 'Unknown', os_name: parsed.system_info?.os_name || 'Unknown',
          os_version: parsed.system_info?.os_version || 'Unknown', architecture: parsed.system_info?.architecture || 'Unknown',
          total_processes: parsed.system_info?.total_processes || 0,
        },
        cpu_details: parsed.cpu_details ? {
          cpu_brand: parsed.cpu_details.cpu_brand || 'Unknown', core_count: parsed.cpu_details.core_count || 0,
          cpu_usage: parsed.cpu_details.cpu_usage || 0, cpu_frequency: parsed.cpu_details.cpu_frequency || 0,
          cores: parsed.cpu_details.cores || [],
        } : undefined,
        memory_usage: {
          total: parsed.memory_usage?.total || 0, used: parsed.memory_usage?.used || 0,
          available: parsed.memory_usage?.available || 0, usage_percent: parsed.memory_usage?.usage_percent || 0,
          swap_total: parsed.memory_usage?.swap_total || 0, swap_used: parsed.memory_usage?.swap_used || 0,
        },
        network_stats: {
          ingress: parsed.network_stats?.ingress || { interface: 'Unknown', bytes_received: 0, bytes_transmitted: 0, packets_received: 0, packets_transmitted: 0, errors_received: 0, errors_transmitted: 0 },
          egress: parsed.network_stats?.egress || { interface: 'Unknown', bytes_received: 0, bytes_transmitted: 0, packets_received: 0, packets_transmitted: 0, errors_received: 0, errors_transmitted: 0 },
          management: parsed.network_stats?.management || { interface: 'Unknown', bytes_received: 0, bytes_transmitted: 0, packets_received: 0, packets_transmitted: 0, errors_received: 0, errors_transmitted: 0 },
        },
        load_average: parsed.load_average || null,
        temperature: parsed.temperature || 0,
      }
      systemHealth.value = healthData
      lastUpdateTime.value = new Date()
      connectionStatus.value = 'connected'
      isLoading.value = false
    }
  } catch (e) { console.error('Error processing system health data:', e) }
}

watch(() => wsStore.healthData, (data) => {
  if (data === null || data === undefined) return
  processSystemHealthData(data)
}, { immediate: true })

// Health metrics
const healthMetrics = computed(() => {
  if (!systemHealth.value) return []
  const cpu = systemHealth.value.cpu_details?.cpu_usage || 0
  const mem = systemHealth.value.memory_usage.usage_percent
  const temp = systemHealth.value.temperature
  return [
    { name: t('home.cpu_usage'), value: cpu, unit: '%', status: getStatusFromValue(cpu, 'cpu'), icon: 'fa-solid fa-microchip', description: t('home.processor_load'), type: 'cpu' as const },
    { name: t('home.memory_usage'), value: mem, unit: '%', status: getStatusFromValue(mem, 'memory'), icon: 'fa-solid fa-memory', description: t('home.used_of_total', { used: formatBytes(systemHealth.value.memory_usage.used), total: formatBytes(systemHealth.value.memory_usage.total) }), type: 'memory' as const },
    { name: t('home.system_temperature'), value: temp, unit: '\u00B0C', status: getStatusFromValue(temp, 'temperature'), icon: 'fa-solid fa-temperature-half', description: t('home.hardware_temperature'), type: 'temperature' as const },
  ]
})

function handleCardClick(type: 'cpu' | 'memory' | 'temperature') { modalState.value = { isOpen: true, type } }
function closeModal() { modalState.value = { isOpen: false, type: null } }

// Network interfaces
const networkInterfaces = computed(() => [
  { key: 'ingress', name: t('home.ingress_network'), icon: 'fa-solid fa-arrow-down', color: 'text-blue-600' },
  { key: 'egress', name: t('home.egress_network'), icon: 'fa-solid fa-arrow-up', color: 'text-green-600' },
])

function getProgressBarColor(status: string) {
  return status === 'good' ? 'bg-green-500' : status === 'warning' ? 'bg-yellow-500' : 'bg-red-500'
}

function getBorderColor(status: string) {
  return status === 'good' ? '#10b981' : status === 'warning' ? '#f59e0b' : '#ef4444'
}
</script>

<template>
  <!-- Loading -->
  <div v-if="isLoading && !systemHealth" class="w-full min-h-[calc(100vh-4rem)] p-6">
    <div class="mb-8">
      <div class="ng-skeleton h-7 w-48 mb-2" />
      <div class="ng-skeleton h-4 w-64" />
    </div>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
      <div v-for="i in 3" :key="i" class="ng-card rounded-lg p-6 border-l-4 border-l-slate-300 dark:border-l-slate-600">
        <div class="flex items-center justify-between">
          <div class="flex-1">
            <div class="ng-skeleton h-3 w-24 mb-3" />
            <div class="ng-skeleton h-8 w-20 mb-2" />
            <div class="ng-skeleton h-3 w-32 mb-3" />
            <div class="ng-skeleton h-1.5 w-3/4 rounded-full mb-2" />
            <div class="ng-skeleton h-3 w-16" />
          </div>
          <div class="ng-skeleton w-12 h-12 rounded-lg" />
        </div>
      </div>
    </div>
  </div>

  <div v-else>
    <!-- Modal -->
    <Teleport to="body">
      <Transition name="fade">
        <div v-if="modalState.isOpen && systemHealth" class="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-sm bg-black/30 p-4" @click="closeModal">
          <div class="rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden bg-white dark:bg-[#111827]" @click.stop>
            <!-- Modal Header -->
            <div class="sticky top-0 border-b border-slate-200 px-6 py-4 rounded-t-xl bg-white dark:bg-[#111827]">
              <div class="flex items-center justify-between">
                <h2 :class="['text-2xl font-bold flex items-center', modalState.type === 'cpu' ? 'text-blue-600' : modalState.type === 'memory' ? 'text-green-600' : 'text-orange-600']">
                  <font-awesome-icon :icon="modalState.type === 'cpu' ? 'fa-solid fa-microchip' : modalState.type === 'memory' ? 'fa-solid fa-memory' : 'fa-solid fa-temperature-half'" class="mr-3" />
                  {{ modalState.type === 'cpu' ? t('home.cpu_details.title') : modalState.type === 'memory' ? t('home.memory_details.title') : t('home.temperature_details.title') }}
                </h2>
                <button class="text-gray-400 hover:text-gray-600 transition-colors p-2" @click="closeModal">
                  <font-awesome-icon icon="fa-solid fa-xmark" class="text-xl" />
                </button>
              </div>
            </div>
            <!-- Modal Content -->
            <div class="p-6 overflow-y-auto max-h-[calc(90vh-64px)]">
              <!-- CPU Details -->
              <template v-if="modalState.type === 'cpu'">
                <div class="space-y-6">
                  <div :class="['rounded-lg p-4', isDark ? 'bg-slate-800' : 'bg-blue-50']">
                    <h4 :class="['font-semibold mb-3 flex items-center', isDark ? 'text-slate-200' : 'text-slate-900']">
                      <font-awesome-icon icon="fa-solid fa-microchip" :class="['mr-2', isDark ? 'text-blue-400' : 'text-blue-900']" />
                      {{ t('home.cpu_details.processor_info') }}
                    </h4>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                      <div><span :class="isDark ? 'text-slate-300' : 'text-slate-600'">{{ t('home.cpu_details.processor_model') }}</span><div :class="['font-medium', isDark ? 'text-slate-200' : 'text-slate-900']">{{ systemHealth!.cpu_details?.cpu_brand }}</div></div>
                      <div><span :class="isDark ? 'text-slate-300' : 'text-slate-600'">{{ t('home.cpu_details.core_count') }}</span><div :class="['font-medium', isDark ? 'text-slate-200' : 'text-slate-900']">{{ systemHealth!.cpu_details?.core_count }} {{ t('home.cpu_details.cores_unit') }}</div></div>
                      <div><span :class="isDark ? 'text-slate-300' : 'text-slate-600'">{{ t('home.cpu_details.base_frequency') }}</span><div :class="['font-medium', isDark ? 'text-slate-200' : 'text-slate-900']">{{ systemHealth!.cpu_details?.cpu_frequency }} MHz</div></div>
                      <div><span :class="isDark ? 'text-slate-300' : 'text-slate-600'">{{ t('home.cpu_details.overall_usage') }}</span><div :class="['font-medium', isDark ? 'text-slate-200' : 'text-slate-900']">{{ systemHealth!.cpu_details?.cpu_usage.toFixed(1) }}%</div></div>
                    </div>
                  </div>
                  <div v-if="systemHealth!.cpu_details?.cores" :class="['rounded-lg p-4', isDark ? 'bg-slate-800' : 'bg-blue-50']">
                    <h4 :class="['font-semibold mb-3 flex items-center', isDark ? 'text-slate-200' : 'text-slate-900']">
                      <font-awesome-icon icon="fa-solid fa-gauge-high" :class="['mr-2', isDark ? 'text-purple-400' : 'text-purple-600']" />
                      {{ t('home.cpu_details.usage_per_core') }}
                    </h4>
                    <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                      <div v-for="core in systemHealth!.cpu_details!.cores" :key="core.core_id" :class="['rounded-lg p-3 border border-slate-200', isDark ? 'bg-gray-700' : 'bg-white']">
                        <div class="flex justify-between items-center mb-2">
                          <span :class="['text-sm font-medium', isDark ? 'text-slate-300' : 'text-slate-700']">{{ t('home.cpu_details.core', { id: core.core_id }) }}</span>
                          <span :class="['text-xs px-2 py-1 rounded-full', getStatusColor(getStatusFromValue(core.usage_percent, 'cpu')).bgColor, getStatusColor(getStatusFromValue(core.usage_percent, 'cpu')).color]">{{ core.usage_percent.toFixed(1) }}%</span>
                        </div>
                        <div :class="['w-full rounded-full h-2 mb-2', isDark ? 'bg-gray-500' : 'bg-gray-200']">
                          <div :class="['h-2 rounded-full transition-all duration-300', getProgressBarColor(getStatusFromValue(core.usage_percent, 'cpu'))]" :style="{ width: `${Math.min(core.usage_percent, 100)}%` }" />
                        </div>
                        <div :class="['text-xs text-center', isDark ? 'text-slate-400' : 'text-slate-500']">{{ core.frequency }} MHz</div>
                      </div>
                    </div>
                  </div>
                  <div v-if="systemHealth!.load_average" :class="['rounded-lg p-4', isDark ? 'bg-slate-800' : 'bg-blue-50']">
                    <h4 :class="['font-semibold mb-3 flex items-center', isDark ? 'text-slate-200' : 'text-slate-900']">
                      <font-awesome-icon icon="fa-solid fa-weight-hanging" :class="['mr-2', isDark ? 'text-yellow-400' : 'text-yellow-900']" />
                      {{ t('home.cpu_details.system_load_avg') }}
                    </h4>
                    <div class="grid grid-cols-3 gap-4">
                      <div v-for="load in [{ label: t('home.cpu_details.load_1min'), value: systemHealth!.load_average!.one_minute }, { label: t('home.cpu_details.load_5min'), value: systemHealth!.load_average!.five_minute }, { label: t('home.cpu_details.load_15min'), value: systemHealth!.load_average!.fifteen_minute }]" :key="load.label" :class="['rounded-lg p-3 text-center border border-slate-200', isDark ? 'bg-gray-700' : 'bg-white']">
                        <div :class="['text-sm mb-1', isDark ? 'text-slate-400' : 'text-slate-600']">{{ load.label }}</div>
                        <div :class="['text-lg font-bold mb-2', isDark ? 'text-slate-200' : 'text-slate-900']">{{ load.value.toFixed(2) }}</div>
                        <div :class="['w-full rounded-full h-2 mb-2', isDark ? 'bg-gray-500' : 'bg-gray-200']">
                          <div :class="['h-2 rounded-full transition-all duration-300', getProgressBarColor(getStatusFromValue(load.value, 'load'))]" :style="{ width: `${Math.min(load.value * 33, 100)}%` }" />
                        </div>
                        <div :class="['text-xs px-2 py-1 rounded-full', getStatusColor(getStatusFromValue(load.value, 'load')).bgColor, getStatusColor(getStatusFromValue(load.value, 'load')).color]">
                          {{ getStatusFromValue(load.value, 'load') === 'good' ? t('home.status_normal') : getStatusFromValue(load.value, 'load') === 'warning' ? t('home.status_warning') : t('home.status_overloaded') }}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </template>

              <!-- Memory Details -->
              <template v-if="modalState.type === 'memory'">
                <div class="space-y-6">
                  <div :class="['rounded-lg p-4', isDark ? 'bg-slate-800' : 'bg-blue-50']">
                    <h4 :class="['font-semibold mb-4 flex items-center', isDark ? 'text-slate-200' : 'text-slate-900']">
                      <font-awesome-icon icon="fa-solid fa-memory" :class="['mr-2', isDark ? 'text-green-400' : 'text-green-900']" />
                      {{ t('home.memory_details.physical_memory') }}
                    </h4>
                    <div class="flex items-center justify-center mb-4">
                      <div class="relative w-32 h-32">
                        <svg class="w-32 h-32 transform -rotate-90" viewBox="0 0 100 100">
                          <circle cx="50" cy="50" r="45" :stroke="isDark ? '#6a7282' : '#e5e7eb'" stroke-width="8" fill="none" />
                          <circle cx="50" cy="50" r="45" :stroke="systemHealth!.memory_usage.usage_percent < 60 ? '#10b981' : systemHealth!.memory_usage.usage_percent < 85 ? '#f59e0b' : '#ef4444'" stroke-width="8" fill="none" stroke-linecap="round" :stroke-dasharray="`${(systemHealth!.memory_usage.usage_percent / 100) * 283} 283`" class="transition-all duration-500" />
                        </svg>
                        <div class="absolute inset-0 flex items-center justify-center">
                          <div class="text-center">
                            <div :class="['text-xl font-bold', isDark ? 'text-slate-200' : 'text-slate-900']">{{ systemHealth!.memory_usage.usage_percent.toFixed(1) }}%</div>
                            <div :class="['text-xs', isDark ? 'text-slate-400' : 'text-slate-500']">{{ t('home.memory_details.used') }}</div>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div class="grid grid-cols-2 gap-4 text-sm">
                      <div :class="['rounded-lg p-3', isDark ? 'bg-slate-800' : 'bg-blue-50']"><div :class="isDark ? 'text-slate-300' : 'text-slate-600'">{{ t('home.memory_details.total_capacity') }}</div><div :class="['font-semibold', isDark ? 'text-slate-200' : 'text-slate-900']">{{ formatBytes(systemHealth!.memory_usage.total) }}</div></div>
                      <div :class="['rounded-lg p-3', isDark ? 'bg-slate-800' : 'bg-blue-50']"><div :class="isDark ? 'text-slate-300' : 'text-slate-600'">{{ t('home.memory_details.used') }}</div><div :class="['font-semibold', isDark ? 'text-slate-300' : 'text-slate-600']">{{ formatBytes(systemHealth!.memory_usage.used) }}</div></div>
                      <div :class="['rounded-lg p-3', isDark ? 'bg-slate-800' : 'bg-blue-50']"><div :class="isDark ? 'text-slate-300' : 'text-slate-600'">{{ t('home.memory_details.available') }}</div><div :class="['font-semibold', isDark ? 'text-slate-300' : 'text-slate-600']">{{ formatBytes(systemHealth!.memory_usage.available) }}</div></div>
                      <div :class="['rounded-lg p-3', isDark ? 'bg-slate-800' : 'bg-blue-50']"><div :class="isDark ? 'text-slate-300' : 'text-slate-600'">{{ t('home.memory_details.usage') }}</div><div :class="['font-semibold', systemHealth!.memory_usage.usage_percent < 60 ? 'text-green-600' : systemHealth!.memory_usage.usage_percent < 85 ? 'text-yellow-600' : 'text-red-600']">{{ systemHealth!.memory_usage.usage_percent.toFixed(1) }}%</div></div>
                    </div>
                  </div>
                  <div v-if="systemHealth!.memory_usage.swap_total > 0" :class="['rounded-lg p-4', isDark ? 'bg-slate-800' : 'bg-blue-50']">
                    <h4 :class="['font-semibold mb-3 flex items-center', isDark ? 'text-slate-200' : 'text-slate-900']">
                      <font-awesome-icon icon="fa-solid fa-hard-drive" :class="['mr-2', isDark ? 'text-blue-400' : 'text-blue-900']" />
                      {{ t('home.memory_details.swap') }}
                    </h4>
                    <div class="mb-3">
                      <div class="flex justify-between text-sm mb-2">
                        <span :class="isDark ? 'text-slate-300' : 'text-slate-600'">{{ t('home.memory_details.usage') }}</span>
                        <span :class="['font-medium', isDark ? 'text-slate-300' : 'text-slate-700']">{{ (systemHealth!.memory_usage.swap_total > 0 ? (systemHealth!.memory_usage.swap_used / systemHealth!.memory_usage.swap_total) * 100 : 0).toFixed(1) }}%</span>
                      </div>
                      <div :class="['w-full rounded-full h-3', isDark ? 'bg-gray-500' : 'bg-gray-200']">
                        <div :class="['h-3 rounded-full transition-all duration-300', (() => { const pct = systemHealth!.memory_usage.swap_total > 0 ? (systemHealth!.memory_usage.swap_used / systemHealth!.memory_usage.swap_total) * 100 : 0; return pct < 30 ? 'bg-green-500' : pct < 70 ? 'bg-yellow-500' : 'bg-red-500' })()]" :style="{ width: `${systemHealth!.memory_usage.swap_total > 0 ? (systemHealth!.memory_usage.swap_used / systemHealth!.memory_usage.swap_total) * 100 : 0}%` }" />
                      </div>
                    </div>
                    <div class="grid grid-cols-2 gap-3 text-sm">
                      <div :class="['rounded-lg p-3 border border-slate-200', isDark ? 'bg-gray-700' : 'bg-white']"><div :class="isDark ? 'text-slate-300' : 'text-slate-600'">{{ t('home.memory_details.total_capacity') }}</div><div :class="['font-medium', isDark ? 'text-slate-200' : 'text-slate-900']">{{ formatBytes(systemHealth!.memory_usage.swap_total) }}</div></div>
                      <div :class="['rounded-lg p-3 border border-slate-200', isDark ? 'bg-gray-700' : 'bg-white']"><div :class="isDark ? 'text-slate-300' : 'text-slate-600'">{{ t('home.memory_details.used') }}</div><div :class="['font-medium', isDark ? 'text-slate-200' : 'text-slate-900']">{{ formatBytes(systemHealth!.memory_usage.swap_used) }}</div></div>
                    </div>
                  </div>
                </div>
              </template>

              <!-- Temperature Details -->
              <template v-if="modalState.type === 'temperature'">
                <div class="space-y-6">
                  <div :class="['rounded-lg p-6', isDark ? 'bg-slate-800' : 'bg-blue-50']">
                    <h4 :class="['font-semibold mb-4 flex items-center', isDark ? 'text-slate-200' : 'text-slate-900']">
                      <font-awesome-icon icon="fa-solid fa-temperature-half" :class="['mr-2', isDark ? 'text-orange-400' : 'text-orange-900']" />
                      {{ t('home.temperature_details.current_temp') }}
                    </h4>
                    <div class="text-center mb-6">
                      <div :class="['text-5xl font-bold mb-2', isDark ? 'text-slate-200' : 'text-slate-900']">{{ systemHealth!.temperature.toFixed(1) }}<span class="text-3xl">&deg;C</span></div>
                      <div :class="['inline-flex items-center space-x-2 text-sm px-4 py-2 rounded-full', getStatusColor(getStatusFromValue(systemHealth!.temperature, 'temperature')).bgColor, getStatusColor(getStatusFromValue(systemHealth!.temperature, 'temperature')).color]">
                        <font-awesome-icon :icon="getStatusFromValue(systemHealth!.temperature, 'temperature') === 'good' ? 'fa-solid fa-circle-check' : getStatusFromValue(systemHealth!.temperature, 'temperature') === 'warning' ? 'fa-solid fa-triangle-exclamation' : 'fa-solid fa-fire'" />
                        <span class="font-medium">{{ getStatusFromValue(systemHealth!.temperature, 'temperature') === 'good' ? t('home.temperature_details.normal_temp') : getStatusFromValue(systemHealth!.temperature, 'temperature') === 'warning' ? t('home.temperature_details.high_temp') : t('home.temperature_details.too_high_temp') }}</span>
                      </div>
                    </div>
                    <div class="relative mb-6">
                      <div :class="['relative h-8 rounded-full overflow-hidden', isDark ? 'bg-gray-700' : 'bg-gray-200']">
                        <div class="absolute inset-0 opacity-30" style="background: linear-gradient(to right, #3b82f6 0%, #10b981 20%, #84cc16 40%, #fbbf24 60%, #f97316 80%, #ef4444 100%)" />
                        <div class="absolute inset-y-0 left-0 transition-all duration-500 rounded-full" :style="{ width: `${Math.min((systemHealth!.temperature / 100) * 100, 100)}%`, background: getStatusFromValue(systemHealth!.temperature, 'temperature') === 'good' ? 'linear-gradient(to right, #3b82f6, #10b981)' : getStatusFromValue(systemHealth!.temperature, 'temperature') === 'warning' ? 'linear-gradient(to right, #10b981, #fbbf24, #f97316)' : 'linear-gradient(to right, #fbbf24, #f97316, #ef4444)', boxShadow: '0 0 15px rgba(0,0,0,0.2)' }" />
                      </div>
                      <div class="flex justify-between mt-2 px-1">
                        <div v-for="v in [0, 25, 45, 70, 100]" :key="v" class="flex flex-col items-center">
                          <div :class="['w-0.5 h-2', isDark ? 'bg-gray-500' : 'bg-gray-400']" />
                          <span :class="['text-xs mt-1', isDark ? 'text-slate-400' : 'text-slate-600']">{{ v }}&deg;</span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div :class="['rounded-lg p-4', isDark ? 'bg-slate-800' : 'bg-blue-50']">
                    <div class="grid grid-cols-3 gap-3 text-center text-sm">
                      <div :class="['rounded-lg p-3 border border-slate-200', isDark ? 'bg-gray-700' : 'bg-white']"><div class="flex items-center justify-center mb-2"><div class="w-8 h-2 rounded-full bg-gradient-to-r from-blue-500 to-green-500" /></div><div :class="['font-bold mb-1', isDark ? 'text-green-400' : 'text-green-600']">{{ t('home.temperature_details.normal') }}</div><div :class="['text-xs', isDark ? 'text-slate-400' : 'text-slate-500']">0-45&deg;C</div></div>
                      <div :class="['rounded-lg p-3 border border-slate-200', isDark ? 'bg-gray-700' : 'bg-white']"><div class="flex items-center justify-center mb-2"><div class="w-8 h-2 rounded-full bg-gradient-to-r from-yellow-400 to-orange-500" /></div><div :class="['font-bold mb-1', isDark ? 'text-yellow-400' : 'text-yellow-600']">{{ t('home.temperature_details.warn') }}</div><div :class="['text-xs', isDark ? 'text-slate-400' : 'text-slate-500']">45-70&deg;C</div></div>
                      <div :class="['rounded-lg p-3 border border-slate-200', isDark ? 'bg-gray-700' : 'bg-white']"><div class="flex items-center justify-center mb-2"><div class="w-8 h-2 rounded-full bg-gradient-to-r from-orange-500 to-red-500" /></div><div :class="['font-bold mb-1', isDark ? 'text-red-400' : 'text-red-600']">{{ t('home.temperature_details.danger') }}</div><div :class="['text-xs', isDark ? 'text-slate-400' : 'text-slate-500']">70-100&deg;C</div></div>
                    </div>
                  </div>
                </div>
              </template>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Header -->
    <div class="mb-8">
      <div class="flex items-center justify-between flex-wrap gap-4">
        <div v-if="!embedded">
          <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('nav.system_health') }}</h1>
          <p :class="isDark ? 'text-slate-400' : 'text-slate-600'">{{ t('home.system_info.title') }}</p>
        </div>
        <div class="flex items-center space-x-4">
          <div class="rounded-lg px-3 py-1 flex items-center bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <div :class="['w-3 h-3 rounded-full mr-2', error ? 'bg-red-500' : systemHealth ? 'bg-green-500 animate-pulse' : 'bg-yellow-500']" />
            <span :class="['text-sm font-medium', isDark ? 'text-slate-100' : 'text-slate-900']">
              {{ error ? t('home.system_error') : systemHealth ? t('home.system_normal') : t('home.connecting') }}
            </span>
          </div>
          <button :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors', isPaused ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-orange-100 text-orange-700 hover:bg-orange-200']" @click="isPaused = !isPaused">
            <font-awesome-icon :icon="isPaused ? 'fa-solid fa-play' : 'fa-solid fa-pause'" class="mr-1" />
            {{ isPaused ? t('home.resume') : t('home.pause') }}
          </button>
          <button class="px-3 py-1 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 transition-colors flex items-center space-x-1" @click="reloadPage">
            <font-awesome-icon icon="fa-solid fa-rotate" class="text-xs" />
            <span>{{ t('home.update') }}</span>
          </button>
          <div v-if="lastUpdateTime" :class="['text-xs', isDark ? 'text-slate-400' : 'text-slate-500']">
            {{ t('home.last_updated', { time: lastUpdateTime.toLocaleTimeString() }) }}
          </div>
        </div>
      </div>
    </div>

    <!-- Error -->
    <div v-if="error" :class="['border rounded-lg p-4 mb-6', isDark ? 'bg-red-900/20 border-red-800 text-red-300' : 'bg-red-50 border-red-200 text-red-700']">
      <div class="flex items-center">
        <font-awesome-icon icon="fa-solid fa-triangle-exclamation" class="text-red-500 mr-2" />
        <span class="font-medium">{{ t('home.error_loading', { error }) }}</span>
      </div>
    </div>

    <!-- Health Cards -->
    <div v-if="healthMetrics.length > 0" class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
      <div v-for="metric in healthMetrics" :key="metric.name"
        :class="['rounded-lg p-6 transition-all duration-300 group border-l-4 relative cursor-pointer hover:scale-105 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700']"
        :style="{ borderLeftColor: getBorderColor(metric.status) }"
        @click="handleCardClick(metric.type)"
      >
        <div class="flex items-center justify-between">
          <div class="flex-1">
            <div class="flex items-center space-x-2 mb-1">
              <p :class="['text-sm font-medium', isDark ? 'text-slate-300' : 'text-slate-600']">{{ metric.name }}</p>
              <div :class="['w-2 h-2 rounded-full', getStatusColor(metric.status).dotColor, metric.status === 'good' ? 'animate-pulse' : '']" />
            </div>
            <p :class="['text-2xl font-bold mb-1', isDark ? 'text-slate-200' : 'text-slate-900']">
              {{ typeof metric.value === 'number' ? metric.value.toFixed(1) : metric.value }}
              <span :class="['text-lg ml-1', isDark ? 'text-slate-400' : 'text-slate-500']">{{ metric.unit }}</span>
            </p>
            <p v-if="metric.description" :class="['text-xs', isDark ? 'text-slate-400' : 'text-slate-500']">{{ metric.description }}</p>
            <div class="mt-2 mb-2">
              <div :class="['w-3/4 rounded-full h-1.5', isDark ? 'bg-gray-700' : 'bg-gray-200']">
                <div :class="['h-1.5 rounded-full transition-all duration-500', getProgressBarColor(metric.status)]" :style="{ width: `${metric.name === t('home.system_temperature') ? Math.min((metric.value / 100) * 100, 100) : metric.value}%` }" />
              </div>
            </div>
            <span :class="['text-xs uppercase tracking-wide font-medium', getStatusColor(metric.status).color]">
              {{ metric.status === 'good' ? t('home.status_normal') : metric.status === 'warning' ? t('home.status_warn') : t('home.status_urgent') }}
            </span>
          </div>
          <div :class="[getStatusColor(metric.status).bgColor, 'p-3 rounded-lg group-hover:scale-110 transition-transform duration-300']">
            <font-awesome-icon :icon="metric.icon" :class="[getStatusColor(metric.status).iconColor, 'text-xl']" />
          </div>
        </div>
      </div>
    </div>

    <!-- System Info -->
    <div v-if="systemHealth" class="space-y-8 mb-8">
      <div class="rounded-lg p-6 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
        <h3 :class="['text-lg font-semibold mb-4 flex items-center', isDark ? 'text-slate-200' : 'text-slate-900']">
          <font-awesome-icon icon="fa-solid fa-server" class="mr-2 text-blue-600" />
          {{ t('home.system_info.title') }}
        </h3>
        <div class="max-h-60 overflow-y-auto pr-2 space-y-3">
          <div class="flex justify-between"><span :class="isDark ? 'text-white' : 'text-gray-600'">{{ t('home.system_info.system') }}</span><span :class="['font-medium', isDark ? 'text-white' : 'text-gray-600']">{{ systemHealth.system_info.os_name }} {{ systemHealth.system_info.os_version }} ({{ systemHealth.system_info.architecture }}, {{ systemHealth.system_info.kernel_version }})</span></div>
          <template v-if="systemHealth.cpu_details">
            <div class="flex justify-between"><span :class="isDark ? 'text-white' : 'text-gray-600'">{{ t('home.system_info.cpu_model') }}</span><span :class="['font-medium', isDark ? 'text-white' : 'text-gray-600']">{{ systemHealth.cpu_details.cpu_brand }}</span></div>
            <div class="flex justify-between"><span :class="isDark ? 'text-white' : 'text-gray-600'">{{ t('home.system_info.cpu_cores') }}</span><span :class="['font-medium', isDark ? 'text-white' : 'text-gray-600']">{{ systemHealth.cpu_details.core_count }}</span></div>
            <div class="flex justify-between"><span :class="isDark ? 'text-white' : 'text-gray-600'">{{ t('home.system_info.cpu_frequency') }}</span><span :class="['font-medium', isDark ? 'text-white' : 'text-gray-600']">{{ systemHealth.cpu_details.cpu_frequency }} MHz</span></div>
          </template>
          <div class="flex justify-between"><span :class="isDark ? 'text-white' : 'text-gray-600'">{{ t('home.system_info.ram_size') }}</span><span :class="['font-medium', isDark ? 'text-white' : 'text-gray-600']">{{ formatBytes(systemHealth.memory_usage.total) }}</span></div>
          <div class="flex justify-between"><span :class="isDark ? 'text-white' : 'text-gray-600'">{{ t('home.system_info.system_time') }}</span><span :class="['font-medium', isDark ? 'text-white' : 'text-gray-600']">{{ new Date(systemHealth.timestamp * 1000).toLocaleString('zh-TW') }}</span></div>
          <div v-if="systemHealth.uptime_seconds" class="flex justify-between"><span :class="isDark ? 'text-white' : 'text-gray-600'">{{ t('home.system_info.uptime') }}</span><span :class="['font-medium', isDark ? 'text-white' : 'text-gray-600']">{{ formatUptimeFromSeconds(systemHealth.uptime_seconds, t) }}</span></div>
        </div>
      </div>
    </div>

    <!-- Network Stats -->
    <div v-if="systemHealth" class="space-y-8 mb-8">
      <div class="rounded-lg p-6 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
        <h3 :class="['text-lg font-semibold mb-4 flex items-center', isDark ? 'text-slate-200' : 'text-slate-900']">
          <font-awesome-icon icon="fa-solid fa-wifi" class="mr-2 text-blue-600" />
          {{ t('home.network_interface_status') }}
        </h3>
        <div class="space-y-4">
          <div v-for="iface in networkInterfaces" :key="iface.key" class="border border-slate-200 rounded-lg p-4">
            <div class="flex items-center justify-between mb-3">
              <div class="flex items-center space-x-2">
                <font-awesome-icon :icon="iface.icon" :class="iface.color" />
                <span :class="['font-medium', isDark ? 'text-slate-200' : 'text-slate-900']">{{ iface.name }}</span>
                <span :class="['text-sm', isDark ? 'text-gray-300' : 'text-gray-500']">({{ (systemHealth.network_stats as any)[iface.key].interface }})</span>
              </div>
              <font-awesome-icon :icon="(systemHealth.network_stats as any)[iface.key].errors_received > 0 || (systemHealth.network_stats as any)[iface.key].errors_transmitted > 0 ? 'fa-solid fa-triangle-exclamation' : 'fa-solid fa-circle-check'" :class="(systemHealth.network_stats as any)[iface.key].errors_received > 0 || (systemHealth.network_stats as any)[iface.key].errors_transmitted > 0 ? 'text-yellow-500' : 'text-green-500'" />
            </div>
            <div class="grid grid-cols-2 gap-4 text-sm">
              <div>
                <div :class="isDark ? 'text-white' : 'text-gray-600'">{{ t('home.received') }}</div>
                <div :class="['font-medium', isDark ? 'text-white' : 'text-gray-600']">{{ formatBytes((systemHealth.network_stats as any)[iface.key].bytes_received) }}</div>
                <div :class="['text-xs', isDark ? 'text-slate-400' : 'text-slate-500']">{{ (systemHealth.network_stats as any)[iface.key].packets_received.toLocaleString() }} {{ t('home.packets') }}</div>
              </div>
              <div>
                <div :class="isDark ? 'text-white' : 'text-gray-600'">{{ t('home.transmitted') }}</div>
                <div :class="['font-medium', isDark ? 'text-white' : 'text-gray-600']">{{ formatBytes((systemHealth.network_stats as any)[iface.key].bytes_transmitted) }}</div>
                <div :class="['text-xs', isDark ? 'text-slate-400' : 'text-slate-500']">{{ (systemHealth.network_stats as any)[iface.key].packets_transmitted.toLocaleString() }} {{ t('home.packets') }}</div>
              </div>
            </div>
            <div v-if="(systemHealth.network_stats as any)[iface.key].errors_received > 0 || (systemHealth.network_stats as any)[iface.key].errors_transmitted > 0" class="mt-2 pt-2 border-t border-slate-200">
              <div class="text-sm text-yellow-600">{{ t('home.errors', { received: (systemHealth.network_stats as any)[iface.key].errors_received, transmitted: (systemHealth.network_stats as any)[iface.key].errors_transmitted }) }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.fade-enter-active, .fade-leave-active { transition: opacity 0.2s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
