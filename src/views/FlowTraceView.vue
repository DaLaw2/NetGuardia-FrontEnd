<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import Skeleton from '@/components/Skeleton.vue'
import { useApi } from '@/composables/useApi'
import { useToastStore } from '@/stores/toast'
import { urls } from '@/config'
import { getStoredToken } from '@/stores/auth'

interface FlowTraceFile {
  name: string
  size_bytes: number
  modified_unix_secs: number
}

interface FlowTraceListing {
  enabled: boolean
  files: FlowTraceFile[]
}

const { t } = useI18n()
const { get } = useApi()
const toast = useToastStore()

const data = ref<FlowTraceListing | null>(null)
const isLoading = ref(true)
const lastError = ref<string | null>(null)
const downloadingName = ref<string | null>(null)

let refreshTimer: ReturnType<typeof setInterval> | null = null

async function load() {
  try {
    data.value = await get<FlowTraceListing>(urls.flowTrace.files)
    lastError.value = null
  } catch (err) {
    lastError.value = err instanceof Error ? err.message : String(err)
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  load()
  refreshTimer = setInterval(load, 15000)
})

onUnmounted(() => {
  if (refreshTimer) clearInterval(refreshTimer)
})

function bytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`
}

function fmtTime(secs: number): string {
  if (!secs) return '—'
  return new Date(secs * 1000).toLocaleString()
}

const totalBytes = computed(() => data.value?.files.reduce((s, f) => s + f.size_bytes, 0) ?? 0)
const newestFile = computed(() => {
  const files = data.value?.files ?? []
  if (files.length === 0) return null
  return files.reduce((a, b) => (a.modified_unix_secs > b.modified_unix_secs ? a : b))
})

async function download(name: string) {
  // Authenticated fetch → blob → trigger save. The endpoint requires
  // the JWT bearer token, so a plain `<a download>` won't authenticate.
  downloadingName.value = name
  try {
    const token = getStoredToken()
    const res = await fetch(urls.flowTrace.download(name), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new Error(body.error || `HTTP ${res.status}`)
    }
    const blob = await res.blob()
    const objectUrl = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = objectUrl
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(objectUrl)
    toast.success(t('flow_trace.downloaded', { name }))
  } catch (err) {
    toast.error(err instanceof Error ? err.message : t('flow_trace.download_failed'))
  } finally {
    downloadingName.value = null
  }
}
</script>

<template>
  <div class="space-y-4 animate-fade-in">
    <div class="flex items-center justify-between flex-wrap gap-3">
      <div>
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('flow_trace.title') }}</h1>
        <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('flow_trace.subtitle') }}</p>
      </div>
      <button
        @click="load"
        :disabled="isLoading"
        class="px-3 py-1.5 text-xs font-medium rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 transition-colors flex items-center gap-1.5 disabled:opacity-50"
      >
        <font-awesome-icon icon="fa-solid fa-rotate" :class="['text-[10px]', isLoading && 'animate-spin']" />
        {{ t('common.refresh') }}
      </button>
    </div>

    <Skeleton v-if="isLoading && !data" type="table" :columns="4" :rows="4" />

    <div v-else-if="data && !data.enabled" class="ng-card">
      <div class="ng-empty">
        <font-awesome-icon icon="fa-solid fa-circle-pause" class="ng-empty-icon" />
        <p class="ng-empty-text font-medium">{{ t('flow_trace.disabled') }}</p>
        <p class="ng-empty-text text-xs">{{ t('flow_trace.disabled_desc') }}</p>
      </div>
    </div>

    <template v-else-if="data">
      <!-- Stat row -->
      <div class="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <div class="ng-card p-4">
          <p class="text-[10px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">{{ t('flow_trace.shards') }}</p>
          <p class="ng-stat-value text-slate-800 dark:text-slate-100">{{ data.files.length }}</p>
        </div>
        <div class="ng-card p-4">
          <p class="text-[10px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">{{ t('flow_trace.total_size') }}</p>
          <p class="ng-stat-value text-blue-400">{{ bytes(totalBytes) }}</p>
        </div>
        <div class="ng-card p-4">
          <p class="text-[10px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">{{ t('flow_trace.newest') }}</p>
          <p class="text-base font-mono font-semibold text-slate-700 dark:text-slate-200 truncate" :title="newestFile?.name ?? '—'">
            {{ newestFile?.name ?? '—' }}
          </p>
          <p v-if="newestFile" class="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">{{ fmtTime(newestFile.modified_unix_secs) }}</p>
        </div>
      </div>

      <div class="ng-card overflow-hidden">
        <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50 flex items-center gap-2">
          <font-awesome-icon icon="fa-solid fa-folder-open" class="text-xs text-blue-500" />
          <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('flow_trace.shards_title') }}</h2>
          <span class="text-xs text-slate-500 dark:text-slate-400 ml-auto">
            {{ t('flow_trace.shards_count', { count: data.files.length }) }}
          </span>
        </div>
        <div v-if="data.files.length === 0" class="ng-empty">
          <font-awesome-icon icon="fa-solid fa-inbox" class="ng-empty-icon" />
          <p class="ng-empty-text">{{ t('flow_trace.no_files') }}</p>
          <p class="ng-empty-text text-xs">{{ t('flow_trace.no_files_desc') }}</p>
        </div>
        <table v-else class="w-full text-sm">
          <thead>
            <tr class="border-b border-slate-200 dark:border-slate-700">
              <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('flow_trace.col_name') }}</th>
              <th class="px-4 py-2.5 text-right text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('flow_trace.col_size') }}</th>
              <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('flow_trace.col_modified') }}</th>
              <th class="px-4 py-2.5 text-right text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('flow_trace.col_actions') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200 dark:divide-slate-700">
            <tr v-for="file in data.files" :key="file.name" class="hover:bg-blue-500/5 transition-colors">
              <td class="px-4 py-2.5 font-mono text-xs text-slate-700 dark:text-slate-200">{{ file.name }}</td>
              <td class="px-4 py-2.5 font-mono text-xs text-right text-slate-600 dark:text-slate-300 tabular-nums">{{ bytes(file.size_bytes) }}</td>
              <td class="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400">{{ fmtTime(file.modified_unix_secs) }}</td>
              <td class="px-4 py-2.5 text-right">
                <button
                  @click="download(file.name)"
                  :disabled="downloadingName === file.name"
                  class="px-3 py-1 text-xs font-medium rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 transition-colors flex items-center gap-1.5 ml-auto disabled:opacity-50"
                >
                  <font-awesome-icon
                    :icon="downloadingName === file.name ? 'fa-solid fa-spinner' : 'fa-solid fa-download'"
                    :class="['text-[10px]', downloadingName === file.name && 'animate-spin']"
                  />
                  {{ downloadingName === file.name ? t('flow_trace.downloading') : t('common.download') }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <div v-if="lastError" class="ng-card p-4 border-red-500/30">
      <p class="text-xs text-red-500 font-mono">{{ lastError }}</p>
    </div>
  </div>
</template>
