<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useWebSocketStore } from '@/stores/websocket'
import ConfirmDialog from '@/components/ConfirmDialog.vue'

const { t } = useI18n()
const router = useRouter()
const wsStore = useWebSocketStore()

const showClearConfirm = ref(false)

interface DropEvent {
  timestamp: number
  src_ip: string
  dst_ip: string
  src_port: number
  dst_port: number
  protocol: number
  reason: string
}

const drops = ref<DropEvent[]>([])
const isPaused = ref(false)

// Watch for new drop data from WebSocket store
watch(
  () => wsStore.dropData,
  (data) => {
    if (!data || isPaused.value) return
    const newDrops = Array.isArray(data) ? data : [data]
    drops.value = [...newDrops, ...drops.value].slice(0, 500)
  }
)

function protocolName(proto: number): string {
  switch (proto) {
    case 6: return 'TCP'
    case 17: return 'UDP'
    case 1: return 'ICMP'
    default: return `${proto}`
  }
}

const reasonPageMap: Record<string, { href: string; labelKey: string }> = {
  rate_limit: { href: '/rate-limit', labelKey: 'drops.reason_rate_limit' },
  acl: { href: '/access-control', labelKey: 'drops.reason_acl' },
  geo_block: { href: '/geo-block', labelKey: 'drops.reason_geo_block' },
  dns_filter: { href: '/dns-filter', labelKey: 'drops.reason_dns_filter' },
  protocol_filter: { href: '/protocol-filter', labelKey: 'drops.reason_protocol_filter' },
}

function getReasonTarget(reason: string): { href: string; labelKey: string } | null {
  const key = Object.keys(reasonPageMap).find(k => reason.toLowerCase().includes(k))
  return key ? reasonPageMap[key] : null
}

function navigateToReason(href: string) {
  router.push(href)
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('drops.title') }}</h1>
        <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('drops.subtitle') }}</p>
      </div>
      <div class="flex items-center gap-2">
        <span class="text-xs text-slate-500 dark:text-slate-400">{{ t('drops.events_count', { count: drops.length }) }}</span>
        <button
          @click="isPaused = !isPaused"
          :aria-label="isPaused ? t('drops.paused') : t('drops.pause')"
          :class="[
            'px-3 py-1.5 text-sm rounded transition-colors',
            isPaused
              ? 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25'
              : 'bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
          ]"
        >
          {{ isPaused ? t('drops.paused') : t('drops.pause') }}
        </button>
        <button
          @click="showClearConfirm = true"
          :disabled="drops.length === 0"
          class="px-3 py-1.5 text-sm rounded bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {{ t('drops.clear') }}
        </button>
      </div>
    </div>

    <div v-if="drops.length === 0" class="ng-card p-12 text-center">
      <div class="text-emerald-500/60 text-lg font-medium mb-2">{{ t('drops.no_events') }}</div>
      <p class="text-slate-500 dark:text-slate-400 text-sm">{{ t('drops.no_events_desc') }}</p>
    </div>
    <div v-else class="ng-card overflow-hidden" aria-live="polite">
      <table class="w-full text-sm" role="table">
        <thead>
          <tr class="border-b border-slate-200 dark:border-slate-800/50">
            <th scope="col" class="text-left px-3 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('drops.col_time') }}</th>
            <th scope="col" class="text-left px-3 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('drops.col_source') }}</th>
            <th scope="col" class="text-left px-3 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('drops.col_dest') }}</th>
            <th scope="col" class="text-left px-3 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('drops.col_protocol') }}</th>
            <th scope="col" class="text-left px-3 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('drops.col_reason') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(drop, i) in drops"
            :key="i"
            class="border-b border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-50 dark:hover:bg-blue-500/[0.03]"
          >
            <td class="px-3 py-1.5 text-xs text-slate-500 font-mono">
              {{ new Date(drop.timestamp).toLocaleTimeString() }}
            </td>
            <td class="px-3 py-1.5 ng-data text-slate-700 dark:text-slate-300">
              {{ drop.src_ip }}:{{ drop.src_port }}
            </td>
            <td class="px-3 py-1.5 ng-data text-slate-700 dark:text-slate-300">
              {{ drop.dst_ip }}:{{ drop.dst_port }}
            </td>
            <td class="px-3 py-1.5 text-slate-500 dark:text-slate-400">
              {{ protocolName(drop.protocol) }}
            </td>
            <td class="px-3 py-1.5">
              <template v-if="getReasonTarget(drop.reason)">
                <button
                  @click="navigateToReason(getReasonTarget(drop.reason)!.href)"
                  class="inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 transition-colors"
                  :title="t('drops.go_to_page', { page: t(getReasonTarget(drop.reason)!.labelKey) })"
                >
                  {{ drop.reason }} &rarr;
                </button>
              </template>
              <span v-else class="text-xs px-1.5 py-0.5 rounded bg-red-500/10 text-red-600 dark:text-red-400">
                {{ drop.reason }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Clear confirmation -->
    <ConfirmDialog
      :is-open="showClearConfirm"
      :title="t('drops.clear_confirm_title', 'Clear Drop Events')"
      :message="t('drops.clear_confirm_msg', { count: drops.length }, `Clear all ${drops.length} drop events? This cannot be undone.`)"
      variant="warning"
      :confirm-label="t('drops.clear')"
      @close="showClearConfirm = false"
      @confirm="drops = []; showClearConfirm = false"
    />
  </div>
</template>
