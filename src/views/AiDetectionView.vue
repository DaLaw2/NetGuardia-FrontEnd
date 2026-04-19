<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useRouter } from 'vue-router'
import { useWebSocketStore } from '@/stores/websocket'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import { getProtocolName } from '@/utils/formatters'
import MlSourcePanel from '@/components/MlSourcePanel.vue'

// --- Types ---
interface AlertLog {
  timestamp: number; flow_key: string; src_ip: string; dst_ip: string
  src_port: number; dst_port: number; protocol: number; is_attack: boolean
  attack_type: string; confidence: number; ae_score: number; rf_score: number; ensemble_score: number
}

interface PriorityInfo { color: string; bgColor: string; icon: string; label: string }

// --- Helpers ---

const UPDATE_INTERVALS = [
  { label: 'immediate', value: 0 }, { label: '1s', value: 1000 },
  { label: '3s', value: 3000 }, { label: '5s', value: 5000 },
  { label: '10s', value: 10000 },
]

const formatTimestamp = (timestamp: number): string => {
  if (!timestamp) return 'N/A'
  const date = new Date(timestamp * 1000)
  return date.toLocaleString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

const parseAILogData = (rawData: any): AlertLog | null => {
  try {
    const data = typeof rawData === 'string' ? JSON.parse(rawData) : rawData
    if (!data || typeof data !== 'object') return null
    return {
      timestamp: data.timestamp || 0, flow_key: data.flow_key || '',
      src_ip: data.src_ip || 'Unknown', dst_ip: data.dst_ip || 'Unknown',
      src_port: data.src_port || 0, dst_port: data.dst_port || 0,
      protocol: data.protocol || 0, is_attack: data.is_attack ?? false,
      attack_type: data.attack_type || 'Unknown', confidence: data.confidence || 0,
      ae_score: data.ae_score || 0, rf_score: data.rf_score || 0, ensemble_score: data.ensemble_score || 0,
    }
  } catch { return null }
}

const getThreatLevel = (confidence: number): 'critical' | 'high' | 'medium' | 'low' => {
  if (confidence >= 0.9) return 'critical'
  if (confidence >= 0.7) return 'high'
  if (confidence >= 0.5) return 'medium'
  return 'low'
}

const getPriorityInfo = (confidence: number): PriorityInfo => {
  const level = getThreatLevel(confidence)
  switch (level) {
    case 'critical': return { color: '#e53e3e', bgColor: 'rgba(239,68,68,0.1)', icon: 'fa-solid fa-triangle-exclamation', label: 'critical' }
    case 'high': return { color: '#dd6b20', bgColor: 'rgba(251,146,60,0.1)', icon: 'fa-solid fa-triangle-exclamation', label: 'high' }
    case 'medium': return { color: '#d69e2e', bgColor: 'rgba(251,191,36,0.1)', icon: 'fa-solid fa-triangle-exclamation', label: 'medium' }
    case 'low': return { color: '#38a169', bgColor: 'rgba(34,197,94,0.1)', icon: 'fa-solid fa-triangle-exclamation', label: 'low' }
  }
}

// --- Setup ---
const { t } = useI18n()
const router = useRouter()
const wsStore = useWebSocketStore()
const { put } = useApi()

function explainIp(ip: string) {
  router.push({ name: 'fusion-explain', params: { src_ip: ip } })
}

const logs = ref<AlertLog[]>([])
const selectedLogIndex = ref<number | null>(null)
const filterStatus = ref('all')
const notification = ref<{ message: string; type: 'success' | 'error' | 'warning' | 'info' } | null>(null)
const isLoading = ref(true)
const isPaused = ref(false)
const updateInterval = ref(0)
const lastUpdateTime = ref<Date | null>(null)

// Buffer refs for batched updates
const buffer: AlertLog[] = []
let currentUpdateInterval = 0

watch(updateInterval, (v) => { currentUpdateInterval = v })

function showNotification(message: string, type: 'success' | 'error' | 'warning' | 'info' = 'success') {
  notification.value = { message, type }
}

function closeNotification() { notification.value = null }

// Auto-dismiss notification
watch(notification, (n) => {
  if (n) {
    setTimeout(() => { notification.value = null }, 4000)
  }
})

function flushBuffer() {
  if (buffer.length === 0) return
  const newEntries = [...buffer]
  buffer.length = 0
  logs.value = [...newEntries, ...logs.value].slice(0, 200)
  lastUpdateTime.value = new Date()
}

// Periodic flush
let flushTimer: ReturnType<typeof setInterval> | null = null
watch([updateInterval, isPaused], ([interval, paused]) => {
  if (flushTimer) { clearInterval(flushTimer); flushTimer = null }
  if (interval > 0 && !paused) {
    flushTimer = setInterval(flushBuffer, interval)
  }
}, { immediate: true })

onUnmounted(() => { if (flushTimer) clearInterval(flushTimer) })

function processNewLogData(rawData: any) {
  if (isPaused.value) return
  try {
    const logEntry = parseAILogData(rawData)
    if (logEntry) {
      if (currentUpdateInterval === 0) {
        logs.value = [logEntry, ...logs.value.slice(0, 199)]
        lastUpdateTime.value = new Date()
      } else {
        buffer.push(logEntry)
      }
    }
  } catch (error) { console.error('Error processing AI alert data:', error) }
}

// Loading timeout
let loadingTimeout: ReturnType<typeof setTimeout> | null = null
onMounted(() => {
  loadingTimeout = setTimeout(() => { isLoading.value = false }, 3000)
})
onUnmounted(() => { if (loadingTimeout) clearTimeout(loadingTimeout) })

// Watch alert stream
watch(() => wsStore.alertData, (data) => {
  if (!data) return
  if (loadingTimeout) { clearTimeout(loadingTimeout); loadingTimeout = null }
  processNewLogData(data)
  isLoading.value = false
})

// Filtered logs
const filteredLogs = computed(() => {
  if (filterStatus.value === 'all') return logs.value
  return logs.value.filter((log) => getThreatLevel(log.confidence) === filterStatus.value)
})

function handleAlertClick(index: number) { selectedLogIndex.value = index }
function handleCloseDetails() { selectedLogIndex.value = null }
function handleFilterChange(status: string) { filterStatus.value = status; selectedLogIndex.value = null }
function togglePause() { isPaused.value = !isPaused.value }

// Stats
const stats = computed(() => ({
  totalAlerts: logs.value.length,
  criticalAlerts: logs.value.filter((l) => getThreatLevel(l.confidence) === 'critical').length,
  highAlerts: logs.value.filter((l) => getThreatLevel(l.confidence) === 'high').length,
  uniqueIPs: new Set([...logs.value.map((l) => l.src_ip), ...logs.value.map((l) => l.dst_ip)]).size,
}))

// Selected log
const selectedLog = computed(() => {
  if (selectedLogIndex.value === null) return null
  return filteredLogs.value[selectedLogIndex.value] || null
})

// Block/Allow IP
function handleBlockIP(ip: string, port: number, isSource: boolean, blockAllPorts = false) {
  const log = selectedLog.value
  if (!log) return
  const isIPv6 = isSource ? (log.src_ip.includes(':') && !log.src_ip.includes('.')) : (log.dst_ip.includes(':') && !log.dst_ip.includes('.'))
  const formattedIp = isIPv6 ? `[${ip}]` : ip
  const ipVersion = isIPv6 ? 'ipv6' : 'ipv4'
  const url = urls.acl[ipVersion]('source', 'blacklist')
  const portToSend = blockAllPorts ? '0' : String(port)
  const displayPort = blockAllPorts ? '*' : String(port)
  put(url, `${formattedIp}:${portToSend}`)
    .then(() => showNotification(t('ai_detection.added_to_blacklist', { entry: `${ip}:${displayPort}` }), 'success'))
    .catch((err: any) => showNotification(t('ai_detection.blacklist_failed', { error: err.message }), 'error'))
}

function handleAllowIP(ip: string, port: number, isSource: boolean, allowAllPorts = false) {
  const log = selectedLog.value
  if (!log) return
  const isIPv6 = isSource ? (log.src_ip.includes(':') && !log.src_ip.includes('.')) : (log.dst_ip.includes(':') && !log.dst_ip.includes('.'))
  const formattedIp = isIPv6 ? `[${ip}]` : ip
  const ipVersion = isIPv6 ? 'ipv6' : 'ipv4'
  const url = urls.acl[ipVersion]('source', 'whitelist')
  const portToSend = allowAllPorts ? '0' : String(port)
  const displayPort = allowAllPorts ? '*' : String(port)
  put(url, `${formattedIp}:${portToSend}`)
    .then(() => showNotification(t('ai_detection.added_to_whitelist', { entry: `${ip}:${displayPort}` }), 'success'))
    .catch((err: any) => showNotification(t('ai_detection.whitelist_failed', { error: err.message }), 'error'))
}

function getConfidenceBadgeClass(confidence: number) {
  if (confidence >= 0.9) return 'bg-red-100 text-red-700'
  if (confidence >= 0.7) return 'bg-orange-100 text-orange-700'
  if (confidence >= 0.5) return 'bg-yellow-100 text-yellow-700'
  return 'bg-green-100 text-green-700'
}
</script>

<template>
  <!-- Loading -->
  <div v-if="isLoading" class="flex items-center justify-center w-full h-full min-h-[calc(100vh-4rem)]">
    <div class="ng-empty">
      <font-awesome-icon icon="fa-solid fa-robot" class="ng-empty-icon" />
      <p class="ng-empty-text">{{ t('ai_detection.no_alerts') }}</p>
      <p class="ng-empty-text">{{ t('ai_detection.no_alerts_desc') }}</p>
    </div>
  </div>

  <div v-else>
    <!-- Notification -->
    <Teleport to="body">
      <Transition name="slide-down">
        <div v-if="notification" :class="['fixed top-4 right-4 z-50 px-4 py-3 border rounded-lg shadow-lg max-w-md', notification.type === 'success' ? 'bg-green-100 border-green-400 text-green-700' : notification.type === 'error' ? 'bg-red-100 border-red-400 text-red-700' : notification.type === 'warning' ? 'bg-yellow-100 border-yellow-400 text-yellow-700' : 'bg-blue-100 border-blue-400 text-blue-700']">
          <div class="flex items-center justify-between">
            <span class="text-sm font-medium">{{ notification.message }}</span>
            <button class="ml-3 text-xl font-bold hover:opacity-70 transition-opacity" @click="closeNotification">&times;</button>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Page Title -->
    <div class="mb-6">
      <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('ai_detection.title') }}</h1>
      <p class="text-slate-500 dark:text-slate-400">{{ t('ai_detection.subtitle') }}</p>
    </div>

    <!-- ML Source status panel (BYO) -->
    <MlSourcePanel class="mb-6" />

    <!-- Filter Controls -->
    <div class="ng-card p-6 mb-6">
      <!-- System Controls -->
      <div class="flex flex-wrap items-center gap-4 p-3 rounded-lg bg-slate-100 dark:bg-slate-700">
        <div class="flex items-center space-x-2">
          <font-awesome-icon icon="fa-solid fa-clock" class="text-slate-500 dark:text-slate-400" />
          <span class="text-sm font-medium text-slate-500 dark:text-slate-400">{{ t('ai_detection.update_interval') }}</span>
          <select v-model.number="updateInterval" class="px-3 py-1 border rounded-md text-sm focus:outline-none focus:border-blue-500 bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300">
            <option v-for="interval in UPDATE_INTERVALS" :key="interval.value" :value="interval.value">{{ interval.label }}</option>
          </select>
        </div>
        <button :class="['px-3 py-1 rounded-md text-sm font-medium transition-colors', isPaused ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-orange-100 text-orange-700 hover:bg-orange-200']" @click="togglePause">
          <font-awesome-icon :icon="isPaused ? 'fa-solid fa-play' : 'fa-solid fa-pause'" class="mr-1" />
          {{ isPaused ? t('ai_detection.resume') : t('ai_detection.pause') }}
        </button>
        <div v-if="lastUpdateTime" class="text-xs ml-auto text-slate-500 dark:text-slate-400">
          {{ t('ai_detection.last_update', { time: lastUpdateTime.toLocaleTimeString() }) }}
        </div>
      </div>

      <!-- Filter Buttons -->
      <div class="flex flex-wrap items-center gap-4 mb-4 mt-4">
        <div class="flex items-center space-x-2">
          <font-awesome-icon icon="fa-solid fa-filter" class="text-slate-500 dark:text-slate-400" />
          <span class="text-sm font-medium text-slate-500 dark:text-slate-400">{{ t('ai_detection.filter') }}</span>
        </div>
        <div class="flex flex-wrap gap-2">
          <button :class="['px-4 py-2 rounded-lg transition-all duration-200 font-medium', filterStatus === 'all' ? 'bg-blue-600 text-white shadow-lg' : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-600']" @click="handleFilterChange('all')">{{ t('ai_detection.all') }} ({{ logs.length }})</button>
          <button :class="['px-4 py-2 rounded-lg transition-all duration-200 font-medium', filterStatus === 'critical' ? 'bg-red-600 text-white shadow-lg' : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 border border-red-200 dark:border-slate-600 hover:bg-red-50 dark:hover:bg-slate-600']" @click="handleFilterChange('critical')">{{ t('ai_detection.critical') }} ({{ stats.criticalAlerts }})</button>
          <button :class="['px-4 py-2 rounded-lg transition-all duration-200 font-medium', filterStatus === 'high' ? 'bg-orange-600 text-white shadow-lg' : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 border border-orange-200 dark:border-slate-600 hover:bg-orange-50 dark:hover:bg-slate-600']" @click="handleFilterChange('high')">{{ t('ai_detection.high') }} ({{ stats.highAlerts }})</button>
          <button :class="['px-4 py-2 rounded-lg transition-all duration-200 font-medium', filterStatus === 'medium' ? 'bg-yellow-600 text-white shadow-lg' : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 border border-yellow-200 dark:border-slate-600 hover:bg-yellow-50 dark:hover:bg-slate-600']" @click="handleFilterChange('medium')">{{ t('ai_detection.medium') }} ({{ logs.filter(l => getThreatLevel(l.confidence) === 'medium').length }})</button>
          <button :class="['px-4 py-2 rounded-lg transition-all duration-200 font-medium', filterStatus === 'low' ? 'bg-green-600 text-white shadow-lg' : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 border border-green-200 dark:border-slate-600 hover:bg-green-50 dark:hover:bg-slate-600']" @click="handleFilterChange('low')">{{ t('ai_detection.low') }} ({{ logs.filter(l => getThreatLevel(l.confidence) === 'low').length }})</button>
        </div>
      </div>
    </div>

    <!-- Stats Cards -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
      <div class="ng-card p-6">
        <div><p class="text-sm font-medium mb-1 text-slate-500 dark:text-slate-400">{{ t('ai_detection.total_alerts') }}</p><p class="text-2xl font-bold text-slate-800 dark:text-slate-200">{{ stats.totalAlerts }}</p></div>
      </div>
      <div class="ng-card p-6">
        <div><p class="text-sm font-medium mb-1 text-slate-500 dark:text-slate-400">{{ t('ai_detection.critical_alerts') }}</p><p class="text-2xl font-bold text-slate-800 dark:text-slate-200">{{ stats.criticalAlerts }}</p></div>
      </div>
      <div class="ng-card p-6">
        <div><p class="text-sm font-medium mb-1 text-slate-500 dark:text-slate-400">{{ t('ai_detection.high_priority') }}</p><p class="text-2xl font-bold text-slate-800 dark:text-slate-200">{{ stats.highAlerts }}</p></div>
      </div>
      <div class="ng-card p-6">
        <div><p class="text-sm font-medium mb-1 text-slate-500 dark:text-slate-400">{{ t('ai_detection.unique_ips') }}</p><p class="text-2xl font-bold text-slate-800 dark:text-slate-200">{{ stats.uniqueIPs }}</p></div>
      </div>
    </div>

    <!-- Main Content -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <!-- Alert List -->
      <div :class="selectedLog ? 'lg:col-span-7' : 'lg:col-span-12'">
        <div class="ng-card overflow-hidden flex flex-col max-h-[600px]">
          <div class="px-6 py-4 border-b flex-shrink-0 border-slate-200 dark:border-slate-700">
            <div class="flex justify-between items-center">
              <h2 class="text-xl font-semibold flex items-center text-slate-800 dark:text-slate-200">
                <font-awesome-icon icon="fa-solid fa-shield-halved" class="mr-2 text-blue-600" />
                {{ t('ai_detection.security_alerts') }}
              </h2>
              <span class="text-sm text-slate-500 dark:text-slate-400">{{ t('ai_detection.alerts_count', { count: filteredLogs.length }) }}</span>
            </div>
          </div>
          <div class="flex-1 overflow-y-auto">
            <div v-if="filteredLogs.length === 0" class="ng-empty">
              <font-awesome-icon icon="fa-solid fa-robot" class="ng-empty-icon" />
              <p class="ng-empty-text">{{ logs.length === 0 ? t('ai_detection.no_alerts') : t('ai_detection.no_matching') }}</p>
              <p class="ng-empty-text">{{ logs.length === 0 ? t('ai_detection.no_alerts_desc') : t('ai_detection.no_matching_desc') }}</p>
            </div>
            <div v-else class="p-4 space-y-4">
              <div v-for="(log, index) in filteredLogs" :key="`alert-${index}-${log.timestamp}`"
                class="border rounded-lg p-4 cursor-pointer hover:shadow-md transition-shadow duration-200 bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-750"
                @click="handleAlertClick(index)"
              >
                <div class="flex items-start space-x-4">
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center justify-between mb-2">
                      <span class="text-xs text-slate-500 dark:text-slate-400">{{ formatTimestamp(log.timestamp) }}</span>
                      <span class="text-xs px-2 py-1 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-300">{{ log.attack_type }}</span>
                    </div>
                    <div class="text-sm mb-2 line-clamp-2 text-slate-800 dark:text-slate-200">
                      <span>{{ log.src_ip }}:{{ log.src_port }} </span>
                      <font-awesome-icon icon="fa-solid fa-arrow-right" class="text-slate-400 dark:text-slate-500" />
                      <span> {{ log.dst_ip }}:{{ log.dst_port }}</span>
                      <span> (proto {{ log.protocol }})</span>
                    </div>
                    <span :class="['text-xs px-2 py-0.5 rounded-full font-medium', getConfidenceBadgeClass(log.confidence)]">{{ (log.confidence * 100).toFixed(0) }}%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Alert Details -->
      <div v-if="selectedLog" class="lg:col-span-5">
        <div class="ng-card p-6 max-h-[600px] overflow-y-auto">
          <!-- Header -->
          <div class="flex items-center justify-between mb-6">
            <h3 class="text-xl font-semibold flex items-center text-slate-800 dark:text-slate-200">
              <font-awesome-icon icon="fa-solid fa-eye" class="mr-2 text-blue-600" />
              {{ t('ai_detection.alert_details') }}
            </h3>
            <button class="transition-colors text-slate-400 hover:text-slate-600 dark:hover:text-slate-200" aria-label="Close" @click="handleCloseDetails">
              <font-awesome-icon icon="fa-solid fa-xmark" />
            </button>
          </div>

          <!-- Basic Info -->
          <div class="space-y-4 mb-6">
            <div class="flex justify-between"><span class="text-sm font-medium text-slate-500 dark:text-slate-400">{{ t('ai_detection.timestamp') }}</span><span class="text-sm text-slate-800 dark:text-slate-200">{{ formatTimestamp(selectedLog.timestamp) }}</span></div>
            <div class="flex justify-between"><span class="text-sm font-medium text-slate-500 dark:text-slate-400">{{ t('ai_detection.threat_level') }}</span><span class="inline-flex px-2 py-1 text-xs font-medium rounded-full" :style="{ backgroundColor: getPriorityInfo(selectedLog.confidence).bgColor, color: getPriorityInfo(selectedLog.confidence).color }"><font-awesome-icon :icon="getPriorityInfo(selectedLog.confidence).icon" class="mr-1" />{{ t(`ai_detection.${getPriorityInfo(selectedLog.confidence).label}`) }} ({{ (selectedLog.confidence * 100).toFixed(1) }}%)</span></div>
            <div class="flex justify-between"><span class="text-sm font-medium text-slate-500 dark:text-slate-400">{{ t('ai_detection.attack_type') }}</span><span class="text-sm text-slate-800 dark:text-slate-200">{{ selectedLog.attack_type }}</span></div>
            <div class="flex justify-between"><span class="text-sm font-medium text-slate-500 dark:text-slate-400">{{ t('ai_detection.protocol') }}</span><span class="text-sm text-slate-800 dark:text-slate-200">{{ getProtocolName(selectedLog.protocol) }}</span></div>
            <div class="flex justify-between"><span class="text-sm font-medium text-slate-500 dark:text-slate-400">{{ t('ai_detection.is_attack') }}</span><span :class="['text-sm font-medium', selectedLog.is_attack ? 'text-red-500' : 'text-green-500']">{{ selectedLog.is_attack ? t('ai_detection.yes') : t('ai_detection.no') }}</span></div>
          </div>

          <!-- Score Details -->
          <div class="mb-6">
            <span class="text-sm font-medium text-slate-500 dark:text-slate-400">{{ t('ai_detection.ai_score_details') }}</span>
            <div class="mt-2 p-3 rounded-lg space-y-2 bg-slate-100 dark:bg-slate-700">
              <div v-for="score in [
                { label: t('ai_detection.confidence'), value: selectedLog.confidence, color: 'bg-blue-500' },
                { label: t('ai_detection.ae_score'), value: selectedLog.ae_score, color: 'bg-purple-500' },
                { label: t('ai_detection.rf_score'), value: selectedLog.rf_score, color: 'bg-green-500' },
                { label: t('ai_detection.ensemble_score'), value: selectedLog.ensemble_score, color: 'bg-orange-500' },
              ]" :key="score.label" class="flex justify-between items-center">
                <span class="text-sm text-slate-500 dark:text-slate-400">{{ score.label }}</span>
                <div class="flex items-center space-x-2">
                  <div class="w-24 h-2 rounded-full bg-slate-200 dark:bg-slate-600">
                    <div :class="['h-2 rounded-full', score.color]" :style="{ width: `${score.value * 100}%` }" />
                  </div>
                  <span class="text-sm font-medium text-slate-800 dark:text-slate-200">{{ (score.value * 100).toFixed(1) }}%</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Connection Details -->
          <div class="mb-6">
            <h4 class="text-lg font-medium mb-3 text-slate-800 dark:text-slate-200">{{ t('ai_detection.connection_details') }}</h4>
            <div class="flex items-center justify-between rounded-lg p-4 bg-slate-100 dark:bg-slate-700">
              <div class="text-center">
                <div class="text-sm font-medium text-slate-500 dark:text-slate-400">{{ t('ai_detection.source_label') }}</div>
                <div class="text-lg font-semibold text-blue-600">{{ selectedLog.src_ip }}</div>
                <div class="text-sm text-slate-500 dark:text-slate-400">{{ t('ai_detection.port_label', { port: selectedLog.src_port }) }}</div>
              </div>
              <font-awesome-icon icon="fa-solid fa-arrow-right" class="text-slate-400 dark:text-slate-500" />
              <div class="text-center">
                <div class="text-sm font-medium text-slate-500 dark:text-slate-400">{{ t('ai_detection.destination_label') }}</div>
                <div class="text-lg font-semibold text-red-600">{{ selectedLog.dst_ip }}</div>
                <div class="text-sm text-slate-500 dark:text-slate-400">{{ t('ai_detection.port_label', { port: selectedLog.dst_port }) }}</div>
              </div>
            </div>
          </div>

          <!-- Fusion explain deep-link -->
          <div class="mb-6">
            <button
              @click="explainIp(selectedLog.src_ip)"
              class="w-full px-3 py-2 text-sm font-medium rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 transition-colors flex items-center justify-center gap-2"
            >
              <font-awesome-icon icon="fa-solid fa-fingerprint" class="text-xs" />
              {{ t('ai_detection.why_blocked', { ip: selectedLog.src_ip }) }}
            </button>
          </div>

          <!-- IP Management -->
          <div class="space-y-6">
            <h4 class="text-lg font-medium text-slate-800 dark:text-slate-200">{{ t('ai_detection.ip_management') }}</h4>
            <!-- Source IP -->
            <div class="rounded-lg p-4 bg-blue-50 dark:bg-blue-900/30">
              <h5 class="font-medium mb-3 text-slate-800 dark:text-slate-200">{{ t('ai_detection.source_ip', { ip: selectedLog.src_ip }) }}</h5>
              <div class="grid grid-cols-2 gap-2">
                <button class="px-3 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors" @click="handleBlockIP(selectedLog.src_ip, selectedLog.src_port, true)"><font-awesome-icon icon="fa-solid fa-filter" class="mr-1" />{{ t('ai_detection.block_port', { port: selectedLog.src_port }) }}</button>
                <button class="px-3 py-2 bg-red-700 text-white text-sm rounded-lg hover:bg-red-800 transition-colors" @click="handleBlockIP(selectedLog.src_ip, selectedLog.src_port, true, true)"><font-awesome-icon icon="fa-solid fa-filter" class="mr-1" />{{ t('ai_detection.block_all_ports') }}</button>
                <button class="px-3 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 transition-colors" @click="handleAllowIP(selectedLog.src_ip, selectedLog.src_port, true)"><font-awesome-icon icon="fa-solid fa-check" class="mr-1" />{{ t('ai_detection.allow_port', { port: selectedLog.src_port }) }}</button>
                <button class="px-3 py-2 bg-green-700 text-white text-sm rounded-lg hover:bg-green-800 transition-colors" @click="handleAllowIP(selectedLog.src_ip, selectedLog.src_port, true, true)"><font-awesome-icon icon="fa-solid fa-check" class="mr-1" />{{ t('ai_detection.allow_all_ports') }}</button>
              </div>
            </div>
            <!-- Destination IP -->
            <div class="rounded-lg p-4 bg-red-50 dark:bg-red-900/30">
              <h5 class="font-medium mb-3 text-slate-800 dark:text-slate-200">{{ t('ai_detection.destination_ip', { ip: selectedLog.dst_ip }) }}</h5>
              <div class="grid grid-cols-2 gap-2">
                <button class="px-3 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors" @click="handleBlockIP(selectedLog.dst_ip, selectedLog.dst_port, false)"><font-awesome-icon icon="fa-solid fa-filter" class="mr-1" />{{ t('ai_detection.block_port', { port: selectedLog.dst_port }) }}</button>
                <button class="px-3 py-2 bg-red-700 text-white text-sm rounded-lg hover:bg-red-800 transition-colors" @click="handleBlockIP(selectedLog.dst_ip, selectedLog.dst_port, false, true)"><font-awesome-icon icon="fa-solid fa-filter" class="mr-1" />{{ t('ai_detection.block_all_ports') }}</button>
                <button class="px-3 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 transition-colors" @click="handleAllowIP(selectedLog.dst_ip, selectedLog.dst_port, false)"><font-awesome-icon icon="fa-solid fa-check" class="mr-1" />{{ t('ai_detection.allow_port', { port: selectedLog.dst_port }) }}</button>
                <button class="px-3 py-2 bg-green-700 text-white text-sm rounded-lg hover:bg-green-800 transition-colors" @click="handleAllowIP(selectedLog.dst_ip, selectedLog.dst_port, false, true)"><font-awesome-icon icon="fa-solid fa-check" class="mr-1" />{{ t('ai_detection.allow_all_ports') }}</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.slide-down-enter-active, .slide-down-leave-active { transition: all 0.3s ease; }
.slide-down-enter-from, .slide-down-leave-to { opacity: 0; transform: translateY(-50px) scale(0.95); }
</style>
