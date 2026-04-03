<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import { getStoredToken } from '@/stores/auth'
import Skeleton from '@/components/Skeleton.vue'

interface LogFile {
  name: string
  size: number
  modified: string
}

const { t } = useI18n()
const toast = useToastStore()
const { get } = useApi()

const files = ref<LogFile[]>([])
const isLoading = ref(true)

onMounted(() => {
  loadFiles()
})

async function loadFiles() {
  isLoading.value = true
  try {
    const data = await get<{ files: LogFile[] }>(urls.logs.list)
    files.value = (data as { files: LogFile[] }).files
  } catch {
    toast.error(t('logs.load_failed'))
  } finally {
    isLoading.value = false
  }
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleString()
}

function downloadFile(filename: string) {
  const token = getStoredToken()
  const url = urls.logs.download(filename)

  // Use fetch with auth header, then create a blob download
  fetch(url, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  })
    .then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.blob()
    })
    .then(blob => {
      const blobUrl = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = blobUrl
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(blobUrl)
    })
    .catch(() => {
      toast.error(t('logs.download_failed', { name: filename }))
    })
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('logs.title') }}</h1>
        <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('logs.subtitle') }}</p>
      </div>
      <button
        @click="loadFiles"
        class="px-3 py-2 text-sm font-medium rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors flex items-center gap-2"
      >
        <font-awesome-icon icon="fa-solid fa-rotate" class="text-xs" />
        {{ t('logs.refresh') }}
      </button>
    </div>

    <Skeleton v-if="isLoading" type="table" :columns="4" :rows="4" />

    <div v-else class="ng-card">
      <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50 flex items-center gap-2">
        <font-awesome-icon icon="fa-solid fa-file-lines" class="text-xs text-blue-500" />
        <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('logs.available_logs') }}</h2>
        <span class="text-xs text-slate-500 dark:text-slate-400 ml-auto">
          {{ files.length }} file{{ files.length !== 1 ? 's' : '' }}
        </span>
      </div>
      <div v-if="files.length === 0" class="px-4 py-8 text-center">
        <p class="text-sm text-slate-500 dark:text-slate-400">{{ t('logs.no_logs') }}</p>
        <p class="text-xs text-slate-400 dark:text-slate-500 mt-1">{{ t('logs.no_logs_desc') }}</p>
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-slate-200 dark:border-slate-700">
              <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('logs.col_filename') }}</th>
              <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('logs.col_size') }}</th>
              <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('logs.col_modified') }}</th>
              <th class="px-4 py-2.5 text-right text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('logs.col_actions') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200 dark:divide-slate-700">
            <tr v-for="file in files" :key="file.name" class="hover:bg-blue-500/5 transition-colors">
              <td class="px-4 py-2.5">
                <div class="flex items-center gap-2">
                  <font-awesome-icon icon="fa-solid fa-file-lines" class="text-xs text-slate-400" />
                  <span class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ file.name }}</span>
                </div>
              </td>
              <td class="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ formatSize(file.size) }}</td>
              <td class="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ formatDate(file.modified) }}</td>
              <td class="px-4 py-2.5 text-right">
                <button
                  @click="downloadFile(file.name)"
                  class="px-3 py-1 text-xs font-medium rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 transition-colors inline-flex items-center gap-1.5"
                >
                  <font-awesome-icon icon="fa-solid fa-download" class="text-[10px]" />
                  {{ t('logs.download') }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
