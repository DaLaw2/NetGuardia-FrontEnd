<script setup lang="ts">
defineOptions({ name: 'StatisticsView' })
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useThemeStore } from '@/stores/theme'
import { useWebSocketStore } from '@/stores/websocket'
import { useFlowData, type FlowEntry } from '@/composables/useFlowData'
import { getIPLabel, getIPLabelColor } from '@/utils/network'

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

const formatBytes = (bytes: number): string => {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  if (bytes < 1024) return `${bytes} B`
  let i = 0; let value = bytes
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++ }
  return `${value.toFixed(2)} ${units[i]}`
}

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
const reloadPage = () => window.location.reload()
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

const isLoading = computed(() => flows.value.length === 0 && !isPaused.value)

watch(() => flows.value, (f) => {
  if (f.length > 0) lastUpdateTime.value = new Date()
})

interface AggregatedRow {
  ip: string; bytes: number; packets: number; last_seen: number; geo: any
}

const currentData = computed((): AggregatedRow[] | null => {
  if (flows.value.length === 0) return null
  const filtered = flows.value.filter((flow: FlowEntry) => {
    const matchVersion = isIPv6.value ? (flow as any).ip_version === 6 : (flow as any).ip_version === 4
    const matchDirection = (flow as any).direction === direction.value
    return matchVersion && matchDirection
  })
  const ipMap: Record<string, { bytes: number; packets: number; last_seen: number; geo: any }> = {}
  filtered.forEach((flow: FlowEntry) => {
    const ip = trafficType.value === 'source'
      ? `${flow.src_ip}:${flow.src_port}`
      : `${flow.dst_ip}:${flow.dst_port}`
    if (!ipMap[ip]) ipMap[ip] = { bytes: 0, packets: 0, last_seen: 0, geo: null }
    ipMap[ip].bytes += ((flow as any).fwd_bytes || 0) + ((flow as any).bwd_bytes || 0)
    ipMap[ip].packets += ((flow as any).fwd_packets || 0) + ((flow as any).bwd_packets || 0)
    if ((flow as any).last_seen_us > ipMap[ip].last_seen) ipMap[ip].last_seen = (flow as any).last_seen_us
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

// Stats overview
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
    { title: t('statistics.total_traffic'), value: formatBytes(totalBytes), icon: 'fa-solid fa-network-wired', color: 'bg-blue-500' },
    { title: t('statistics.total_packets'), value: totalPackets.toLocaleString(), icon: 'fa-solid fa-chart-bar', color: 'bg-green-500' },
    { title: t('statistics.unique_ips'), value: uniqueIPs.toLocaleString(), icon: 'fa-solid fa-globe', color: 'bg-purple-500' },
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

  <div v-else>
    <!-- Page Title -->
    <div class="mb-8">
      <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('statistics.title') }}</h1>
      <p :class="isDark ? 'text-gray-400' : 'text-gray-600'">{{ t('statistics.subtitle') }}</p>
    </div>

    <!-- Control Panel -->
    <div :class="['rounded-lg shadow-md p-6 mb-6 space-y-4', isDark ? 'bg-gray-600' : 'bg-white']">
      <!-- Update Control -->
      <div :class="['flex flex-wrap items-center gap-4 p-3 rounded-lg', isDark ? 'bg-gray-700' : 'bg-gray-50']">
        <div class="flex items-center space-x-2">
          <font-awesome-icon icon="fa-solid fa-clock" :class="isDark ? 'text-gray-400' : 'text-gray-500'" />
          <span :class="['text-sm font-medium', isDark ? 'text-gray-300' : 'text-gray-600']">{{ t('statistics.update_interval') }}</span>
          <select :value="updateInterval" @change="handleSetUpdateInterval(Number(($event.target as HTMLSelectElement).value))" :class="['px-3 py-1 border rounded-md text-sm focus:outline-none focus:border-blue-500', isDark ? 'bg-gray-600 border-gray-500 text-gray-300' : 'bg-white border-gray-300 text-gray-700']">
            <option v-for="interval in UPDATE_INTERVALS" :key="interval.value" :value="interval.value">{{ interval.label }}</option>
          </select>
        </div>
        <button :class="['px-3 py-1 rounded-md text-sm font-medium transition-colors', isPaused ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-orange-100 text-orange-700 hover:bg-orange-200']" @click="setIsPaused(!isPaused)">
          <font-awesome-icon :icon="isPaused ? 'fa-solid fa-play' : 'fa-solid fa-pause'" class="mr-1" />
          {{ isPaused ? t('statistics.resume') : t('statistics.pause') }}
        </button>
        <button class="px-3 py-1 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 transition-colors flex items-center space-x-1" @click="reloadPage">
          <font-awesome-icon icon="fa-solid fa-rotate" class="text-xs" />
          <span>{{ t('statistics.update') }}</span>
        </button>
        <div v-if="lastUpdateTime" :class="['text-xs ml-auto', isDark ? 'text-gray-400' : 'text-gray-500']">
          {{ t('statistics.last_update', { time: lastUpdateTime.toLocaleTimeString() }) }}
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-4">
        <!-- Search -->
        <div class="flex-1 min-w-64">
          <div class="relative">
            <font-awesome-icon icon="fa-solid fa-magnifying-glass" :class="['absolute left-2.5 top-1/2 transform -translate-y-1/2 text-sm', isDark ? 'text-gray-400' : 'text-gray-400']" />
            <input v-model="searchTerm" type="text" :placeholder="t('statistics.search_ip')" :class="['w-full pl-8 pr-3 py-1 text-sm border rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500', isDark ? 'bg-gray-700 border-gray-500 text-gray-300 placeholder-gray-400' : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400']" />
          </div>
        </div>
        <!-- IP Version -->
        <div class="flex items-center space-x-2">
          <span :class="['text-sm font-medium', isDark ? 'text-gray-300' : 'text-gray-600']">{{ t('statistics.ip_version') }}</span>
          <div class="flex space-x-1">
            <button :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors', !isIPv6 ? 'bg-blue-600 text-white' : isDark ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-700 hover:bg-gray-200']" @click="isIPv6 = false">IPv4</button>
            <button :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors', isIPv6 ? 'bg-blue-600 text-white' : isDark ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-700 hover:bg-gray-200']" @click="isIPv6 = true">IPv6</button>
          </div>
        </div>
        <!-- Direction -->
        <div class="flex items-center space-x-2">
          <span :class="['text-sm font-medium', isDark ? 'text-gray-300' : 'text-gray-600']">{{ t('statistics.direction') }}</span>
          <div class="flex space-x-1">
            <button v-for="dir in DIRECTIONS" :key="dir" :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors', direction === dir ? 'bg-blue-600 text-white' : isDark ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-700 hover:bg-gray-200']" @click="direction = dir">{{ dir.charAt(0).toUpperCase() + dir.slice(1) }}</button>
          </div>
        </div>
        <!-- Traffic Type -->
        <div class="flex items-center space-x-2">
          <span :class="['text-sm font-medium', isDark ? 'text-gray-300' : 'text-gray-600']">{{ t('statistics.traffic_type') }}</span>
          <div class="flex space-x-1">
            <button v-for="tt in TRAFFIC_TYPES" :key="tt" :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors', trafficType === tt ? 'bg-blue-600 text-white' : isDark ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-700 hover:bg-gray-200']" @click="trafficType = tt">{{ tt.charAt(0).toUpperCase() + tt.slice(1) }}</button>
          </div>
        </div>
        <!-- Time Range -->
        <div class="flex items-center space-x-2">
          <span :class="['text-sm font-medium', isDark ? 'text-gray-300' : 'text-gray-600']">{{ t('statistics.time') }}</span>
          <div class="flex space-x-1">
            <button v-for="range in TIME_RANGES" :key="range" :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors', timeRange === range ? 'bg-blue-600 text-white' : isDark ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-700 hover:bg-gray-200']" @click="timeRange = range">{{ range }}</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Stats Overview -->
    <div v-if="statsOverview" class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
      <div v-for="stat in statsOverview" :key="stat.title" :class="['rounded-lg shadow-md p-6', isDark ? 'bg-gray-600' : 'bg-white']">
        <div class="flex items-center justify-between">
          <div>
            <p :class="['text-sm font-medium mb-1', isDark ? 'text-gray-400' : 'text-gray-600']">{{ stat.title }}</p>
            <p :class="['text-2xl font-bold', isDark ? 'text-white' : 'text-gray-900']">{{ stat.value }}</p>
          </div>
          <div :class="[stat.color, 'p-3 rounded-lg']">
            <font-awesome-icon :icon="stat.icon" class="text-white text-xl" />
          </div>
        </div>
      </div>
    </div>

    <!-- Data Table -->
    <div class="mb-8">
      <!-- No Data -->
      <div v-if="sortedData === null || sortedData.length === 0" :class="['rounded-lg shadow-md p-12 text-center', isDark ? 'bg-gray-600' : 'bg-white']">
        <font-awesome-icon icon="fa-solid fa-circle-info" :class="['text-6xl mb-4', isDark ? 'text-gray-500' : 'text-gray-300']" />
        <template v-if="isSearchFiltered">
          <h3 :class="['text-xl font-semibold mb-2', isDark ? 'text-gray-300' : 'text-gray-700']">{{ t('statistics.no_match') }}</h3>
          <p :class="isDark ? 'text-gray-400' : 'text-gray-500'">{{ t('statistics.no_match_desc') }}</p>
        </template>
        <template v-else>
          <h3 :class="['text-xl font-semibold mb-2', isDark ? 'text-gray-300' : 'text-gray-700']">{{ t('statistics.no_data') }}</h3>
          <p :class="isDark ? 'text-gray-400' : 'text-gray-500'">{{ t('statistics.no_data_desc') }}</p>
        </template>
      </div>

      <!-- Table -->
      <div v-else :class="['rounded-lg shadow-md overflow-hidden', isDark ? 'bg-gray-600' : 'bg-white']">
        <div class="max-h-[600px] overflow-y-auto">
          <table :class="['min-w-full divide-y', isDark ? 'divide-gray-700' : 'divide-gray-200']">
            <thead :class="['sticky top-0 z-10', isDark ? 'bg-gray-700' : 'bg-gray-50']">
              <tr>
                <th v-for="col in columns" :key="col.key" @click="handleSort(col.key)" :class="['px-4 py-3 text-left text-xs font-medium uppercase tracking-wider cursor-pointer transition-colors', sortConfig.key === col.key ? (isDark ? 'bg-blue-900/30 text-blue-300' : 'bg-blue-50 text-gray-500') : (isDark ? 'text-gray-400 hover:bg-gray-700' : 'text-gray-500 hover:bg-gray-100')]">
                  <div class="flex items-center space-x-1">
                    <span>{{ col.label }}</span>
                    <font-awesome-icon :icon="sortConfig.key === col.key ? (sortConfig.direction === 'asc' ? 'fa-solid fa-sort-up' : 'fa-solid fa-sort-down') : 'fa-solid fa-sort'" class="text-xs" />
                  </div>
                </th>
              </tr>
            </thead>
            <tbody :class="['divide-y', isDark ? 'bg-gray-600 divide-gray-700' : 'bg-white divide-gray-200']">
              <tr v-for="(row, index) in sortedData" :key="`${row.ip}-${index}`" :class="['transition-colors', isDark ? 'hover:bg-gray-700' : 'hover:bg-gray-50']">
                <td :class="['px-4 py-3 whitespace-nowrap text-sm font-medium', isDark ? 'text-gray-300' : 'text-gray-900']">{{ row.ip }}</td>
                <td class="px-4 py-3 text-sm">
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
                <td :class="['px-4 py-3 whitespace-nowrap text-sm', isDark ? 'text-gray-300' : 'text-gray-900']">{{ formatBytes(row.bytes) }}</td>
                <td :class="['px-4 py-3 whitespace-nowrap text-sm', isDark ? 'text-gray-300' : 'text-gray-900']">{{ row.packets.toLocaleString() }}</td>
                <td :class="['px-4 py-3 whitespace-nowrap text-sm', isDark ? 'text-gray-400' : 'text-gray-500']">{{ formatTimestamp(row.last_seen, wsStore.bootTime) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="sortedData.length > 0" :class="['px-4 py-2 border-t', isDark ? 'bg-gray-700 border-gray-600' : 'bg-gray-50 border-gray-200']">
          <div :class="['flex justify-between items-center text-sm', isDark ? 'text-gray-400' : 'text-gray-600']">
            <span>{{ t('statistics.showing_records', { count: sortedData.length }) }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
