<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import Skeleton from '@/components/Skeleton.vue'
import html2pdf from 'html2pdf.js'

interface ReportData {
  period?: string
  generated_at?: string
  executive_summary?: {
    total_threats: number
    total_blocked: number
    uptime_percent: number
    active_rules: number
  }
  threat_breakdown?: Array<{
    threat_type: string
    count: number
    trend: string
  }>
  top_blocked_ips?: Array<{
    ip: string
    count: number
    country: string
  }>
  geo_distribution?: Array<{
    country: string
    threat_count: number
  }>
  soar_activity?: {
    auto_blocks_executed: number
    playbooks_triggered: number
    auto_unblocks: number
  }
  system_health?: {
    avg_cpu_percent: number
    avg_memory_percent: number
    disk_usage_percent: number
    ebpf_status: string
  }
  recommendations?: string[]
}

const { t } = useI18n()
const authStore = useAuthStore()
const toast = useToastStore()
const { get, post } = useApi()

const reportData = ref<ReportData | null>(null)
const isLoading = ref(true)
const refreshing = ref(false)
const downloading = ref(false)
const sending = ref(false)

onMounted(async () => {
  isLoading.value = true
  try {
    const data = await get<ReportData>(urls.report.data)
    reportData.value = data
  } catch (err) {
    console.error('Failed to load report data:', err)
    toast.error(t('report.load_failed'))
  } finally {
    isLoading.value = false
  }
})

async function handleRefresh() {
  refreshing.value = true
  try {
    const d = await get<ReportData>(urls.report.data)
    reportData.value = d
    toast.success(t('report.refreshed'))
  } catch {
    toast.error(t('report.generate_failed'))
  } finally {
    refreshing.value = false
  }
}

async function handleDownload() {
  const el = document.getElementById('report-content')
  if (!el) {
    toast.error(t('report.no_data'))
    return
  }
  downloading.value = true
  try {
    const filename = `netguardia-report-${new Date().toISOString().slice(0, 10)}.pdf`
    await html2pdf().set({
      margin: [10, 10, 10, 10],
      filename,
      image: { type: 'jpeg', quality: 0.95 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#0f172a' },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
    }).from(el).save()
    toast.success(t('report.downloaded'))
  } catch {
    toast.error(t('report.download_failed'))
  } finally {
    downloading.value = false
  }
}

async function handleSendEmail() {
  sending.value = true
  try {
    await post(urls.report.send, {})
    toast.success(t('report.sent'))
  } catch {
    toast.error(t('report.send_failed'))
  } finally {
    sending.value = false
  }
}

const summaryCards = [
  { icon: 'fa-solid fa-triangle-exclamation', labelKey: 'report.total_threats', field: 'total_threats', color: 'text-red-500', bg: 'bg-red-500/10' },
  { icon: 'fa-solid fa-shield-halved', labelKey: 'report.total_blocked', field: 'total_blocked', color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  { icon: 'fa-solid fa-clock', labelKey: 'report.uptime_percent', field: 'uptime_percent', color: 'text-blue-500', bg: 'bg-blue-500/10', isPercent: true },
  { icon: 'fa-solid fa-gavel', labelKey: 'report.active_rules', field: 'active_rules', color: 'text-blue-500', bg: 'bg-blue-500/10' },
]

function getSummaryValue(field: string, isPercent = false): string | number {
  const summary = reportData.value?.executive_summary
  if (!summary) return 0
  const val = (summary as any)[field]
  if (isPercent && typeof val === 'number') return `${val.toFixed(1)}%`
  return val ?? 0
}
</script>

<template>
  <div class="space-y-4">
    <!-- Header + Generate Button -->
    <div>
      <div class="flex items-center justify-between">
        <div>
          <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('report.title') }}</h1>
          <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('report.subtitle') }}</p>
        </div>
      </div>
      <div v-if="authStore.hasPermission('system', 'read')" class="mt-3 flex gap-2">
        <button
          @click="handleRefresh"
          :disabled="refreshing"
          class="flex-1 px-4 py-2.5 text-sm font-medium rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
        >
          <font-awesome-icon icon="fa-solid fa-arrows-rotate" class="text-xs" :class="{ 'animate-spin': refreshing }" />
          {{ t('report.refresh') }}
        </button>
        <button
          @click="handleDownload"
          :disabled="downloading"
          class="flex-1 px-4 py-2.5 text-sm font-medium rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
        >
          <font-awesome-icon icon="fa-solid fa-download" class="text-xs" />
          {{ downloading ? t('report.downloading') : t('report.download_pdf') }}
        </button>
        <button
          @click="handleSendEmail"
          :disabled="sending"
          class="flex-1 px-4 py-2.5 text-sm font-medium rounded bg-emerald-500 text-white hover:bg-emerald-600 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
        >
          <font-awesome-icon icon="fa-solid fa-envelope" class="text-xs" />
          {{ sending ? t('report.sending') : t('report.send_email') }}
        </button>
      </div>
    </div>

    <!-- Loading -->
    <div v-if="isLoading" class="space-y-4">
      <Skeleton type="stat-row" :count="4" />
      <Skeleton type="table" :columns="3" :rows="5" />
    </div>

    <!-- No data -->
    <div v-else-if="!reportData" class="ng-card px-4 py-8 text-center">
      <font-awesome-icon icon="fa-solid fa-file-lines" class="text-3xl text-slate-300 dark:text-slate-600 mb-3" />
      <p class="text-sm text-slate-500 dark:text-slate-400">{{ t('report.no_data') }}</p>
      <p class="text-xs text-slate-400 dark:text-slate-500 mt-1">{{ t('report.no_data_desc') }}</p>
    </div>

    <!-- Report Content -->
    <div v-else id="report-content" class="space-y-6">
      <!-- Executive Summary Cards -->
      <div v-if="reportData.executive_summary" class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          v-for="(card, i) in summaryCards"
          :key="i"
          class="ng-card p-4 flex items-center gap-3"
        >
          <div :class="['w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0', card.bg]">
            <font-awesome-icon :icon="card.icon" :class="['text-base', card.color]" />
          </div>
          <div class="min-w-0">
            <p :class="['text-2xl font-bold tabular-nums', card.color]">{{ getSummaryValue(card.field, card.isPercent) }}</p>
            <p class="text-xs text-slate-500 dark:text-slate-400 truncate">{{ t(card.labelKey) }}</p>
          </div>
        </div>
      </div>

      <!-- Threat Breakdown -->
      <section v-if="reportData.threat_breakdown && reportData.threat_breakdown.length > 0">
        <div class="flex items-center gap-2 pb-2 mb-3 border-b border-slate-200 dark:border-slate-800/50">
          <font-awesome-icon icon="fa-solid fa-triangle-exclamation" class="text-xs text-blue-500" />
          <h2 class="text-sm font-bold text-slate-800 dark:text-slate-200">{{ t('report.threat_breakdown') }}</h2>
        </div>
        <div class="ng-card overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-slate-200 dark:border-slate-800/50 bg-slate-50 dark:bg-slate-800">
                <th class="text-left px-4 py-2.5 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('report.col_attack_type') }}</th>
                <th class="text-left px-4 py-2.5 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('report.col_count') }}</th>
                <th class="text-left px-4 py-2.5 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('report.trend') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, i) in reportData.threat_breakdown" :key="i" class="border-b border-slate-200 dark:border-slate-800/50 last:border-b-0 hover:bg-blue-500/5">
                <td class="px-4 py-2.5 text-sm text-slate-800 dark:text-slate-200">{{ item.threat_type }}</td>
                <td class="px-4 py-2.5 font-mono text-sm text-slate-600 dark:text-slate-300 tabular-nums">{{ item.count }}</td>
                <td class="px-4 py-2.5 text-sm text-slate-500 dark:text-slate-400">{{ item.trend }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Top Blocked IPs -->
      <section v-if="reportData.top_blocked_ips && reportData.top_blocked_ips.length > 0">
        <div class="flex items-center gap-2 pb-2 mb-3 border-b border-slate-200 dark:border-slate-800/50">
          <font-awesome-icon icon="fa-solid fa-ban" class="text-xs text-blue-500" />
          <h2 class="text-sm font-bold text-slate-800 dark:text-slate-200">{{ t('report.top_blocked_ips') }}</h2>
        </div>
        <div class="ng-card overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-slate-200 dark:border-slate-800/50 bg-slate-50 dark:bg-slate-800">
                <th class="text-left px-4 py-2.5 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">IP</th>
                <th class="text-left px-4 py-2.5 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('report.col_count') }}</th>
                <th class="text-left px-4 py-2.5 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('report.col_country') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, i) in reportData.top_blocked_ips" :key="i" class="border-b border-slate-200 dark:border-slate-800/50 last:border-b-0 hover:bg-blue-500/5">
                <td class="px-4 py-2.5 font-mono text-sm text-slate-800 dark:text-slate-200">{{ item.ip }}</td>
                <td class="px-4 py-2.5 font-mono text-sm text-slate-600 dark:text-slate-300 tabular-nums">{{ item.count }}</td>
                <td class="px-4 py-2.5 text-sm text-slate-500 dark:text-slate-400">{{ item.country || '\u2014' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- SOAR Activity Summary -->
      <section v-if="reportData.soar_activity">
        <div class="flex items-center gap-2 pb-2 mb-3 border-b border-slate-200 dark:border-slate-800/50">
          <font-awesome-icon icon="fa-solid fa-bolt" class="text-xs text-blue-500" />
          <h2 class="text-sm font-bold text-slate-800 dark:text-slate-200">{{ t('report.soar_summary') }}</h2>
        </div>
        <div class="ng-card">
          <div class="divide-y divide-slate-200 dark:divide-slate-700">
            <div class="px-4 py-3 flex items-center justify-between">
              <span class="text-sm text-slate-500 dark:text-slate-400">{{ t('report.auto_blocks') }}</span>
              <span class="font-mono text-sm text-slate-800 dark:text-slate-200 tabular-nums">{{ reportData.soar_activity.auto_blocks_executed }}</span>
            </div>
            <div class="px-4 py-3 flex items-center justify-between">
              <span class="text-sm text-slate-500 dark:text-slate-400">{{ t('report.auto_unblocks') }}</span>
              <span class="font-mono text-sm text-slate-800 dark:text-slate-200 tabular-nums">{{ reportData.soar_activity.auto_unblocks }}</span>
            </div>
            <div class="px-4 py-3 flex items-center justify-between">
              <span class="text-sm text-slate-500 dark:text-slate-400">{{ t('report.playbooks_triggered') }}</span>
              <span class="font-mono text-sm text-slate-800 dark:text-slate-200 tabular-nums">{{ reportData.soar_activity.playbooks_triggered }}</span>
            </div>
          </div>
        </div>
      </section>

      <!-- System Health -->
      <section v-if="reportData.system_health">
        <div class="flex items-center gap-2 pb-2 mb-3 border-b border-slate-200 dark:border-slate-800/50">
          <font-awesome-icon icon="fa-solid fa-server" class="text-xs text-blue-500" />
          <h2 class="text-sm font-bold text-slate-800 dark:text-slate-200">{{ t('report.system_health') }}</h2>
        </div>
        <div class="ng-card">
          <div class="divide-y divide-slate-200 dark:divide-slate-700">
            <div class="px-4 py-3 flex items-center justify-between">
              <span class="text-sm text-slate-500 dark:text-slate-400">{{ t('report.cpu_avg') }}</span>
              <span class="font-mono text-sm text-slate-800 dark:text-slate-200 tabular-nums">{{ reportData.system_health.avg_cpu_percent }}%</span>
            </div>
            <div class="px-4 py-3 flex items-center justify-between">
              <span class="text-sm text-slate-500 dark:text-slate-400">{{ t('report.memory_avg') }}</span>
              <span class="font-mono text-sm text-slate-800 dark:text-slate-200 tabular-nums">{{ reportData.system_health.avg_memory_percent }}%</span>
            </div>
            <div class="px-4 py-3 flex items-center justify-between">
              <span class="text-sm text-slate-500 dark:text-slate-400">{{ t('report.disk_usage') }}</span>
              <span class="font-mono text-sm text-slate-800 dark:text-slate-200 tabular-nums">{{ reportData.system_health.disk_usage_percent }}%</span>
            </div>
            <div class="px-4 py-3 flex items-center justify-between">
              <span class="text-sm text-slate-500 dark:text-slate-400">{{ t('report.ebpf_status') }}</span>
              <span class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ reportData.system_health.ebpf_status }}</span>
            </div>
          </div>
        </div>
      </section>

      <!-- Recommendations -->
      <section v-if="reportData.recommendations && reportData.recommendations.length > 0">
        <div class="flex items-center gap-2 pb-2 mb-3 border-b border-slate-200 dark:border-slate-800/50">
          <font-awesome-icon icon="fa-solid fa-lightbulb" class="text-xs text-blue-500" />
          <h2 class="text-sm font-bold text-slate-800 dark:text-slate-200">{{ t('report.recommendations') }}</h2>
        </div>
        <div class="ng-card">
          <div class="px-4 py-3">
            <ul class="space-y-2">
              <li v-for="(rec, i) in reportData.recommendations" :key="i" class="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                <span class="text-blue-500 mt-0.5 flex-shrink-0">&#8226;</span>
                <span>{{ rec }}</span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
