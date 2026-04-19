<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'

interface PerSourceCount {
  ml: number
  suricata: number
  beaconing: number
  correlation: number
}

interface PerSourceRate {
  ml: number
  suricata: number
  beaconing: number
  correlation: number
}

interface FusionSnapshot {
  total_emits: number
  multi_source_emits: number
  agreed_rate: number
  windows_evicted: number
  window_drop_rate: number
  per_source_fires: PerSourceCount
  per_source_fire_rate: PerSourceRate
}

const { t } = useI18n()
const { get } = useApi()

const snapshot = ref<FusionSnapshot | null>(null)
const isLoading = ref(true)
const lastError = ref<string | null>(null)

let timer: ReturnType<typeof setInterval> | null = null

async function refresh() {
  try {
    const data = await get<FusionSnapshot>(urls.fusion.metrics)
    snapshot.value = data
    lastError.value = null
  } catch (err) {
    lastError.value = err instanceof Error ? err.message : String(err)
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  refresh()
  timer = setInterval(refresh, 5000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})

const agreedPct = computed(() =>
  snapshot.value ? Math.round(snapshot.value.agreed_rate * 100) : 0,
)

const dropPct = computed(() =>
  snapshot.value ? Math.round(snapshot.value.window_drop_rate * 100) : 0,
)

interface SourceBar {
  key: keyof PerSourceCount
  label: string
  color: string
  count: number
  rate: number
}

const sources = computed<SourceBar[]>(() => {
  const s = snapshot.value
  if (!s) return []
  const palette: Record<keyof PerSourceCount, string> = {
    ml: '#3b82f6',
    suricata: '#f59e0b',
    beaconing: '#8b5cf6',
    correlation: '#10b981',
  }
  const labels: Record<keyof PerSourceCount, string> = {
    ml: 'ML',
    suricata: 'Suricata',
    beaconing: 'Beaconing',
    correlation: 'Correlation',
  }
  return (Object.keys(palette) as Array<keyof PerSourceCount>).map((k) => ({
    key: k,
    label: labels[k],
    color: palette[k],
    count: s.per_source_fires[k],
    rate: s.per_source_fire_rate[k],
  }))
})

const agreedRing = computed(() => {
  const pct = agreedPct.value
  // Conic gradient ring: blue band up to pct, slate elsewhere.
  return `conic-gradient(#3b82f6 0deg, #3b82f6 ${pct * 3.6}deg, rgba(148,163,184,0.15) ${pct * 3.6}deg, rgba(148,163,184,0.15) 360deg)`
})
</script>

<template>
  <div class="ng-card p-4">
    <div class="flex items-center justify-between mb-3">
      <h2 class="text-[13px] font-semibold text-slate-900 dark:text-slate-200 uppercase tracking-wider">
        {{ t('fusion.title') }}
      </h2>
      <span v-if="lastError" class="text-[10px] text-red-500" :title="lastError">
        <font-awesome-icon icon="fa-solid fa-circle-exclamation" />
      </span>
      <span v-else-if="!isLoading" class="ng-live-dot" />
    </div>

    <div v-if="isLoading" class="space-y-2">
      <div class="ng-skeleton h-4 w-32" />
      <div class="ng-skeleton h-16 w-full" />
      <div class="ng-skeleton h-3 w-full" />
    </div>

    <div v-else-if="snapshot" class="space-y-4">
      <!-- Agreed gauge: ring + numeric -->
      <div class="flex items-center gap-4">
        <div
          class="relative w-20 h-20 rounded-full flex items-center justify-center flex-shrink-0"
          :style="{ background: agreedRing }"
          :aria-label="t('fusion.agreed_rate_label', { pct: agreedPct })"
        >
          <div class="absolute inset-1.5 rounded-full bg-white dark:bg-[#111827] flex flex-col items-center justify-center">
            <span class="ng-data text-lg font-bold leading-none text-slate-800 dark:text-slate-100">{{ agreedPct }}<span class="text-[10px] text-slate-500 dark:text-slate-400">%</span></span>
            <span class="text-[9px] text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-0.5">{{ t('fusion.agreed') }}</span>
          </div>
        </div>
        <div class="min-w-0 flex-1 space-y-1.5">
          <div class="flex items-baseline justify-between">
            <span class="text-[11px] text-slate-500 dark:text-slate-400">{{ t('fusion.multi_source') }}</span>
            <span class="ng-data text-sm font-semibold text-blue-500">{{ snapshot.multi_source_emits }}</span>
          </div>
          <div class="flex items-baseline justify-between">
            <span class="text-[11px] text-slate-500 dark:text-slate-400">{{ t('fusion.total_emits') }}</span>
            <span class="ng-data text-sm font-semibold text-slate-700 dark:text-slate-200">{{ snapshot.total_emits }}</span>
          </div>
          <div class="flex items-baseline justify-between">
            <span class="text-[11px] text-slate-500 dark:text-slate-400">{{ t('fusion.windows_evicted') }}</span>
            <span :class="['ng-data text-sm font-semibold', dropPct > 5 ? 'text-amber-500' : 'text-slate-500 dark:text-slate-400']">
              {{ snapshot.windows_evicted }} <span class="text-[10px]">({{ dropPct }}%)</span>
            </span>
          </div>
        </div>
      </div>

      <!-- Per-source bars -->
      <div class="pt-3 border-t border-slate-100 dark:border-slate-800/40 space-y-2">
        <p class="text-[10px] uppercase tracking-wider text-slate-400 dark:text-slate-600">
          {{ t('fusion.per_source_fires') }}
        </p>
        <div class="space-y-1.5">
          <div v-for="src in sources" :key="src.key" class="flex items-center gap-2">
            <span class="text-[11px] w-20 text-slate-600 dark:text-slate-400">{{ src.label }}</span>
            <div class="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800/60 overflow-hidden">
              <div
                class="h-full rounded-full transition-all duration-300"
                :style="{ width: `${Math.max(2, Math.round(src.rate * 100))}%`, background: src.color }"
              />
            </div>
            <span class="ng-data text-[11px] w-12 text-right text-slate-700 dark:text-slate-300">{{ src.count }}</span>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="ng-empty !py-4">
      <font-awesome-icon icon="fa-solid fa-network-wired" class="ng-empty-icon" />
      <p class="ng-empty-text text-xs">{{ t('fusion.unavailable') }}</p>
    </div>
  </div>
</template>
