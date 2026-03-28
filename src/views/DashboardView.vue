<script setup lang="ts">
defineOptions({ name: 'DashboardView' })
import { ref, computed, watch } from 'vue'

import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useThemeStore } from '@/stores/theme'
import { useWebSocketStore } from '@/stores/websocket'
import { useFlowData } from '@/composables/useFlowData'
import VChart from 'vue-echarts'
import * as echarts from 'echarts/core'
import { LineChart, PieChart } from 'echarts/charts'
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  GraphicComponent,
  TitleComponent,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([LineChart, PieChart, GridComponent, TooltipComponent, LegendComponent, GraphicComponent, TitleComponent, CanvasRenderer])

const reloadPage = () => window.location.reload()

interface TrendDataPoint {
  time: string
  value: number
}

interface TrendData {
  ingressSource: TrendDataPoint[]
  egressSource: TrendDataPoint[]
}

const formatBytesWithUnit = (bytes: number): { value: number; unit: string } => {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  if (bytes < 1024) return { value: Math.round(bytes), unit: 'B' }
  let i = 0
  let value = bytes
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++ }
  return { value: parseFloat(value.toFixed(2)), unit: units[i] }
}

const formatRate = (bytesPerSec: number): string => {
  const { value, unit } = formatBytesWithUnit(bytesPerSec)
  return `${value} ${unit}/s`
}

const getBestChartUnit = (dataArray: TrendDataPoint[]): { unit: string; divisor: number } => {
  if (dataArray.length === 0) return { unit: 'B', divisor: 1 }
  const maxBytes = Math.max(...dataArray.map((p) => p.value))
  if (maxBytes < 10 * 1024) return { unit: 'B', divisor: 1 }
  if (maxBytes < 10 * 1024 * 1024) return { unit: 'KB', divisor: 1024 }
  if (maxBytes < 10 * 1024 * 1024 * 1024) return { unit: 'MB', divisor: 1024 * 1024 }
  return { unit: 'GB', divisor: 1024 * 1024 * 1024 }
}

const getProtocolName = (protocol: number): string => {
  switch (protocol) {
    case 1: return 'ICMP'; case 6: return 'TCP'; case 17: return 'UDP'
    case 47: return 'GRE'; case 50: return 'ESP'; case 51: return 'AH'
    case 58: return 'ICMPv6'; default: return `Proto ${protocol}`
  }
}

const UPDATE_INTERVALS = [
  { label: '1s', value: 1 }, { label: '2s', value: 2 },
  { label: '5s', value: 5 }, { label: '10s', value: 10 },
]

const DONUT_COLORS: Array<{ start: string; end: string }> = [
  { start: '#EF4444', end: '#DC2626' }, { start: '#F59E0B', end: '#D97706' },
  { start: '#3B82F6', end: '#2563EB' }, { start: '#10B981', end: '#059669' },
  { start: '#8B5CF6', end: '#7C3AED' }, { start: '#EC4899', end: '#DB2777' },
  { start: '#F97316', end: '#EA580C' }, { start: '#06B6D4', end: '#0891B2' },
  { start: '#84CC16', end: '#65A30D' }, { start: '#6366F1', end: '#4F46E5' },
]

const PROTOCOL_COLORS: Array<{ start: string; end: string }> = [
  { start: '#3B82F6', end: '#2563EB' }, { start: '#10B981', end: '#059669' },
  { start: '#F59E0B', end: '#D97706' }, { start: '#8B5CF6', end: '#7C3AED' },
  { start: '#EC4899', end: '#DB2777' }, { start: '#06B6D4', end: '#0891B2' },
  { start: '#EF4444', end: '#DC2626' }, { start: '#F97316', end: '#EA580C' },
  { start: '#84CC16', end: '#65A30D' }, { start: '#6366F1', end: '#4F46E5' },
]

const windowMap: Record<string, number> = { '1min': 60, '10min': 600, '1hour': 3600 }

// Module-level cache to persist chart data across page navigations
const _chartCache: {
  trendIPv4: TrendData; trendIPv6: TrendData
  attackTypes: Record<string, number>; protocols: Record<string, number>
} = {
  trendIPv4: { ingressSource: [], egressSource: [] },
  trendIPv6: { ingressSource: [], egressSource: [] },
  attackTypes: {}, protocols: {},
}

const { t } = useI18n()
const themeStore = useThemeStore()
const wsStore = useWebSocketStore()
const isDark = computed(() => themeStore.isDark)

const isLoading = ref(false)
const lastUpdateTime = ref<Date | null>(null)
const apiTimeRange = ref('1min')
const wsIntervalSecs = ref(2)

const { summary, isPaused, setIsPaused, setIntervalSecs, isConnected } = useFlowData({
  windowSecs: windowMap[apiTimeRange.value] || 60,
  intervalSecs: wsIntervalSecs.value,
})

const connectionStatus = computed(() => (isConnected.value ? 'connected' : 'error'))

const attackTypeCounts = ref<Record<string, number>>({ ..._chartCache.attackTypes })
const protocolCounts = ref<Record<string, number>>({ ..._chartCache.protocols })
const trendDataIPv4 = ref<TrendData>({ ..._chartCache.trendIPv4 })
const trendDataIPv6 = ref<TrendData>({ ..._chartCache.trendIPv6 })

watch(trendDataIPv4, (v) => { _chartCache.trendIPv4 = v }, { deep: true })
watch(trendDataIPv6, (v) => { _chartCache.trendIPv6 = v }, { deep: true })
watch(attackTypeCounts, (v) => { _chartCache.attackTypes = v }, { deep: true })
watch(protocolCounts, (v) => { _chartCache.protocols = v }, { deep: true })
watch(wsIntervalSecs, (v) => setIntervalSecs(v))

watch(() => summary.value, (s) => {
  if (!s) return
  const currentTime = new Date().toLocaleTimeString('zh-TW', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
  const maxPoints = 16
  const addPoint = (prev: TrendDataPoint[], value: number) => {
    const updated = [...prev, { time: currentTime, value }]
    return updated.length > maxPoints ? updated.slice(-maxPoints) : updated
  }
  trendDataIPv4.value = {
    ingressSource: addPoint(trendDataIPv4.value.ingressSource, s.ingress_bps_v4),
    egressSource: addPoint(trendDataIPv4.value.egressSource, s.egress_bps_v4),
  }
  trendDataIPv6.value = {
    ingressSource: addPoint(trendDataIPv6.value.ingressSource, s.ingress_bps_v6),
    egressSource: addPoint(trendDataIPv6.value.egressSource, s.egress_bps_v6),
  }
  lastUpdateTime.value = new Date()
  isLoading.value = false
})

watch(() => wsStore.alertData, (rawData) => {
  if (!rawData) return
  try {
    const data = typeof rawData === 'string' ? JSON.parse(rawData) : rawData
    if (data && data.is_attack) {
      if (data.attack_type) {
        attackTypeCounts.value = { ...attackTypeCounts.value, [data.attack_type]: (attackTypeCounts.value[data.attack_type] || 0) + 1 }
      }
      if (data.protocol !== undefined) {
        const protoName = getProtocolName(data.protocol)
        protocolCounts.value = { ...protocolCounts.value, [protoName]: (protocolCounts.value[protoName] || 0) + 1 }
      }
    }
  } catch (error) { console.error('Error parsing AI alert for dashboard:', error) }
})

const statsCards = computed(() => [
  { title: t('dashboard.ipv4_ingress'), value: formatRate(summary.value?.ingress_bps_v4 ?? 0), icon: 'fa-solid fa-globe', iconColor: 'text-blue-600', bgColor: 'bg-blue-50' },
  { title: t('dashboard.ipv4_egress'), value: formatRate(summary.value?.egress_bps_v4 ?? 0), icon: 'fa-solid fa-network-wired', iconColor: 'text-red-600', bgColor: 'bg-red-50' },
  { title: t('dashboard.ipv6_ingress'), value: formatRate(summary.value?.ingress_bps_v6 ?? 0), icon: 'fa-solid fa-globe', iconColor: 'text-green-600', bgColor: 'bg-green-50' },
  { title: t('dashboard.ipv6_egress'), value: formatRate(summary.value?.egress_bps_v6 ?? 0), icon: 'fa-solid fa-network-wired', iconColor: 'text-yellow-600', bgColor: 'bg-yellow-50' },
])

function getLineChartOption(data: TrendData, type: 'ipv4' | 'ipv6') {
  if (!data.ingressSource.length && !data.egressSource.length) {
    const now = new Date()
    const emptyLabels = Array.from({ length: 5 }, (_, i) => { const d = new Date(now.getTime() - (4 - i) * 5000); return d.toLocaleTimeString() })
    const colors = type === 'ipv4' ? ['#3B82F6', '#EF4444'] : ['#10B981', '#F59E0B']
    return {
      grid: { top: 40, right: 15, bottom: 30, left: 60, containLabel: false },
      xAxis: { type: 'category' as const, data: emptyLabels, axisLabel: { color: isDark.value ? '#9CA3AF' : '#6B7280', fontSize: 10 }, axisLine: { lineStyle: { color: isDark.value ? '#374151' : '#E5E7EB' } } },
      yAxis: { type: 'value' as const, min: 0, axisLabel: { color: isDark.value ? '#9CA3AF' : '#6B7280', fontSize: 10, formatter: '0 B' }, splitLine: { lineStyle: { color: isDark.value ? 'rgba(55,65,81,0.5)' : 'rgba(229,231,235,0.8)' } } },
      series: [
        { name: t('dashboard.ingress_traffic', { type: type.toUpperCase() }), type: 'line', data: [0, 0, 0, 0, 0], itemStyle: { color: colors[0] }, lineStyle: { width: 2 } },
        { name: t('dashboard.egress_traffic', { type: type.toUpperCase() }), type: 'line', data: [0, 0, 0, 0, 0], itemStyle: { color: colors[1] }, lineStyle: { width: 2 } },
      ],
    }
  }
  const colors = type === 'ipv4' ? ['#3B82F6', '#EF4444'] : ['#10B981', '#F59E0B']
  const timeLabels = data.ingressSource.map((p) => p.time)
  const allData = [...data.ingressSource, ...data.egressSource]
  const { unit, divisor } = getBestChartUnit(allData)
  const ingressValues = data.ingressSource.map((p) => (typeof p.value === 'number' && !isNaN(p.value)) ? Math.max(0, p.value / divisor) : 0)
  const egressValues = data.egressSource.map((p) => (typeof p.value === 'number' && !isNaN(p.value)) ? Math.max(0, p.value / divisor) : 0)

  return {
    animation: false, title: { text: '' },
    tooltip: {
      trigger: 'axis' as const, axisPointer: { type: 'cross' as const, label: { backgroundColor: isDark.value ? '#4B5563' : '#6a7985' } },
      backgroundColor: isDark.value ? 'rgba(31,41,55,0.95)' : 'rgba(0,0,0,0.8)',
      borderColor: isDark.value ? '#4B5563' : 'transparent',
      textStyle: { color: isDark.value ? '#F3F4F6' : '#fff' },
      formatter: (params: any) => {
        let result = `${t('dashboard.tooltip_time', { time: params[0].name })}<br/>`
        let total = 0
        params.forEach((p: any) => { const v = typeof p.value === 'number' ? p.value : 0; result += `${p.seriesName}: ${v.toFixed(2)} ${unit}<br/>`; total += v })
        result += `<b>${t('dashboard.tooltip_total', { value: total.toFixed(2), unit })}</b>`
        return result
      },
    },
    legend: { data: [t('dashboard.ingress_traffic', { type: type.toUpperCase() }), t('dashboard.egress_traffic', { type: type.toUpperCase() })], top: 30, textStyle: { color: isDark.value ? '#D1D5DB' : '#6B7280' } },
    grid: { left: '3%', right: '4%', bottom: '3%', top: '60px', containLabel: true },
    xAxis: { type: 'category' as const, boundaryGap: false, data: timeLabels, axisLabel: { color: isDark.value ? '#9CA3AF' : '#6B7280', rotate: 45, interval: Math.max(1, Math.floor(timeLabels.length / 6)) }, axisLine: { lineStyle: { color: isDark.value ? '#F3F4F6' : '#858997' } }, splitLine: { show: false } },
    yAxis: { type: 'value' as const, name: t('dashboard.traffic_unit', { unit }), nameTextStyle: { color: isDark.value ? '#9CA3AF' : '#6B7280' }, axisLabel: { color: isDark.value ? '#9CA3AF' : '#6B7280', formatter: `{value} ${unit}` }, axisLine: { lineStyle: { color: isDark.value ? '#4B5563' : '#E5E7EB' } }, splitLine: { lineStyle: { color: isDark.value ? '#F3F4F6' : '#858997' } }, min: 0 },
    series: [
      { name: t('dashboard.ingress_traffic', { type: type.toUpperCase() }), type: 'line', smooth: true, smoothMonotone: 'x', symbol: 'circle', symbolSize: 4, showSymbol: true, itemStyle: { color: colors[0] }, lineStyle: { width: 2.5, color: colors[0], cap: 'round', join: 'round' }, areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: colors[0] + '80' }, { offset: 1, color: colors[0] + '20' }] } }, data: ingressValues, emphasis: { focus: 'series', lineStyle: { width: 3 } }, animation: false },
      { name: t('dashboard.egress_traffic', { type: type.toUpperCase() }), type: 'line', smooth: true, smoothMonotone: 'x', symbol: 'circle', symbolSize: 4, showSymbol: true, itemStyle: { color: colors[1] }, lineStyle: { width: 2.5, color: colors[1], cap: 'round', join: 'round' }, areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: colors[1] + '80' }, { offset: 1, color: colors[1] + '20' }] } }, data: egressValues, emphasis: { focus: 'series', lineStyle: { width: 3 } }, animation: false },
    ],
  }
}

const ipv4ChartOption = computed(() => getLineChartOption(trendDataIPv4.value, 'ipv4'))
const ipv6ChartOption = computed(() => getLineChartOption(trendDataIPv6.value, 'ipv6'))

function getDonutOption(data: Record<string, number>, colors: Array<{ start: string; end: string }>, totalLabel: string) {
  const chartData = Object.entries(data).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  const totalAttacks = chartData.reduce((sum, item) => sum + item.value, 0)
  if (chartData.length === 0) {
    return { graphic: { elements: [{ type: 'group', left: 'center', top: 'center', children: [{ type: 'text', style: { text: t('dashboard.no_threats'), fontSize: 14, fill: isDark.value ? '#6B7280' : '#9CA3AF', textAlign: 'center' } }] }] } }
  }
  return {
    graphic: { elements: [] },
    tooltip: { trigger: 'item' as const, backgroundColor: isDark.value ? 'rgba(31,41,55,0.95)' : 'rgba(255,255,255,0.95)', borderColor: isDark.value ? '#4B5563' : '#E5E7EB', borderWidth: 1, textStyle: { color: isDark.value ? '#F3F4F6' : '#1F2937' }, formatter: (params: any) => `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${params.color};margin-right:6px;"></span><b>${params.name}</b><br/>${t('dashboard.count')}: ${params.value}<br/>${t('dashboard.proportion')}: ${params.percent}%` },
    series: [{ type: 'pie', radius: ['50%', '78%'], center: ['50%', '50%'], silent: true, avoidLabelOverlap: true, itemStyle: { borderRadius: 6, borderColor: isDark.value ? '#4B5563' : '#fff', borderWidth: 3 }, label: { show: true, position: 'center', formatter: () => `{total|${totalAttacks}}\n{label|${totalLabel}}`, rich: { total: { fontSize: 28, fontWeight: 'bold', color: isDark.value ? '#F3F4F6' : '#1F2937', lineHeight: 36 }, label: { fontSize: 13, color: isDark.value ? '#9CA3AF' : '#6B7280', lineHeight: 22 } } }, labelLine: { show: false }, data: chartData.map((item, index) => { const cp = colors[index % colors.length]; return { ...item, itemStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: cp.start }, { offset: 1, color: cp.end }] } } } }), animationType: 'scale', animationEasing: 'elasticOut', animationDelay: () => Math.random() * 200 }],
  }
}

const attackDonutOption = computed(() => getDonutOption(attackTypeCounts.value, DONUT_COLORS, t('dashboard.total')))
const protocolDonutOption = computed(() => getDonutOption(protocolCounts.value, PROTOCOL_COLORS, t('dashboard.total')))

function getLegendData(data: Record<string, number>, colors: Array<{ start: string; end: string }>) {
  const items = Object.entries(data).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  const total = items.reduce((s, i) => s + i.value, 0)
  return items.map((item, index) => ({ ...item, color: colors[index % colors.length].start, percent: total > 0 ? ((item.value / total) * 100).toFixed(1) : '0' }))
}
const attackChartLegend = computed(() => getLegendData(attackTypeCounts.value, DONUT_COLORS))
const protocolChartLegend = computed(() => getLegendData(protocolCounts.value, PROTOCOL_COLORS))
</script>

<template>
  <div v-if="isLoading" class="space-y-6 animate-fade-in">
    <!-- Skeleton: header -->
    <div class="flex items-center justify-between">
      <div>
        <div class="bg-slate-200 dark:bg-slate-700 animate-pulse rounded h-7 w-48 mb-2" />
        <div class="bg-slate-200 dark:bg-slate-700 animate-pulse rounded h-4 w-64" />
      </div>
      <div class="flex gap-3">
        <div class="bg-slate-200 dark:bg-slate-700 animate-pulse rounded h-9 w-28" />
        <div class="bg-slate-200 dark:bg-slate-700 animate-pulse rounded h-9 w-28" />
      </div>
    </div>
    <!-- Skeleton: stat cards -->
    <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
      <div v-for="i in 4" :key="i" class="ng-card p-4">
        <div class="bg-slate-200 dark:bg-slate-700 animate-pulse rounded h-3 w-20 mb-3" />
        <div class="bg-slate-200 dark:bg-slate-700 animate-pulse rounded h-8 w-28 mb-2" />
        <div class="bg-slate-200 dark:bg-slate-700 animate-pulse rounded h-3 w-16" />
      </div>
    </div>
    <!-- Skeleton: charts -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div v-for="i in 2" :key="i" class="ng-card p-5">
        <div class="bg-slate-200 dark:bg-slate-700 animate-pulse rounded h-4 w-32 mb-4" />
        <div class="bg-slate-200 dark:bg-slate-700 animate-pulse rounded h-64 w-full" />
      </div>
    </div>
  </div>
  <div v-else-if="connectionStatus === 'error' && !summary" class="flex items-center justify-center min-h-[60vh]">
    <div class="text-center">
      <font-awesome-icon icon="fa-solid fa-server" class="text-red-500 text-6xl mb-4" />
      <h2 class="text-2xl font-bold text-gray-800 dark:text-gray-200 mb-2">{{ t('dashboard.connection_error') }}</h2>
      <p class="text-gray-600 dark:text-gray-400 mb-4">{{ t('dashboard.connection_error_desc') }}</p>
      <button class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors" @click="reloadPage">Reload</button>
    </div>
  </div>
  <div v-else>
    <div class="mb-8">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('dashboard.title') }}</h1>
          <p :class="isDark ? 'text-gray-400' : 'text-gray-600'">{{ t('dashboard.subtitle') }}</p>
        </div>
        <div class="flex items-center space-x-6">
          <div class="flex items-center space-x-2">
            <font-awesome-icon icon="fa-solid fa-clock" :class="isDark ? 'text-gray-400' : 'text-gray-500'" />
            <label :class="['text-sm', isDark ? 'text-gray-400' : 'text-gray-500']">{{ t('dashboard.time_range') }}</label>
            <select v-model="apiTimeRange" class="text-sm border border-gray-300 rounded px-3 py-1 bg-white focus:outline-none focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-300">
              <option value="1min">{{ t('dashboard.time_1min') }}</option>
              <option value="10min">{{ t('dashboard.time_10min') }}</option>
              <option value="1hour">{{ t('dashboard.time_1hour') }}</option>
            </select>
          </div>
          <div class="flex items-center space-x-2">
            <label :class="['text-sm', isDark ? 'text-gray-400' : 'text-gray-500']">{{ t('dashboard.update_interval') }}</label>
            <select v-model.number="wsIntervalSecs" class="text-sm border border-gray-300 rounded px-2 py-1 bg-white focus:outline-none focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-300">
              <option v-for="i in UPDATE_INTERVALS" :key="i.value" :value="i.value">{{ i.label }}</option>
            </select>
          </div>
          <button :class="['px-3 py-1 rounded-md text-sm font-medium transition-colors flex items-center space-x-1', isPaused ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-orange-100 text-orange-700 hover:bg-orange-200']" @click="setIsPaused(!isPaused)">
            <font-awesome-icon :icon="isPaused ? 'fa-solid fa-play' : 'fa-solid fa-pause'" class="text-xs" />
            <span>{{ isPaused ? t('dashboard.resume') : t('dashboard.pause') }}</span>
          </button>
          <div v-if="lastUpdateTime" :class="['text-xs', isDark ? 'text-gray-400' : 'text-gray-500']">{{ t('dashboard.last_update', { time: lastUpdateTime.toLocaleTimeString() }) }}</div>
        </div>
      </div>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
      <div v-for="card in statsCards" :key="card.title" :class="[isDark ? 'bg-gray-600' : 'bg-white', 'rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow duration-300']">
        <div class="flex items-center justify-between">
          <div>
            <p :class="['text-sm font-medium mb-1', isDark ? 'text-gray-400' : 'text-gray-600']">{{ card.title }}</p>
            <p :class="['text-2xl font-bold', isDark ? 'text-white' : 'text-gray-900']">{{ card.value }}</p>
          </div>
          <div :class="[card.bgColor, 'p-3 rounded-lg']">
            <font-awesome-icon :icon="card.icon" :class="[card.iconColor, 'text-xl']" />
          </div>
        </div>
      </div>
    </div>
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-8">
      <div :class="[isDark ? 'bg-gray-600' : 'bg-white', 'rounded-lg shadow-md p-6']">
        <div class="flex items-center mb-4">
          <font-awesome-icon icon="fa-solid fa-chart-line" class="text-blue-600 mr-2" />
          <h2 :class="['text-xl font-semibold', isDark ? 'text-white' : 'text-gray-900']">{{ t('dashboard.ipv4_trends') }}</h2>
        </div>
        <v-chart :option="ipv4ChartOption" autoresize style="width: 100%; height: 320px" />
      </div>
      <div :class="[isDark ? 'bg-gray-600' : 'bg-white', 'rounded-lg shadow-md p-6']">
        <div class="flex items-center mb-4">
          <font-awesome-icon icon="fa-solid fa-chart-line" class="text-green-600 mr-2" />
          <h2 :class="['text-xl font-semibold', isDark ? 'text-white' : 'text-gray-900']">{{ t('dashboard.ipv6_trends') }}</h2>
        </div>
        <v-chart :option="ipv6ChartOption" autoresize style="width: 100%; height: 320px" />
      </div>
    </div>
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-8 mt-8">
      <div :class="[isDark ? 'bg-gray-600' : 'bg-white', 'rounded-lg shadow-md p-6']">
        <div class="flex items-center mb-4">
          <font-awesome-icon icon="fa-solid fa-shield-halved" class="text-red-500 mr-2" />
          <h2 :class="['text-xl font-semibold', isDark ? 'text-white' : 'text-gray-900']">{{ t('dashboard.attack_type_dist') }}</h2>
        </div>
        <v-chart :option="attackDonutOption" autoresize style="width: 100%; height: 280px" />
        <div v-if="attackChartLegend.length > 0" class="grid grid-cols-2 gap-x-4 gap-y-2 mt-2 px-2">
          <div v-for="item in attackChartLegend" :key="item.name" class="flex items-center justify-between text-sm">
            <div class="flex items-center min-w-0"><span class="w-3 h-3 rounded-full flex-shrink-0 mr-2" :style="{ background: item.color }" /><span :class="['truncate', isDark ? 'text-gray-300' : 'text-gray-700']">{{ item.name }}</span></div>
            <div class="flex items-center space-x-2 ml-2 flex-shrink-0"><span :class="['font-semibold', isDark ? 'text-gray-200' : 'text-gray-900']">{{ item.value }}</span><span :class="['text-xs', isDark ? 'text-gray-500' : 'text-gray-400']">{{ item.percent }}%</span></div>
          </div>
        </div>
      </div>
      <div :class="[isDark ? 'bg-gray-600' : 'bg-white', 'rounded-lg shadow-md p-6']">
        <div class="flex items-center mb-4">
          <font-awesome-icon icon="fa-solid fa-network-wired" class="text-blue-500 mr-2" />
          <h2 :class="['text-xl font-semibold', isDark ? 'text-white' : 'text-gray-900']">{{ t('dashboard.attack_proto_dist') }}</h2>
        </div>
        <v-chart :option="protocolDonutOption" autoresize style="width: 100%; height: 280px" />
        <div v-if="protocolChartLegend.length > 0" class="grid grid-cols-2 gap-x-4 gap-y-2 mt-2 px-2">
          <div v-for="item in protocolChartLegend" :key="item.name" class="flex items-center justify-between text-sm">
            <div class="flex items-center min-w-0"><span class="w-3 h-3 rounded-full flex-shrink-0 mr-2" :style="{ background: item.color }" /><span :class="['truncate', isDark ? 'text-gray-300' : 'text-gray-700']">{{ item.name }}</span></div>
            <div class="flex items-center space-x-2 ml-2 flex-shrink-0"><span :class="['font-semibold', isDark ? 'text-gray-200' : 'text-gray-900']">{{ item.value }}</span><span :class="['text-xs', isDark ? 'text-gray-500' : 'text-gray-400']">{{ item.percent }}%</span></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
