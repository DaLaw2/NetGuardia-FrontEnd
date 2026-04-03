<script setup lang="ts">
defineOptions({ name: 'OverviewView' })
import { ref, computed, watch, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useThemeStore } from '@/stores/theme'
import { useWebSocketStore } from '@/stores/websocket'
import { useFlowData } from '@/composables/useFlowData'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import VChart from 'vue-echarts'
import * as echarts from 'echarts/core'
import { LineChart, PieChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent, GraphicComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([LineChart, PieChart, GridComponent, TooltipComponent, LegendComponent, GraphicComponent, CanvasRenderer])

// --- Types ---
interface AlertData {
  timestamp: string
  attack_type: string
  source_ip: string
  confidence: number
}

interface AutoBlock {
  id: number
  ip: string
  playbook_name: string
  expires_at: string
  created_at: string
}

interface Playbook { id: number; name: string; enabled: boolean }
interface SoarExecution { id: number; executed_at: string }
interface TrendDataPoint { time: string; value: number }

// --- Helpers ---
const formatRate = (bytesPerSec: number): string => {
  const units = ['B/s', 'KB/s', 'MB/s', 'GB/s', 'TB/s']
  if (bytesPerSec < 1024) return `${Math.round(bytesPerSec)} ${units[0]}`
  let i = 0; let value = bytesPerSec
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++ }
  return `${value.toFixed(1)} ${units[i]}`
}

const timeAgo = (timestamp: string): string => {
  const diffSec = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000)
  if (diffSec < 5) return 'just now'
  if (diffSec < 60) return `${diffSec}s ago`
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`
  return `${Math.floor(diffSec / 86400)}d ago`
}

const severityColor = (c: number) => c >= 0.9 ? 'ng-badge-red' : c >= 0.7 ? 'ng-badge-amber' : c >= 0.5 ? 'ng-badge-amber' : 'ng-badge-blue'
const severityLabel = (c: number) => c >= 0.9 ? 'Critical' : c >= 0.7 ? 'High' : c >= 0.5 ? 'Medium' : 'Low'

const getProtocolName = (p: number) => {
  switch (p) { case 1: return 'ICMP'; case 6: return 'TCP'; case 17: return 'UDP'; case 58: return 'ICMPv6'; default: return `Proto ${p}` }
}

const getBestChartUnit = (dataArray: TrendDataPoint[]): { unit: string; divisor: number } => {
  if (dataArray.length === 0) return { unit: 'B', divisor: 1 }
  const maxBytes = Math.max(...dataArray.map(p => p.value))
  if (maxBytes < 10 * 1024) return { unit: 'B', divisor: 1 }
  if (maxBytes < 10 * 1024 * 1024) return { unit: 'KB', divisor: 1024 }
  if (maxBytes < 10 * 1024 * 1024 * 1024) return { unit: 'MB', divisor: 1024 * 1024 }
  return { unit: 'GB', divisor: 1024 * 1024 * 1024 }
}

type SystemStatus = 'good' | 'warning' | 'critical'

// --- Setup ---
const { t } = useI18n()
const authStore = useAuthStore()
const themeStore = useThemeStore()
const wsStore = useWebSocketStore()
const toastStore = useToastStore()
const { get } = useApi()
const isDark = computed(() => themeStore.isDark)

// Controls
const wsIntervalSecs = ref(2)
const isPaused = ref(false)

const { summary: flowSummary, isConnected: flowConnected, setIsPaused, setIntervalSecs } = useFlowData({ intervalSecs: wsIntervalSecs.value })
watch(wsIntervalSecs, v => setIntervalSecs(v))

// State
const threatCount = ref(0)
const recentThreats = ref<AlertData[]>([])
const blocks = ref<AutoBlock[]>([])
const playbooks = ref<Playbook[]>([])
const lastExecution = ref<string | null>(null)
const isLoadingSoar = ref(true)
const attackTypeCounts = ref<Record<string, number>>({})
const protocolCounts = ref<Record<string, number>>({})

// Traffic trend data
const trendIPv4Ingress = ref<TrendDataPoint[]>([])
const trendIPv4Egress = ref<TrendDataPoint[]>([])
const trendIPv6Ingress = ref<TrendDataPoint[]>([])
const trendIPv6Egress = ref<TrendDataPoint[]>([])

// Health
const healthData = ref<any>(null)
const systemStatus = computed<SystemStatus>(() => {
  if (!healthData.value) return 'good'
  const cpu = healthData.value.cpu_usage ?? 0
  const mem = healthData.value.memory_usage?.usage_percent ?? 0
  if (cpu > 90 || mem > 90) return 'critical'
  if (cpu > 80 || mem > 80) return 'warning'
  return 'good'
})

const statusConfig = computed(() => ({
  good: { color: 'text-emerald-500', label: t('overview.status_good') },
  warning: { color: 'text-amber-500', label: t('overview.status_warning') },
  critical: { color: 'text-red-500', label: t('overview.status_critical') },
}))

const currentStatus = computed(() => statusConfig.value[systemStatus.value])

// Derived
const totalBps = computed(() => {
  const s = flowSummary.value
  if (!s) return 0
  return (s.ingress_bps_v4 || 0) + (s.egress_bps_v4 || 0) + (s.ingress_bps_v6 || 0) + (s.egress_bps_v6 || 0)
})

// --- WebSocket watchers ---
watch(() => wsStore.alertData, (alert) => {
  if (!alert) return
  threatCount.value++
  const data = typeof alert === 'string' ? JSON.parse(alert) : alert
  const entry: AlertData = {
    timestamp: data.timestamp ? new Date(data.timestamp * 1000).toISOString() : new Date().toISOString(),
    attack_type: data.attack_type || 'Unknown',
    source_ip: data.src_ip || data.source_ip || 'N/A',
    confidence: data.confidence ?? 0.5,
  }
  recentThreats.value = [entry, ...recentThreats.value].slice(0, 10)

  if (data.is_attack) {
    if (data.attack_type) attackTypeCounts.value = { ...attackTypeCounts.value, [data.attack_type]: (attackTypeCounts.value[data.attack_type] || 0) + 1 }
    if (data.protocol !== undefined) {
      const proto = getProtocolName(data.protocol)
      protocolCounts.value = { ...protocolCounts.value, [proto]: (protocolCounts.value[proto] || 0) + 1 }
    }
  }
})

watch(() => wsStore.healthData, (data) => { if (data) healthData.value = data })

// Track traffic trend
const maxPoints = 30
watch(() => flowSummary.value, (s) => {
  if (!s) return
  const now = new Date()
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
  const addPoint = (prev: TrendDataPoint[], value: number) => [...prev, { time: timeStr, value }].slice(-maxPoints)
  trendIPv4Ingress.value = addPoint(trendIPv4Ingress.value, s.ingress_bps_v4)
  trendIPv4Egress.value = addPoint(trendIPv4Egress.value, s.egress_bps_v4)
  trendIPv6Ingress.value = addPoint(trendIPv6Ingress.value, s.ingress_bps_v6)
  trendIPv6Egress.value = addPoint(trendIPv6Egress.value, s.egress_bps_v6)
})

// --- Fetch SOAR ---
onMounted(async () => {
  isLoadingSoar.value = true
  try {
    const [b, p, e] = await Promise.allSettled([
      get<AutoBlock[]>(urls.soar.blocks),
      get<Playbook[]>(urls.soar.playbooks),
      get<SoarExecution[]>(urls.soar.executions),
    ])
    if (b.status === 'fulfilled' && Array.isArray(b.value)) blocks.value = b.value
    if (p.status === 'fulfilled' && Array.isArray(p.value)) playbooks.value = p.value
    if (e.status === 'fulfilled' && Array.isArray(e.value) && e.value.length > 0) {
      const sorted = e.value.sort((a, b) => new Date(b.executed_at).getTime() - new Date(a.executed_at).getTime())
      lastExecution.value = sorted[0].executed_at
    }
  } catch { toastStore.error(t('common.error')) }
  finally { isLoadingSoar.value = false }
})

// --- Chart: Traffic Trend (main) ---
function makeLineOption(ingressData: TrendDataPoint[], egressData: TrendDataPoint[], colors: [string, string], ingressLabel: string, egressLabel: string) {
  const allData = [...ingressData, ...egressData]
  const { unit, divisor } = getBestChartUnit(allData)
  const times = ingressData.map(p => p.time)
  return {
    animation: false,
    grid: { top: 30, right: 16, bottom: 24, left: 55 },
    tooltip: {
      trigger: 'axis' as const,
      backgroundColor: isDark.value ? '#1e293b' : '#fff',
      borderColor: isDark.value ? '#334155' : '#e2e8f0',
      textStyle: { color: isDark.value ? '#e2e8f0' : '#1e293b', fontSize: 12 },
    },
    legend: { data: [ingressLabel, egressLabel], top: 0, textStyle: { color: isDark.value ? '#94a3b8' : '#64748b', fontSize: 11 } },
    xAxis: {
      type: 'category' as const, data: times, boundaryGap: false,
      axisLabel: { fontSize: 10, color: isDark.value ? '#64748b' : '#94a3b8', interval: Math.max(1, Math.floor(times.length / 6)) },
      axisLine: { lineStyle: { color: isDark.value ? '#1e293b' : '#e2e8f0' } },
    },
    yAxis: {
      type: 'value' as const, min: 0,
      axisLabel: { fontSize: 10, color: isDark.value ? '#64748b' : '#94a3b8', formatter: (v: number) => `${v.toFixed(0)} ${unit}` },
      splitLine: { lineStyle: { color: isDark.value ? '#1e293b' : '#f1f5f9' } },
    },
    series: [
      { name: ingressLabel, type: 'line', smooth: true, showSymbol: false, lineStyle: { width: 2, color: colors[0] }, areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: colors[0] + '40' }, { offset: 1, color: colors[0] + '05' }] } }, data: ingressData.map(p => p.value / divisor) },
      { name: egressLabel, type: 'line', smooth: true, showSymbol: false, lineStyle: { width: 2, color: colors[1] }, areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: colors[1] + '40' }, { offset: 1, color: colors[1] + '05' }] } }, data: egressData.map(p => p.value / divisor) },
    ],
  }
}

const ipv4ChartOption = computed(() => makeLineOption(trendIPv4Ingress.value, trendIPv4Egress.value, ['#3b82f6', '#ef4444'], t('dashboard.ingress_traffic', { type: 'IPv4' }), t('dashboard.egress_traffic', { type: 'IPv4' })))
const ipv6ChartOption = computed(() => makeLineOption(trendIPv6Ingress.value, trendIPv6Egress.value, ['#10b981', '#f59e0b'], t('dashboard.ingress_traffic', { type: 'IPv6' }), t('dashboard.egress_traffic', { type: 'IPv6' })))

// --- Chart: Attack donut ---
function makeDonutOption(data: Record<string, number>, totalLabel: string) {
  const COLORS = ['#ef4444', '#f59e0b', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899', '#f97316', '#06b6d4']
  const chartData = Object.entries(data).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  const total = chartData.reduce((sum, i) => sum + i.value, 0)
  if (chartData.length === 0) return { graphic: { elements: [{ type: 'group', left: 'center', top: 'center', children: [{ type: 'text', style: { text: t('dashboard.no_threats'), fontSize: 13, fill: isDark.value ? '#64748b' : '#94a3b8', textAlign: 'center' } }] }] } }
  return {
    graphic: { elements: [] },
    tooltip: { trigger: 'item' as const, backgroundColor: isDark.value ? '#1e293b' : '#fff', borderColor: isDark.value ? '#334155' : '#e2e8f0', textStyle: { color: isDark.value ? '#e2e8f0' : '#1e293b' } },
    series: [{ type: 'pie', radius: ['50%', '78%'], center: ['50%', '50%'], avoidLabelOverlap: true,
      itemStyle: { borderRadius: 4, borderColor: isDark.value ? '#111827' : '#fff', borderWidth: 2 },
      label: { show: true, position: 'center', formatter: () => `{total|${total}}\n{label|${totalLabel}}`, rich: { total: { fontSize: 24, fontWeight: 'bold', color: isDark.value ? '#e2e8f0' : '#1e293b', lineHeight: 32 }, label: { fontSize: 12, color: isDark.value ? '#64748b' : '#94a3b8', lineHeight: 20 } } },
      labelLine: { show: false },
      data: chartData.map((item, i) => ({ ...item, itemStyle: { color: COLORS[i % COLORS.length] } })),
    }],
  }
}

const attackDonutOption = computed(() => makeDonutOption(attackTypeCounts.value, t('dashboard.total')))
const protocolDonutOption = computed(() => makeDonutOption(protocolCounts.value, t('dashboard.total')))

// Quick links
const quickLinks = computed(() => {
  const links = [
    { href: '/access-control', icon: 'fa-solid fa-shield-halved', label: t('nav.access_control'), permission: 'access_control:read' },
    { href: '/geo-block', icon: 'fa-solid fa-globe', label: t('nav.geo_block'), permission: 'geo_block:read' },
    { href: '/dns-filter', icon: 'fa-solid fa-filter', label: t('nav.dns_filter'), permission: 'dns_filter:read' },
    { href: '/rate-limit', icon: 'fa-solid fa-gauge', label: t('nav.rate_limit'), permission: 'rate_limit:read' },
    { href: '/protocol-filter', icon: 'fa-solid fa-network-wired', label: t('nav.protocol_filter'), permission: 'protocol_filter:read' },
    { href: '/soar', icon: 'fa-solid fa-bolt', label: t('nav.soar'), permission: 'system:read' },
  ]
  return links.filter(link => {
    const [resource, action] = link.permission.split(':')
    return authStore.hasPermission(resource, action)
  })
})

const hasTrafficData = computed(() => trendIPv4Ingress.value.length >= 2 || trendIPv6Ingress.value.length >= 2)
</script>

<template>
  <div class="space-y-5 animate-fade-in" role="main">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('overview.title') }}</h1>
        <p class="ng-page-subtitle text-slate-500 dark:text-slate-400">{{ t('overview.subtitle') }}</p>
      </div>
      <div class="flex items-center gap-3">
        <!-- Controls -->
        <div class="hidden sm:flex items-center gap-2">
          <select v-model.number="wsIntervalSecs" class="ng-input !w-auto !py-1 !px-2 !text-xs">
            <option :value="1">1s</option>
            <option :value="2">2s</option>
            <option :value="5">5s</option>
            <option :value="10">10s</option>
          </select>
          <button @click="setIsPaused(!isPaused); isPaused = !isPaused" :class="['ng-btn !py-1 !px-2.5 !text-xs', isPaused ? 'ng-badge-amber' : 'ng-btn-ghost']">
            <font-awesome-icon :icon="isPaused ? 'fa-solid fa-play' : 'fa-solid fa-pause'" class="text-[10px]" />
          </button>
        </div>
        <div class="ng-live-dot" />
        <span class="text-xs text-slate-500 dark:text-slate-400 font-medium">LIVE</span>
      </div>
    </div>

    <!-- Stat Metrics — inline, no cards -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-stagger">
      <div class="ng-card p-4">
        <p class="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">{{ t('overview.threats_today') }}</p>
        <p class="ng-stat-value text-red-400">{{ threatCount }}</p>
      </div>
      <div class="ng-card p-4">
        <p class="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">{{ t('overview.soar_blocks') }}</p>
        <p class="ng-stat-value text-amber-400">{{ blocks.length }}</p>
      </div>
      <div class="ng-card p-4">
        <p class="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">{{ t('overview.traffic') }}</p>
        <p class="ng-stat-value text-blue-400">{{ formatRate(totalBps) }}</p>
        <p v-if="!flowConnected" class="text-[10px] text-slate-600 mt-0.5">{{ t('common.loading') }}</p>
      </div>
      <div class="ng-card p-4">
        <p class="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">{{ t('overview.system_health') }}</p>
        <p :class="['ng-stat-value', currentStatus.color]">{{ currentStatus.label }}</p>
      </div>
    </div>

    <!-- Traffic bandwidth cards (from Dashboard) -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div class="ng-card p-3">
        <p class="text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">{{ t('dashboard.ipv4_ingress') }}</p>
        <p class="ng-data text-base font-semibold text-slate-800 dark:text-slate-200">{{ formatRate(flowSummary?.ingress_bps_v4 ?? 0) }}</p>
      </div>
      <div class="ng-card p-3">
        <p class="text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">{{ t('dashboard.ipv4_egress') }}</p>
        <p class="ng-data text-base font-semibold text-slate-800 dark:text-slate-200">{{ formatRate(flowSummary?.egress_bps_v4 ?? 0) }}</p>
      </div>
      <div class="ng-card p-3">
        <p class="text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">{{ t('dashboard.ipv6_ingress') }}</p>
        <p class="ng-data text-base font-semibold text-slate-800 dark:text-slate-200">{{ formatRate(flowSummary?.ingress_bps_v6 ?? 0) }}</p>
      </div>
      <div class="ng-card p-3">
        <p class="text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">{{ t('dashboard.ipv6_egress') }}</p>
        <p class="ng-data text-base font-semibold text-slate-800 dark:text-slate-200">{{ formatRate(flowSummary?.egress_bps_v6 ?? 0) }}</p>
      </div>
    </div>

    <!-- Main: Traffic Charts (asymmetric 2/3 + 1/3) -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <!-- Traffic Trends (2/3) -->
      <div class="lg:col-span-2 space-y-4">
        <div class="ng-card p-4">
          <h2 class="text-[13px] font-semibold text-slate-900 dark:text-slate-200 uppercase tracking-wider mb-3">{{ t('dashboard.ipv4_trends') }}</h2>
          <div class="h-56">
            <div v-if="!hasTrafficData" class="flex items-center justify-center h-full text-sm text-slate-500 dark:text-slate-400">
              <div class="flex items-center gap-2">
                <div class="ng-live-dot" />
                {{ flowConnected ? t('common.loading') : t('home.connecting') }}
              </div>
            </div>
            <v-chart v-else :option="ipv4ChartOption" autoresize style="height: 100%; width: 100%" />
          </div>
        </div>
        <div class="ng-card p-4">
          <h2 class="text-[13px] font-semibold text-slate-900 dark:text-slate-200 uppercase tracking-wider mb-3">{{ t('dashboard.ipv6_trends') }}</h2>
          <div class="h-56">
            <div v-if="!hasTrafficData" class="flex items-center justify-center h-full text-sm text-slate-500 dark:text-slate-400">
              <div class="flex items-center gap-2">
                <div class="ng-live-dot" />
                {{ flowConnected ? t('common.loading') : t('home.connecting') }}
              </div>
            </div>
            <v-chart v-else :option="ipv6ChartOption" autoresize style="height: 100%; width: 100%" />
          </div>
        </div>
      </div>

      <!-- Sidebar (1/3): Threats + SOAR -->
      <div class="space-y-4">
        <!-- Recent Threats -->
        <div class="ng-card p-4">
          <h2 class="text-[13px] font-semibold text-slate-900 dark:text-slate-200 uppercase tracking-wider mb-3">{{ t('overview.recent_threats') }}</h2>
          <div v-if="recentThreats.length === 0" class="ng-empty !py-6">
            <font-awesome-icon icon="fa-solid fa-circle-check" class="ng-empty-icon text-emerald-500/40" />
            <p class="ng-empty-text">{{ t('overview.no_threats') }}</p>
          </div>
          <div v-else class="space-y-2">
            <div v-for="(threat, idx) in recentThreats.slice(0, 6)" :key="`${threat.timestamp}-${idx}`" class="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/40 last:border-0">
              <div class="min-w-0 mr-2">
                <p class="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">{{ threat.attack_type }}</p>
                <p class="ng-data text-[11px] text-slate-500 dark:text-slate-400">{{ threat.source_ip }}</p>
              </div>
              <span :class="['ng-badge text-[10px]', severityColor(threat.confidence)]">{{ severityLabel(threat.confidence) }}</span>
            </div>
          </div>
        </div>

        <!-- SOAR Activity -->
        <div class="ng-card p-4">
          <h2 class="text-[13px] font-semibold text-slate-900 dark:text-slate-200 uppercase tracking-wider mb-3">{{ t('overview.soar_activity') }}</h2>
          <div v-if="isLoadingSoar" class="space-y-3">
            <div v-for="i in 3" :key="i" class="flex items-center justify-between py-2">
              <div class="ng-skeleton h-3 w-24" />
              <div class="ng-skeleton h-5 w-10" />
            </div>
          </div>
          <div v-else class="space-y-0">
            <div class="flex items-center justify-between py-2.5 border-b border-slate-100 dark:border-slate-800/40">
              <span class="text-sm text-slate-500 dark:text-slate-400">{{ t('overview.active_blocks') }}</span>
              <span class="ng-data text-amber-400 font-semibold">{{ blocks.length }}</span>
            </div>
            <div class="flex items-center justify-between py-2.5 border-b border-slate-100 dark:border-slate-800/40">
              <span class="text-sm text-slate-500 dark:text-slate-400">{{ t('overview.playbooks') }}</span>
              <span class="ng-data text-slate-300 font-semibold">{{ playbooks.length }}</span>
            </div>
            <div class="flex items-center justify-between py-2.5">
              <span class="text-sm text-slate-500 dark:text-slate-400">{{ t('overview.last_execution') }}</span>
              <span class="ng-data text-slate-400">{{ lastExecution ? timeAgo(lastExecution) : '—' }}</span>
            </div>
          </div>
        </div>

        <!-- Quick Links -->
        <div class="ng-card p-4">
          <h2 class="text-[13px] font-semibold text-slate-900 dark:text-slate-200 uppercase tracking-wider mb-3">{{ t('overview.quick_links') }}</h2>
          <div class="grid grid-cols-2 gap-1.5">
            <router-link v-for="link in quickLinks" :key="link.href" :to="link.href" class="ng-card ng-card-interactive flex items-center gap-2 px-2.5 py-2 no-underline group">
              <font-awesome-icon :icon="link.icon" class="text-[10px] text-slate-500 dark:text-slate-400 group-hover:text-blue-400 transition-colors" />
              <span class="text-[12px] text-slate-700 dark:text-slate-400 group-hover:text-blue-400 transition-colors truncate">{{ link.label }}</span>
            </router-link>
          </div>
        </div>
      </div>
    </div>

    <!-- Bottom: Attack Distribution (donuts) -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div class="ng-card p-4">
        <h2 class="text-[13px] font-semibold text-slate-900 dark:text-slate-200 uppercase tracking-wider mb-3">{{ t('dashboard.attack_type_dist') }}</h2>
        <div class="h-56">
          <v-chart :option="attackDonutOption" autoresize style="width: 100%; height: 100%" />
        </div>
      </div>
      <div class="ng-card p-4">
        <h2 class="text-[13px] font-semibold text-slate-900 dark:text-slate-200 uppercase tracking-wider mb-3">{{ t('dashboard.attack_proto_dist') }}</h2>
        <div class="h-56">
          <v-chart :option="protocolDonutOption" autoresize style="width: 100%; height: 100%" />
        </div>
      </div>
    </div>
  </div>
</template>
