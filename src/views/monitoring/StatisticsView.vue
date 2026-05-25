<script setup lang="ts">
defineOptions({ name: 'StatisticsView' })
import { ref, computed, watch, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useThemeStore } from '@/stores/theme'
import { useWebSocketStore } from '@/stores/websocket'
import { useFlowData, type FlowEntry } from '@/composables/useFlowData'
import { getIPLabel, getIPLabelColor } from '@/utils/network'
import { formatBytes } from '@/utils/formatters'

const TRAFFIC_TYPES = ['source', 'destination']
const DIRECTIONS = ['ingress', 'egress']
const TIME_RANGES = ['1min', '10min', '1hour']
const UPDATE_INTERVALS = [
  { label: '1s', value: 1 }, { label: '2s', value: 2 },
  { label: '5s', value: 5 }, { label: '10s', value: 10 },
]

const formatTimestamp = (timestamp: number | string, bootTime: number | null): string => {
  if (!timestamp || !bootTime) return 'Loading...'
  const date = new Date((bootTime + Number(timestamp)) / 1e6)
  date.setHours(date.getHours() + 8)
  return date.toISOString().replace('T', ' ').split('.')[0]
}

const windowMap: Record<string, number> = { '1min': 60, '10min': 600, '1hour': 3600 }


const getIPSortValue = (ip: string, isIPv6: boolean): any => {
  if (isIPv6) {
    const cleanIPv6 = ip.replace(/\[|\]|:[0-9]+/g, '')
    const expandIPv6 = (addr: string) => {
      const parts = addr.split('::')
      const left = (parts[0] || '').split(':')
      const right = (parts[1] || '').split(':')
      const missingZeros = 8 - (left.length + right.length)
      const zeros = Array(missingZeros).fill('0')
      return [...left, ...zeros, ...right].map((part) => part || '0')
    }
    const expanded = expandIPv6(cleanIPv6)
    try {
      const hexString = expanded.reduce((acc, part) => acc + part.padStart(4, '0'), '')
      return BigInt('0x' + hexString)
    } catch { return ip }
  } else {
    try {
      return ip.split('.').reduce((acc, octet) => acc * 256 + parseInt(octet, 10), 0)
    } catch { return ip }
  }
}

const { t } = useI18n()
const themeStore = useThemeStore()
const wsStore = useWebSocketStore()
const isDark = computed(() => themeStore.isDark)

const isIPv6 = ref(false)
const trafficType = ref('source')
const direction = ref('ingress')
const timeRange = ref('1min')
const sortConfig = ref<{ key: string | null; direction: string }>({ key: null, direction: 'desc' })
const searchTerm = ref('')
const lastUpdateTime = ref<Date | null>(null)

const { flows, isPaused, setIsPaused, setIntervalSecs } = useFlowData({
  direction: direction.value as 'ingress' | 'egress',
  windowSecs: windowMap[timeRange.value] || 60,
  intervalSecs: 5,
})

const updateInterval = ref(5)
function handleSetUpdateInterval(secs: number) {
  updateInterval.value = secs
  setIntervalSecs(secs)
}

const loadingTimedOut = ref(false)

onMounted(() => {
  setTimeout(() => { loadingTimedOut.value = true }, 8000)
})

const isLoading = computed(() => flows.value.length === 0 && !isPaused.value && !loadingTimedOut.value)

watch(() => flows.value, (f) => {
  if (f.length > 0) lastUpdateTime.value = new Date()
})

interface AggregatedRow {
  ip: string; bytes: number; packets: number; last_seen: number; geo: any
}

const currentData = computed((): AggregatedRow[] | null => {
  if (flows.value.length === 0) return null
  const filtered = flows.value.filter((flow: FlowEntry) => {
    const matchVersion = isIPv6.value ? flow.ip_version === 6 : flow.ip_version === 4
    const matchDirection = flow.direction === direction.value
    return matchVersion && matchDirection
  })
  const ipMap: Record<string, { bytes: number; packets: number; last_seen: number; geo: any }> = {}
  filtered.forEach((flow: FlowEntry) => {
    const ip = trafficType.value === 'source'
      ? `${flow.src_ip}:${flow.src_port}`
      : `${flow.dst_ip}:${flow.dst_port}`
    if (!ipMap[ip]) ipMap[ip] = { bytes: 0, packets: 0, last_seen: 0, geo: null }
    ipMap[ip].bytes += (flow.fwd_bytes || 0) + (flow.bwd_bytes || 0)
    ipMap[ip].packets += (flow.fwd_packets || 0) + (flow.bwd_packets || 0)
    if (flow.last_seen_us > ipMap[ip].last_seen) ipMap[ip].last_seen = flow.last_seen_us
  })
  return Object.entries(ipMap).map(([ip, d]) => ({ ip, bytes: d.bytes, geo: d.geo, packets: d.packets, last_seen: d.last_seen }))
})

const sortedData = computed(() => {
  if (!currentData.value) return null
  let data = [...currentData.value]
  if (sortConfig.value.key) {
    data.sort((a, b) => {
      let valA: any = a[sortConfig.value.key as keyof AggregatedRow]
      let valB: any = b[sortConfig.value.key as keyof AggregatedRow]
      if (sortConfig.value.key === 'ip') {
        valA = getIPSortValue(valA as string, isIPv6.value)
        valB = getIPSortValue(valB as string, isIPv6.value)
      }
      if (valA < valB) return sortConfig.value.direction === 'asc' ? -1 : 1
      if (valA > valB) return sortConfig.value.direction === 'asc' ? 1 : -1
      return 0
    })
  }
  if (searchTerm.value.trim()) {
    data = data.filter((row) => row.ip.toLowerCase().includes(searchTerm.value.trim().toLowerCase()))
  }
  return data
})

const isSearchFiltered = computed(() => searchTerm.value.trim() !== '' && currentData.value !== null)

function handleSort(key: string) {
  if (sortConfig.value.key === key && sortConfig.value.direction === 'asc') {
    sortConfig.value = { key, direction: 'desc' }
  } else {
    sortConfig.value = { key, direction: 'asc' }
  }
}

function extractRawIP(ipWithPort: string): string {
  if (ipWithPort.startsWith('[')) {
    const bracketEnd = ipWithPort.indexOf(']:')
    return bracketEnd >= 0 ? ipWithPort.slice(1, bracketEnd) : ipWithPort
  }
  const lastColon = ipWithPort.lastIndexOf(':')
  return lastColon >= 0 ? ipWithPort.slice(0, lastColon) : ipWithPort
}

const statsOverview = computed(() => {
  const data = sortedData.value
  if (!data || data.length === 0) return null
  const totalBytes = data.reduce((sum, item) => sum + item.bytes, 0)
  const totalPackets = data.reduce((sum, item) => sum + item.packets, 0)
  const uniqueIPs = new Set(
    data.map((item) => {
      if (item.ip.includes('[') && item.ip.includes(']:')) return item.ip.split(']:')[0] + ']'
      if (item.ip.includes(':') && !item.ip.includes('[')) return item.ip.split(':').slice(0, -1).join(':')
      return item.ip
    }),
  ).size
  return [
    { title: t('statistics.total_traffic'), value: formatBytes(totalBytes) },
    { title: t('statistics.total_packets'), value: totalPackets.toLocaleString() },
    { title: t('statistics.unique_ips'), value: uniqueIPs.toLocaleString() },
  ]
})

const columns = computed(() => [
  { key: 'ip', label: t('statistics.col_ip') },
  { key: 'geo', label: t('statistics.col_location') },
  { key: 'bytes', label: t('statistics.col_bytes') },
  { key: 'packets', label: t('statistics.col_packets') },
  { key: 'last_seen', label: t('statistics.col_last_seen') },
])
</script>

<template>
  <!-- Loading -->
  <div v-if="isLoading" class="flex items-center justify-center w-full h-full min-h-[calc(100vh-4rem)]">
    <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
  </div>

  <div v-else class="space-y-5">
    <!-- Page Header -->
    <div class="flex items-center justify-between">
      <div>
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('statistics.title') }}</h1>
        <p class="ng-page-subtitle">{{ t('statistics.subtitle') }}</p>
      </div>
      <div class="flex items-center gap-3">
        <select :value="updateInterval" @change="handleSetUpdateInterval(Number(($event.target as HTMLSelectElement).value))" class="ng-select ng-input-sm">
          <option v-for="interval in UPDATE_INTERVALS" :key="interval.value" :value="interval.value">{{ interval.label }}</option>
        </select>
        <button :class="['px-3 py-1.5 text-xs font-medium rounded transition-colors', isPaused ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/15 text-amber-600 dark:text-amber-400']" @click="setIsPaused(!isPaused)">
          <font-awesome-icon :icon="isPaused ? 'fa-solid fa-play' : 'fa-solid fa-pause'" class="mr-1" />
          {{ isPaused ? t('statistics.resume') : t('statistics.pause') }}
        </button>
        <div v-if="lastUpdateTime" class="text-xs text-slate-500">{{ t('statistics.last_update', { time: lastUpdateTime.toLocaleTimeString() }) }}</div>
      </div>
    </div>

    <!-- Stat Cards -->
    <div v-if="statsOverview" class="grid grid-cols-3 gap-4">
      <div v-for="stat in statsOverview" :key="stat.title" class="ng-card p-4">
        <p class="ng-stat-label mb-1">{{ stat.title }}</p>
        <p class="ng-stat-value">{{ stat.value }}</p>
      </div>
    </div>

    <!-- Toolbar: all filters in one card -->
    <div class="ng-card p-3 flex items-center flex-wrap gap-3">
      <div class="relative flex-1 min-w-48">
        <font-awesome-icon icon="fa-solid fa-magnifying-glass" class="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-300" />
        <input v-model="searchTerm" type="text" :placeholder="t('statistics.search_ip')" class="w-full pl-9 pr-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/50 text-slate-900 dark:text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500" />
      </div>
      <div class="ng-toggle-group">
        <button :class="['px-3 py-1 rounded transition-colors', !isIPv6 ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200']" @click="isIPv6 = false">IPv4</button>
        <button :class="['px-3 py-1 rounded transition-colors', isIPv6 ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200']" @click="isIPv6 = true">IPv6</button>
      </div>
      <div class="ng-toggle-group">
        <button v-for="dir in DIRECTIONS" :key="dir" :class="['px-3 py-1 rounded transition-colors', direction === dir ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200']" @click="direction = dir">{{ dir.charAt(0).toUpperCase() + dir.slice(1) }}</button>
      </div>
      <div class="ng-toggle-group">
        <button v-for="tt in TRAFFIC_TYPES" :key="tt" :class="['px-3 py-1 rounded transition-colors', trafficType === tt ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200']" @click="trafficType = tt">{{ tt.charAt(0).toUpperCase() + tt.slice(1) }}</button>
      </div>
      <div class="ng-toggle-group">
        <button v-for="range in TIME_RANGES" :key="range" :class="['px-3 py-1 rounded transition-colors', timeRange === range ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200']" @click="timeRange = range">{{ range }}</button>
      </div>
    </div>

    <!-- Data Table -->
    <div>
      <div v-if="sortedData === null || sortedData.length === 0" class="ng-card">
        <div class="ng-empty">
          <font-awesome-icon :icon="isSearchFiltered ? 'fa-solid fa-magnifying-glass' : 'fa-solid fa-chart-bar'" class="ng-empty-icon text-slate-600" />
          <p class="ng-empty-text">{{ isSearchFiltered ? t('statistics.no_match') : t('statistics.no_data') }}</p>
          <p class="text-xs text-slate-500 mt-1">{{ isSearchFiltered ? t('statistics.no_match_desc') : t('statistics.no_data_desc') }}</p>
        </div>
      </div>

      <!-- Table -->
      <div v-else class="ng-card overflow-hidden">
        <div class="max-h-[calc(100vh-22rem)] overflow-y-auto">
          <table class="ng-table">
            <thead class="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800">
              <tr>
                <th v-for="col in columns" :key="col.key" @click="handleSort(col.key)" :class="['cursor-pointer', sortConfig.key === col.key ? (isDark ? 'bg-blue-900/30 text-blue-300' : 'bg-blue-50 text-slate-500') : '']">
                  <div class="flex items-center space-x-1">
                    <span>{{ col.label }}</span>
                    <font-awesome-icon :icon="sortConfig.key === col.key ? (sortConfig.direction === 'asc' ? 'fa-solid fa-sort-up' : 'fa-solid fa-sort-down') : 'fa-solid fa-sort'" class="text-xs" />
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, index) in sortedData" :key="`${row.ip}-${index}`">
                <td class="whitespace-nowrap font-medium text-slate-800 dark:text-slate-200">{{ row.ip }}</td>
                <td>
                  <template v-if="row.geo?.country_code">
                    <span :class="['text-sm px-2 py-0.5 rounded font-medium', isDark ? 'bg-blue-900/50 text-blue-300' : 'bg-blue-100 text-blue-700']">
                      {{ row.geo.country_code }}
                    </span>
                  </template>
                  <template v-else-if="getIPLabel(extractRawIP(row.ip))">
                    <span :class="['text-sm px-2 py-0.5 rounded font-medium', getIPLabelColor(getIPLabel(extractRawIP(row.ip))!)]">
                      {{ getIPLabel(extractRawIP(row.ip)) }}
                    </span>
                  </template>
                  <template v-else>
                    <span :class="['text-sm px-2 py-0.5 rounded font-medium', isDark ? 'bg-blue-900/50 text-blue-300' : 'bg-blue-100 text-blue-700']">Unknown</span>
                  </template>
                </td>
                <td class="whitespace-nowrap text-slate-800 dark:text-slate-200">{{ formatBytes(row.bytes) }}</td>
                <td class="whitespace-nowrap text-slate-800 dark:text-slate-200">{{ row.packets.toLocaleString() }}</td>
                <td class="whitespace-nowrap text-slate-500 dark:text-slate-400">{{ formatTimestamp(row.last_seen, wsStore.bootTime) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="sortedData.length > 0" class="px-4 py-2 border-t bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700">
          <div class="flex justify-between items-center text-sm text-slate-500 dark:text-slate-400">
            <span>{{ t('statistics.showing_records', { count: sortedData.length }) }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
