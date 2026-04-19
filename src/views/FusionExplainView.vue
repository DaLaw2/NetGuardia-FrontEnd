<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useApi } from '@/composables/useApi'
import { useToastStore } from '@/stores/toast'
import { urls } from '@/config'
import Skeleton from '@/components/Skeleton.vue'
import { formatDate } from '@/utils/formatters'

interface PerSourceContribution {
  source: string
  confidence: number
  local_attack_type?: string
}

interface FusionDetail {
  src_ip?: string
  attack_type?: string
  fused_confidence?: number
  per_source?: PerSourceContribution[]
  active_source_count?: number
  // catch-all
  [k: string]: unknown
}

interface FusionEntry {
  id: number
  actor: string
  action: string
  created_at: string
  detail: FusionDetail
}

interface ExplainResponse {
  src_ip: string
  match_count: number
  truncated: boolean
  entries: FusionEntry[]
}

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToastStore()
const { get } = useApi()

const data = ref<ExplainResponse | null>(null)
const isLoading = ref(true)
const lastError = ref<string | null>(null)

const ipParam = computed(() => String(route.params.src_ip ?? ''))
const manualIp = ref('')

watch(ipParam, () => {
  if (ipParam.value) load(ipParam.value)
}, { immediate: false })

onMounted(() => {
  if (ipParam.value) {
    manualIp.value = ipParam.value
    load(ipParam.value)
  } else {
    isLoading.value = false
  }
})

async function load(ip: string) {
  isLoading.value = true
  lastError.value = null
  try {
    const resp = await get<ExplainResponse>(urls.fusion.explain(ip))
    data.value = resp
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    lastError.value = msg
    toast.error(t('fusion_explain.load_failed'))
  } finally {
    isLoading.value = false
  }
}

function submitManual() {
  const v = manualIp.value.trim()
  if (!v) return
  router.push({ name: 'fusion-explain', params: { src_ip: v } })
}

function sourceColor(name: string) {
  const map: Record<string, string> = {
    ML: 'bg-blue-500/15 text-blue-500',
    Suricata: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
    Beaconing: 'bg-violet-500/15 text-violet-500',
    Correlation: 'bg-emerald-500/15 text-emerald-500',
  }
  return map[name] || 'bg-slate-500/15 text-slate-500'
}

function confidenceBar(c: number) {
  const pct = Math.max(0, Math.min(100, Math.round(c * 100)))
  let color = 'bg-emerald-500'
  if (pct >= 90) color = 'bg-red-500'
  else if (pct >= 70) color = 'bg-amber-500'
  else if (pct >= 50) color = 'bg-yellow-500'
  return { pct, color }
}
</script>

<template>
  <div class="space-y-4 animate-fade-in">
    <div class="flex items-center justify-between flex-wrap gap-3">
      <div class="min-w-0">
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('fusion_explain.title') }}</h1>
        <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('fusion_explain.subtitle') }}</p>
      </div>
      <button
        @click="router.back()"
        class="px-3 py-1.5 text-xs font-medium rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5"
      >
        <font-awesome-icon icon="fa-solid fa-arrow-left" class="text-[10px]" />
        {{ t('common.back') }}
      </button>
    </div>

    <!-- IP picker -->
    <div class="ng-card p-4 flex items-center gap-2">
      <font-awesome-icon icon="fa-solid fa-magnifying-glass" class="text-slate-400 text-xs" />
      <input
        v-model="manualIp"
        @keydown.enter="submitManual"
        :placeholder="t('fusion_explain.ip_placeholder')"
        class="flex-1 bg-transparent text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none placeholder:text-slate-400"
      />
      <button
        @click="submitManual"
        :disabled="!manualIp.trim()"
        class="px-3 py-1.5 text-xs font-medium rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50 transition-colors"
      >
        {{ t('fusion_explain.lookup') }}
      </button>
    </div>

    <Skeleton v-if="isLoading" type="card" />

    <div v-else-if="!ipParam" class="ng-empty">
      <font-awesome-icon icon="fa-solid fa-fingerprint" class="ng-empty-icon" />
      <p class="ng-empty-text">{{ t('fusion_explain.no_ip_yet') }}</p>
      <p class="ng-empty-text text-xs">{{ t('fusion_explain.no_ip_yet_desc') }}</p>
    </div>

    <div v-else-if="lastError" class="ng-card p-6 text-center">
      <font-awesome-icon icon="fa-solid fa-circle-exclamation" class="text-2xl text-red-500 mb-2" />
      <p class="text-sm text-slate-700 dark:text-slate-300">{{ lastError }}</p>
    </div>

    <div v-else-if="data" class="space-y-3">
      <!-- Summary banner -->
      <div class="ng-card p-4">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <div class="flex items-center gap-3">
            <div class="px-3 py-2 rounded-md bg-blue-500/10 text-blue-500">
              <font-awesome-icon icon="fa-solid fa-fingerprint" />
            </div>
            <div>
              <div class="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider">{{ t('fusion_explain.target_ip') }}</div>
              <div class="ng-data text-base font-semibold text-slate-800 dark:text-slate-100">{{ data.src_ip }}</div>
            </div>
          </div>
          <div class="flex items-center gap-4">
            <div class="text-right">
              <div class="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider">{{ t('fusion_explain.fused_events') }}</div>
              <div class="ng-data text-base font-semibold text-slate-800 dark:text-slate-100">{{ data.match_count }}</div>
            </div>
            <span
              v-if="data.truncated"
              class="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400"
              :title="t('fusion_explain.truncated_desc')"
            >
              {{ t('fusion_explain.truncated') }}
            </span>
          </div>
        </div>
      </div>

      <div v-if="data.entries.length === 0" class="ng-card">
        <div class="ng-empty">
          <font-awesome-icon icon="fa-solid fa-circle-check" class="ng-empty-icon text-emerald-500/40" />
          <p class="ng-empty-text">{{ t('fusion_explain.no_evidence') }}</p>
          <p class="ng-empty-text text-xs">{{ t('fusion_explain.no_evidence_desc') }}</p>
        </div>
      </div>

      <!-- Timeline -->
      <ol v-else class="relative pl-5">
        <span class="absolute left-1.5 top-2 bottom-2 w-px bg-slate-200 dark:bg-slate-800" />
        <li v-for="entry in data.entries" :key="entry.id" class="relative pb-3">
          <span class="absolute -left-3.5 top-3 w-2.5 h-2.5 rounded-full bg-blue-500 ring-4 ring-white dark:ring-[#0B1120]" />
          <div class="ng-card p-4">
            <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
              <div class="flex items-center gap-2">
                <font-awesome-icon icon="fa-solid fa-clock" class="text-[10px] text-slate-400" />
                <span class="text-xs text-slate-500 dark:text-slate-400">{{ formatDate(entry.created_at) }}</span>
                <span class="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-200/60 dark:bg-slate-800 text-slate-500 dark:text-slate-400">#{{ entry.id }}</span>
              </div>
              <span class="text-[10px] text-slate-400 dark:text-slate-500 font-mono">{{ entry.actor }}</span>
            </div>

            <!-- Attack type + fused conf -->
            <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
              <div class="flex items-center gap-2">
                <span class="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider">{{ t('fusion_explain.attack_type') }}</span>
                <span class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ entry.detail.attack_type || '—' }}</span>
              </div>
              <div v-if="typeof entry.detail.fused_confidence === 'number'" class="flex items-center gap-2">
                <span class="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider">{{ t('fusion_explain.fused_confidence') }}</span>
                <span class="ng-data text-sm font-bold text-blue-500">{{ Math.round(entry.detail.fused_confidence * 100) }}%</span>
              </div>
            </div>

            <!-- Per-source -->
            <div v-if="entry.detail.per_source?.length" class="space-y-1.5">
              <p class="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider">{{ t('fusion_explain.per_source') }}</p>
              <div v-for="(src, idx) in entry.detail.per_source" :key="idx" class="flex items-center gap-2">
                <span :class="['text-[10px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap', sourceColor(src.source)]">{{ src.source }}</span>
                <span v-if="src.local_attack_type" class="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate flex-shrink-0">{{ src.local_attack_type }}</span>
                <div class="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800/60 overflow-hidden">
                  <div :class="['h-full rounded-full', confidenceBar(src.confidence).color]" :style="{ width: `${confidenceBar(src.confidence).pct}%` }" />
                </div>
                <span class="ng-data text-[11px] w-12 text-right text-slate-700 dark:text-slate-300">{{ confidenceBar(src.confidence).pct }}%</span>
              </div>
            </div>

            <!-- Raw -->
            <details class="mt-3">
              <summary class="cursor-pointer text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 select-none">
                {{ t('fusion_explain.raw_detail') }}
              </summary>
              <pre class="mt-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 p-2 rounded overflow-x-auto">{{ JSON.stringify(entry.detail, null, 2) }}</pre>
            </details>
          </div>
        </li>
      </ol>
    </div>
  </div>
</template>
