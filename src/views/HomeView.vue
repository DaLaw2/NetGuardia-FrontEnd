<script setup lang="ts">
defineOptions({ name: 'HomeView' })
import { ref, computed, watch, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useThemeStore } from '@/stores/theme'
import { useWebSocketStore } from '@/stores/websocket'
import { useFlowData } from '@/composables/useFlowData'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { urls } from '@/config'
import VChart from 'vue-echarts'
import * as echarts from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer])

// --- Types ---

interface AlertData {
  timestamp: string
  attack_type: string
  source_ip: string
  confidence: number
  severity?: string
  protocol?: string
}

interface AutoBlock {
  id: number
  ip: string
  playbook_name: string
  expires_at: string
  created_at: string
}

interface Playbook {
  id: number
  name: string
  enabled: boolean
}

interface SoarExecution {
  id: number
  executed_at: string
}

interface HealthData {
  cpu_usage: number
  memory_usage: { usage_percent: number }
  temperature: number
}

type SystemStatus = 'good' | 'warning' | 'critical'

// --- Helpers ---

const formatRate = (bytesPerSec: number): string => {
  const units = ['B/s', 'KB/s', 'MB/s', 'GB/s', 'TB/s']
  if (bytesPerSec < 1024) return `${Math.round(bytesPerSec)} ${units[0]}`
  let i = 0
  let value = bytesPerSec
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024
    i++
  }
  return `${value.toFixed(1)} ${units[i]}`
}

const timeAgo = (timestamp: string): string => {
  const now = Date.now()
  const then = new Date(timestamp).getTime()
  const diffSec = Math.floor((now - then) / 1000)
  if (diffSec < 5) return 'just now'
  if (diffSec < 60) return `${diffSec}s ago`
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`
  return `${Math.floor(diffSec / 86400)}d ago`
}

const deriveStatus = (health: HealthData | null): SystemStatus => {
  if (!health) return 'good'
  const cpu = health.cpu_usage ?? 0
  const mem = health.memory_usage?.usage_percent ?? 0
  const temp = health.temperature ?? 0
  if (cpu > 90 || mem > 90 || temp > 90) return 'critical'
  if (cpu > 80 || mem > 80 || temp > 80) return 'warning'
  return 'good'
}

const severityColor = (confidence: number): string => {
  if (confidence >= 0.9) return 'ng-badge-red'
  if (confidence >= 0.7) return 'ng-badge-amber'
  if (confidence >= 0.5) return 'ng-badge-amber'
  return 'ng-badge-blue'
}

const severityLabel = (confidence: number): string => {
  if (confidence >= 0.9) return 'Critical'
  if (confidence >= 0.7) return 'High'
  if (confidence >= 0.5) return 'Medium'
  return 'Low'
}

// --- Setup ---

const { t } = useI18n()
const authStore = useAuthStore()
const themeStore = useThemeStore()
const wsStore = useWebSocketStore()
const toastStore = useToastStore()
const { get } = useApi()

const threatCount = ref(0)
const recentThreats = ref<AlertData[]>([])
const blocks = ref<AutoBlock[]>([])
const playbooks = ref<Playbook[]>([])
const lastExecution = ref<string | null>(null)
const healthData = ref<HealthData | null>(null)
const trafficHistory = ref<{ time: string; bps: number }[]>([])
const isLoadingSoar = ref(true)

const { summary: flowSummary, isConnected: flowConnected } = useFlowData({ intervalSecs: 5 })

// --- WebSocket: Alerts ---
watch(
  () => wsStore.alertData,
  (alert) => {
    if (!alert) return
    threatCount.value++
    const entry: AlertData = {
      timestamp: alert.timestamp || new Date().toISOString(),
      attack_type: alert.attack_type || alert.type || 'Unknown',
      source_ip: alert.source_ip || alert.src_ip || 'N/A',
      confidence: alert.confidence ?? alert.severity ?? 0.5,
      severity: alert.severity_label,
      protocol: alert.protocol,
    }
    recentThreats.value = [entry, ...recentThreats.value].slice(0, 10)
  },
)

// --- WebSocket: System Health ---
watch(
  () => wsStore.healthData,
  (data) => {
    if (!data) return
    healthData.value = data
  },
)

// --- Track traffic history from flow summary ---
let prevTimestamp = 0
watch(
  () => flowSummary.value,
  (summary) => {
    if (!summary) return
    if (summary.timestamp_ms === prevTimestamp) return
    prevTimestamp = summary.timestamp_ms

    const totalBps =
      (summary.ingress_bps_v4 || 0) +
      (summary.egress_bps_v4 || 0) +
      (summary.ingress_bps_v6 || 0) +
      (summary.egress_bps_v6 || 0)

    const now = new Date()
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`

    trafficHistory.value = [...trafficHistory.value, { time: timeStr, bps: totalBps }].slice(-30)
  },
)

// --- Fetch SOAR data ---
onMounted(async () => {
  isLoadingSoar.value = true
  try {
    const [blocksData, playbooksData, executionsData] = await Promise.allSettled([
      get<AutoBlock[]>(urls.soar.blocks),
      get<Playbook[]>(urls.soar.playbooks),
      get<SoarExecution[]>(urls.soar.executions),
    ])

    if (blocksData.status === 'fulfilled' && Array.isArray(blocksData.value)) {
      blocks.value = blocksData.value
    }
    if (playbooksData.status === 'fulfilled' && Array.isArray(playbooksData.value)) {
      playbooks.value = playbooksData.value
    }
    if (executionsData.status === 'fulfilled' && Array.isArray(executionsData.value) && executionsData.value.length > 0) {
      const sorted = executionsData.value.sort(
        (a, b) => new Date(b.executed_at).getTime() - new Date(a.executed_at).getTime(),
      )
      lastExecution.value = sorted[0].executed_at
    }

    const failures = [blocksData, playbooksData, executionsData].filter(r => r.status === 'rejected')
    if (failures.length === 3) {
      toastStore.error(t('common.connection_error', 'Unable to connect to server'))
    }
  } catch (e) {
    toastStore.error(t('common.connection_error', 'Unable to connect to server'))
  } finally {
    isLoadingSoar.value = false
  }
})

// --- Derived ---
const systemStatus = computed(() => deriveStatus(healthData.value))
const totalBps = computed(() => {
  const s = flowSummary.value
  if (!s) return 0
  return (s.ingress_bps_v4 || 0) + (s.egress_bps_v4 || 0) + (s.ingress_bps_v6 || 0) + (s.egress_bps_v6 || 0)
})

// --- ECharts option ---
const chartOption = computed(() => {
  const isDark = themeStore.isDark
  const times = trafficHistory.value.map((d) => d.time)
  const values = trafficHistory.value.map((d) => d.bps)

  return {
    grid: { top: 10, right: 16, bottom: 24, left: 50 },
    xAxis: {
      type: 'category' as const,
      data: times,
      axisLabel: { fontSize: 10, color: isDark ? '#94a3b8' : '#64748b' },
      axisLine: { lineStyle: { color: isDark ? '#334155' : '#e2e8f0' } },
      boundaryGap: false,
    },
    yAxis: {
      type: 'value' as const,
      axisLabel: {
        fontSize: 10,
        color: isDark ? '#94a3b8' : '#64748b',
        formatter: (v: number) => formatRate(v),
      },
      splitLine: { lineStyle: { color: isDark ? '#1e293b' : '#f1f5f9' } },
    },
    tooltip: {
      trigger: 'axis' as const,
      backgroundColor: isDark ? '#1e293b' : '#fff',
      borderColor: isDark ? '#334155' : '#e2e8f0',
      textStyle: { color: isDark ? '#e2e8f0' : '#1e293b', fontSize: 12 },
      formatter: (params: any) => {
        const p = params[0]
        return `${p.axisValue}<br/>${formatRate(p.value)}`
      },
    },
    series: [
      {
        type: 'line',
        data: values,
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 2, color: '#3b82f6' },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(59,130,246,0.3)' },
              { offset: 1, color: 'rgba(59,130,246,0.02)' },
            ],
          },
        },
      },
    ],
  }
})

// --- Quick links ---
const quickLinks = computed(() => {
  const links = [
    { href: '/access-control', icon: 'fa-solid fa-shield-halved', label: t('nav.access_control'), permission: 'access_control:read' },
    { href: '/geo-block', icon: 'fa-solid fa-globe', label: t('nav.geo_block'), permission: 'geo_block:read' },
    { href: '/dns-filter', icon: 'fa-solid fa-filter', label: t('nav.dns_filter'), permission: 'dns_filter:read' },
    { href: '/rate-limit', icon: 'fa-solid fa-gauge', label: t('nav.rate_limit'), permission: 'rate_limit:read' },
    { href: '/protocol-filter', icon: 'fa-solid fa-network-wired', label: t('nav.protocol_filter'), permission: 'protocol_filter:read' },
    { href: '/soar', icon: 'fa-solid fa-bolt', label: t('nav.soar'), permission: 'system:read' },
  ]
  return links.filter((link) => {
    const [resource, action] = link.permission.split(':')
    return authStore.hasPermission(resource, action)
  })
})

// --- Status display helpers ---
const statusConfig = computed(() => ({
  good: {
    icon: 'fa-solid fa-circle-check',
    color: 'text-emerald-500',
    bg: 'bg-emerald-50 dark:bg-emerald-900/20',
    label: t('overview.status_good', 'Good'),
  },
  warning: {
    icon: 'fa-solid fa-triangle-exclamation',
    color: 'text-amber-500',
    bg: 'bg-amber-50 dark:bg-amber-900/20',
    label: t('overview.status_warning', 'Warning'),
  },
  critical: {
    icon: 'fa-solid fa-circle-xmark',
    color: 'text-red-500',
    bg: 'bg-red-50 dark:bg-red-900/20',
    label: t('overview.status_critical', 'Critical'),
  },
}))

const currentStatus = computed(() => statusConfig.value[systemStatus.value])
</script>

<template>
  <div class="space-y-5 animate-fade-in">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">
          {{ t('overview.title', 'Security Overview') }}
        </h1>
        <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">
          {{ t('overview.subtitle', 'Real-time security posture at a glance') }}
        </p>
      </div>
      <div class="flex items-center gap-2">
        <div class="ng-live-dot" />
        <span class="text-xs text-slate-500 dark:text-slate-600 font-medium">LIVE</span>
      </div>
    </div>

    <!-- Stats Cards -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-stagger">
      <!-- Threats Today -->
      <div class="ng-card p-4">
        <div class="flex items-center gap-2 mb-3">
          <font-awesome-icon icon="fa-solid fa-shield-halved" class="text-[11px] text-red-400/60" />
          <span class="text-[11px] font-medium text-slate-500 dark:text-slate-500 uppercase tracking-wider">{{ t('overview.threats_today', 'Threats') }}</span>
        </div>
        <p class="ng-stat-value text-red-400">{{ threatCount }}</p>
      </div>

      <!-- SOAR Blocks -->
      <div class="ng-card p-4">
        <div class="flex items-center gap-2 mb-3">
          <font-awesome-icon icon="fa-solid fa-bolt" class="text-[11px] text-amber-400/60" />
          <span class="text-[11px] font-medium text-slate-500 dark:text-slate-500 uppercase tracking-wider">{{ t('overview.soar_blocks', 'SOAR Blocks') }}</span>
        </div>
        <p class="ng-stat-value text-amber-400">{{ blocks.length }}</p>
      </div>

      <!-- Traffic -->
      <div class="ng-card p-4">
        <div class="flex items-center gap-2 mb-3">
          <font-awesome-icon icon="fa-solid fa-arrow-right-arrow-left" class="text-[11px] text-blue-400/60" />
          <span class="text-[11px] font-medium text-slate-500 dark:text-slate-500 uppercase tracking-wider">{{ t('overview.traffic', 'Traffic') }}</span>
        </div>
        <p class="ng-stat-value text-blue-400">{{ formatRate(totalBps) }}</p>
        <p v-if="!flowConnected" class="text-[10px] text-slate-600 mt-1">Connecting...</p>
      </div>

      <!-- System Health -->
      <div class="ng-card p-4">
        <div class="flex items-center gap-2 mb-3">
          <font-awesome-icon icon="fa-solid fa-heart-pulse" class="text-[11px]" :class="currentStatus.color.replace('text-','text-') + '/60'" />
          <span class="text-[11px] font-medium text-slate-500 dark:text-slate-500 uppercase tracking-wider">{{ t('overview.system_health', 'Health') }}</span>
        </div>
        <div class="flex items-center gap-2">
          <span :class="['ng-stat-value', currentStatus.color]">{{ currentStatus.label }}</span>
        </div>
      </div>
    </div>

    <!-- Row 2: Recent Threats + Traffic Trend -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <!-- Recent Threats -->
      <div class="ng-card p-5">
        <h2 class="text-[13px] font-semibold text-slate-900 dark:text-slate-300 uppercase tracking-wider mb-4">
          {{ t('overview.recent_threats', 'Recent Threats') }}
        </h2>
        <div v-if="recentThreats.length === 0" class="ng-empty">
          <font-awesome-icon icon="fa-solid fa-circle-check" class="ng-empty-icon text-emerald-500/40" />
          <p class="ng-empty-text">{{ t('overview.no_threats', 'No threats detected') }}</p>
        </div>
        <div v-else class="overflow-x-auto -mx-5">
          <table class="ng-table">
            <thead>
              <tr>
                <th class="pl-5">Time</th>
                <th>Type</th>
                <th>Source</th>
                <th class="pr-5">Severity</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(threat, idx) in recentThreats" :key="`${threat.timestamp}-${idx}`">
                <td class="pl-5 text-slate-500 dark:text-slate-500 whitespace-nowrap">{{ timeAgo(threat.timestamp) }}</td>
                <td class="text-slate-300 whitespace-nowrap">{{ threat.attack_type }}</td>
                <td class="ng-data whitespace-nowrap">{{ threat.source_ip }}</td>
                <td class="pr-5">
                  <span :class="['ng-badge', severityColor(threat.confidence)]">
                    {{ severityLabel(threat.confidence) }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Traffic Trend -->
      <div class="ng-card p-5">
        <h2 class="text-[13px] font-semibold text-slate-900 dark:text-slate-300 uppercase tracking-wider mb-4">
          {{ t('overview.traffic_trend', 'Traffic Trend') }}
        </h2>
        <div class="h-64">
          <div v-if="trafficHistory.length < 2" class="flex items-center justify-center h-full text-sm text-slate-600">
            <div class="flex items-center gap-2">
              <div class="ng-live-dot" />
              {{ flowConnected ? 'Collecting data...' : 'Waiting for connection...' }}
            </div>
          </div>
          <v-chart v-else :option="chartOption" autoresize style="height: 100%; width: 100%" />
        </div>
      </div>
    </div>

    <!-- Row 3: SOAR Activity + Quick Links -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <!-- SOAR Activity -->
      <div class="ng-card p-5">
        <h2 class="text-[13px] font-semibold text-slate-900 dark:text-slate-300 uppercase tracking-wider mb-4">
          {{ t('overview.soar_activity', 'SOAR Activity') }}
        </h2>
        <div v-if="isLoadingSoar" class="space-y-3">
          <div v-for="i in 3" :key="i" class="flex items-center justify-between py-3" :class="i < 3 ? 'border-b border-slate-800/50' : ''">
            <div class="ng-skeleton h-3 w-24" />
            <div class="ng-skeleton h-5 w-10" />
          </div>
        </div>
        <div v-else class="space-y-0">
          <div class="flex items-center justify-between py-3 border-b border-slate-200 dark:border-slate-800/50">
            <span class="text-sm text-slate-500 dark:text-slate-500">{{ t('overview.active_blocks', 'Active Blocks') }}</span>
            <span class="ng-data text-amber-400 font-semibold">{{ blocks.length }}</span>
          </div>
          <div class="flex items-center justify-between py-3 border-b border-slate-200 dark:border-slate-800/50">
            <span class="text-sm text-slate-500 dark:text-slate-500">{{ t('overview.playbooks', 'Playbooks') }}</span>
            <span class="ng-data text-slate-300 font-semibold">{{ playbooks.length }}</span>
          </div>
          <div class="flex items-center justify-between py-3">
            <span class="text-sm text-slate-500 dark:text-slate-500">{{ t('overview.last_execution', 'Last Execution') }}</span>
            <span class="ng-data text-slate-400">{{ lastExecution ? timeAgo(lastExecution) : '—' }}</span>
          </div>
        </div>
      </div>

      <!-- Quick Links -->
      <div class="ng-card p-5">
        <h2 class="text-[13px] font-semibold text-slate-900 dark:text-slate-300 uppercase tracking-wider mb-4">
          {{ t('overview.quick_links', 'Quick Links') }}
        </h2>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <router-link
            v-for="link in quickLinks"
            :key="link.href"
            :to="link.href"
            class="ng-card ng-card-interactive flex items-center gap-2.5 px-3 py-2.5 no-underline group"
          >
            <font-awesome-icon
              :icon="link.icon"
              class="text-[11px] text-slate-500 dark:text-slate-600 group-hover:text-blue-400 transition-colors"
            />
            <span class="text-[13px] text-slate-700 dark:text-slate-400 group-hover:text-blue-400 transition-colors truncate">
              {{ link.label }}
            </span>
          </router-link>
        </div>
      </div>
    </div>
  </div>
</template>
