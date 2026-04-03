<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import Skeleton from '@/components/Skeleton.vue'

interface AuditEntry {
  id: number
  actor: string
  action: string
  detail: string
  created_at: string
}

const { t } = useI18n()
const toast = useToastStore()
const { get } = useApi()

const entries = ref<AuditEntry[]>([])
const isLoading = ref(true)

let refreshTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  loadAuditLog()
  refreshTimer = setInterval(loadAuditLog, 30000)
})

onUnmounted(() => {
  if (refreshTimer) clearInterval(refreshTimer)
})

async function loadAuditLog() {
  if (entries.value.length === 0) isLoading.value = true
  try {
    const data = await get<AuditEntry[]>(urls.audit.list)
    entries.value = data as AuditEntry[]
  } catch {
    if (isLoading.value) {
      toast.error(t('audit.load_failed'))
    }
  } finally {
    isLoading.value = false
  }
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleString()
}

function actionBadgeClass(action: string): string {
  const lower = action.toLowerCase()
  if (lower.includes('delete') || lower.includes('revoke') || lower.includes('block')) {
    return 'bg-red-500/15 text-red-500'
  }
  if (lower.includes('create') || lower.includes('add') || lower.includes('generate')) {
    return 'bg-emerald-500/15 text-emerald-500'
  }
  if (lower.includes('update') || lower.includes('edit') || lower.includes('change')) {
    return 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
  }
  return 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('audit.title') }}</h1>
        <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('audit.subtitle') }}</p>
      </div>
      <div class="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500">
        <font-awesome-icon icon="fa-solid fa-rotate" class="text-[10px]" />
        {{ t('audit.auto_refresh') }}
      </div>
    </div>

    <Skeleton v-if="isLoading" type="table" :columns="4" :rows="5" />

    <div v-else class="ng-card">
      <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50 flex items-center gap-2">
        <font-awesome-icon icon="fa-solid fa-clipboard-list" class="text-xs text-blue-500" />
        <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('audit.recent_activity') }}</h2>
        <span class="text-xs text-slate-500 dark:text-slate-400 ml-auto">
          {{ entries.length }} entr{{ entries.length !== 1 ? 'ies' : 'y' }}
        </span>
      </div>
      <div v-if="entries.length === 0" class="px-4 py-8 text-center">
        <p class="text-sm text-slate-500 dark:text-slate-400">{{ t('audit.no_entries') }}</p>
        <p class="text-xs text-slate-400 dark:text-slate-500 mt-1">{{ t('audit.no_entries_desc') }}</p>
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-slate-200 dark:border-slate-700">
              <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('audit.col_timestamp') }}</th>
              <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('audit.col_actor') }}</th>
              <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('audit.col_action') }}</th>
              <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('audit.col_detail') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200 dark:divide-slate-700">
            <tr v-for="entry in entries" :key="entry.id" class="hover:bg-blue-500/5 transition-colors">
              <td class="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                <font-awesome-icon icon="fa-solid fa-clock" class="text-[10px] text-slate-400 mr-1.5" />
                {{ formatDate(entry.created_at) }}
              </td>
              <td class="px-4 py-2.5 text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap">
                <font-awesome-icon icon="fa-solid fa-user" class="text-[10px] text-slate-400 mr-1.5" />
                {{ entry.actor }}
              </td>
              <td class="px-4 py-2.5">
                <span :class="['text-[10px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap', actionBadgeClass(entry.action)]">
                  {{ entry.action }}
                </span>
              </td>
              <td class="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 max-w-md truncate">
                {{ entry.detail }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
