<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useWebSocketStore } from '@/stores/websocket'
import type { SystemHealthData } from '@/types/HomeTypes'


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
    case 'good': return { color: 'text-emerald-600 dark:text-emerald-400' }
    case 'warning': return { color: 'text-amber-600 dark:text-amber-400' }
    case 'critical': return { color: 'text-red-600 dark:text-red-400' }
    default: return { color: 'text-slate-400' }
  }
}

withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })

const { t } = useI18n()
const wsStore = useWebSocketStore()

const systemHealth = ref<SystemHealthData | null>(null)
const isLoading = ref(false)
const error = ref<string | null>(null)
const isPaused = ref(false)
const lastUpdateTime = ref<Date | null>(null)
const connectionStatus = ref<'connecting' | 'connected' | 'error'>('connecting')
const currentTime = ref(new Date())

let clockTimer: ReturnType<typeof setInterval> | null = null
onMounted(() => { clockTimer = setInterval(() => { currentTime.value = new Date() }, 1000) })
onUnmounted(() => { if (clockTimer) clearInterval(clockTimer) })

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
          ingress: parsed.network_stats?.ingress || null,
          egress: parsed.network_stats?.egress || null,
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


const networkInterfaces = computed(() => {
  const all = [
    { key: 'ingress' as const, name: t('home.ingress_network'), icon: 'fa-solid fa-arrow-down', color: 'text-blue-600' },
    { key: 'egress' as const, name: t('home.egress_network'), icon: 'fa-solid fa-arrow-up', color: 'text-green-600' },
  ]
  if (!systemHealth.value) return all
  return all.filter(iface => systemHealth.value!.network_stats[iface.key] != null)
})

function getProgressBarColor(status: string) {
  return status === 'good' ? 'bg-emerald-500' : status === 'warning' ? 'bg-amber-500' : 'bg-red-500'
}
</script>

<template>
  <!-- Loading -->
  <div v-if="isLoading && !systemHealth" class="space-y-4">
    <div class="grid grid-cols-3 gap-4">
      <div v-for="i in 3" :key="i" class="ng-card p-4">
        <div class="ng-skeleton h-3 w-20 mb-3" />
        <div class="ng-skeleton h-7 w-16 mb-2" />
        <div class="ng-skeleton h-1 w-full rounded-full" />
      </div>
    </div>
  </div>


  <div v-else class="space-y-4">
    <!-- Controls -->
    <div class="flex items-center gap-3 flex-wrap">
      <div class="flex items-center gap-2 px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/50">
        <div :class="['w-1.5 h-1.5 rounded-full', error ? 'bg-red-500' : systemHealth ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500']" />
        <span class="text-xs font-medium text-slate-700 dark:text-slate-200">{{ error ? t('home.system_error') : systemHealth ? t('home.system_normal') : t('home.connecting') }}</span>
      </div>
      <button :class="['px-3 py-1.5 text-xs font-medium rounded transition-colors', isPaused ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/15 text-amber-600 dark:text-amber-400']" @click="isPaused = !isPaused">
        <font-awesome-icon :icon="isPaused ? 'fa-solid fa-play' : 'fa-solid fa-pause'" class="mr-1" />
        {{ isPaused ? t('home.resume') : t('home.pause') }}
      </button>
      <div v-if="lastUpdateTime" class="text-xs text-slate-500 ml-auto">{{ t('home.last_updated', { time: lastUpdateTime.toLocaleTimeString() }) }}</div>
    </div>

    <!-- Error -->
    <div v-if="error" class="ng-card p-3 border-red-500/20 bg-red-500/5 text-red-400 text-xs flex items-center gap-2">
      <font-awesome-icon icon="fa-solid fa-triangle-exclamation" />
      {{ t('home.error_loading', { error }) }}
    </div>

    <!-- Health Metrics -->
    <div v-if="healthMetrics.length > 0" class="grid grid-cols-3 gap-4">
      <div v-for="metric in healthMetrics" :key="metric.name" class="ng-card p-4">
        <p class="ng-stat-label mb-1">{{ metric.name }}</p>
        <p :class="['ng-stat-value', getStatusColor(metric.status).color]">
          {{ typeof metric.value === 'number' ? metric.value.toFixed(1) : metric.value }}
          <span class="text-sm text-slate-500">{{ metric.unit }}</span>
        </p>
        <div class="mt-2 w-full rounded-full h-1 bg-slate-200 dark:bg-slate-700">
          <div :class="['h-1 rounded-full transition-all duration-500', getProgressBarColor(metric.status)]" :style="{ width: `${metric.name === t('home.system_temperature') ? Math.min((metric.value / 100) * 100, 100) : metric.value}%` }" />
        </div>
        <p v-if="metric.description" class="text-xs text-slate-500 mt-1.5">{{ metric.description }}</p>
        <span :class="['text-xs uppercase tracking-wide font-medium', getStatusColor(metric.status).color]">
          {{ metric.status === 'good' ? t('home.status_normal') : metric.status === 'warning' ? t('home.status_warn') : t('home.status_urgent') }}
        </span>
      </div>
    </div>

    <!-- System Info -->
    <div v-if="systemHealth" class="ng-card">
      <div class="ng-card-header">
        <font-awesome-icon icon="fa-solid fa-server" class="text-xs text-blue-500" />
        <h2>{{ t('home.system_info.title') }}</h2>
      </div>
      <div class="divide-y divide-slate-200/50 dark:divide-slate-700/50">
        <div class="px-4 py-2.5 flex justify-between text-sm"><span class="text-slate-500 dark:text-slate-400">{{ t('home.system_info.system') }}</span><span class="text-slate-700 dark:text-slate-200 font-mono text-xs">{{ systemHealth.system_info.os_name }} {{ systemHealth.system_info.os_version }}</span></div>
        <template v-if="systemHealth.cpu_details">
          <div class="px-4 py-2.5 flex justify-between text-sm"><span class="text-slate-500 dark:text-slate-400">{{ t('home.system_info.cpu_model') }}</span><span class="text-slate-700 dark:text-slate-200 font-mono text-xs">{{ systemHealth.cpu_details.cpu_brand }}</span></div>
          <div class="px-4 py-2.5 flex justify-between text-sm"><span class="text-slate-500 dark:text-slate-400">{{ t('home.system_info.cpu_cores') }}</span><span class="text-slate-700 dark:text-slate-200 font-mono text-xs">{{ systemHealth.cpu_details.core_count }}</span></div>
        </template>
        <div class="px-4 py-2.5 flex justify-between text-sm"><span class="text-slate-500 dark:text-slate-400">{{ t('home.system_info.ram_size') }}</span><span class="text-slate-700 dark:text-slate-200 font-mono text-xs">{{ formatBytes(systemHealth.memory_usage.total) }}</span></div>
        <div v-if="systemHealth.uptime_seconds" class="px-4 py-2.5 flex justify-between text-sm"><span class="text-slate-500 dark:text-slate-400">{{ t('home.system_info.uptime') }}</span><span class="text-slate-700 dark:text-slate-200 font-mono text-xs">{{ formatUptimeFromSeconds(systemHealth.uptime_seconds, t) }}</span></div>
      </div>
    </div>

    <!-- Network Interfaces -->
    <div v-if="systemHealth" class="ng-card">
      <div class="ng-card-header">
        <font-awesome-icon icon="fa-solid fa-wifi" class="text-xs text-blue-500" />
        <h2>{{ t('home.network_interface_status') }}</h2>
      </div>
      <div class="divide-y divide-slate-200/50 dark:divide-slate-700/50">
        <div v-for="iface in networkInterfaces" :key="iface.key" class="px-4 py-3">
          <div class="flex items-center gap-2 mb-2">
            <font-awesome-icon :icon="iface.icon" :class="iface.color" class="text-xs" />
            <span class="text-sm font-medium text-slate-700 dark:text-slate-200">{{ iface.name }}</span>
            <span class="text-xs text-slate-500">({{ (systemHealth.network_stats as any)[iface.key].interface }})</span>
          </div>
          <div class="grid grid-cols-2 gap-4 text-xs">
            <div>
              <span class="text-slate-500">{{ t('home.received') }}</span>
              <span class="ml-2 font-mono text-slate-700 dark:text-slate-200">{{ formatBytes((systemHealth.network_stats as any)[iface.key].bytes_received) }}</span>
              <span class="ml-1 text-slate-600">{{ (systemHealth.network_stats as any)[iface.key].packets_received.toLocaleString() }} pkts</span>
            </div>
            <div>
              <span class="text-slate-500">{{ t('home.transmitted') }}</span>
              <span class="ml-2 font-mono text-slate-700 dark:text-slate-200">{{ formatBytes((systemHealth.network_stats as any)[iface.key].bytes_transmitted) }}</span>
              <span class="ml-1 text-slate-600">{{ (systemHealth.network_stats as any)[iface.key].packets_transmitted.toLocaleString() }} pkts</span>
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
