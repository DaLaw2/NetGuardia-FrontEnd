<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import { getStoredToken } from '@/stores/auth'
import Skeleton from '@/components/Skeleton.vue'
import { formatSize, formatDate } from '@/utils/formatters'

interface LogFile {
  name: string
  size: number
  modified: string
}

interface LiveEntry {
  id: number
  ts_ms: number
  level: 'ERROR' | 'WARN' | 'INFO' | 'DEBUG' | 'TRACE'
  target: string
  message: string
}

interface LiveResponse {
  entries: LiveEntry[]
  next_id: number
  total_buffered: number
  dropped_oldest: boolean
}

type LevelFilter = 'TRACE' | 'DEBUG' | 'INFO' | 'WARN' | 'ERROR'

const { t } = useI18n()
const toast = useToastStore()
const { get } = useApi()

// ---- Tabs ---------------------------------------------------------------
const activeTab = ref<'live' | 'files'>('live')

// ---- Files tab ----------------------------------------------------------
const files = ref<LogFile[]>([])
const isFilesLoading = ref(true)

async function loadFiles() {
  isFilesLoading.value = true
  try {
    const data = await get<{ files: LogFile[] }>(urls.logs.list)
    files.value = (data as { files: LogFile[] }).files
  } catch {
    toast.error(t('logs.load_failed'))
  } finally {
    isFilesLoading.value = false
  }
}

function downloadFile(filename: string) {
  const token = getStoredToken()
  const url = urls.logs.download(filename)
  fetch(url, { headers: { Authorization: `Bearer ${token}` } })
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
    .catch(() => toast.error(t('logs.download_failed', { name: filename })))
}

// ---- Live tab -----------------------------------------------------------
const LIVE_BUFFER_CAP = 2000  // client-side render cap; backend is 5000
const POLL_INTERVAL_MS = 2000

const liveEntries = ref<LiveEntry[]>([])
const cursor = ref<number>(0)
const minLevel = ref<LevelFilter>('INFO')
const search = ref('')
const isPaused = ref(false)
const followTail = ref(true)
const totalBuffered = ref(0)
const droppedGap = ref(false)
const pollError = ref<string | null>(null)
const lastPollAt = ref<number | null>(null)
const flashIds = ref<Set<number>>(new Set())

const streamPane = ref<HTMLElement | null>(null)
const searchInput = ref<HTMLInputElement | null>(null)
let pollTimer: ReturnType<typeof setInterval> | null = null

const filteredEntries = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return liveEntries.value
  return liveEntries.value.filter(
    e => e.message.toLowerCase().includes(q) || e.target.toLowerCase().includes(q),
  )
})

const levelStats = computed(() => {
  const out = { ERROR: 0, WARN: 0, INFO: 0, DEBUG: 0, TRACE: 0 } as Record<LevelFilter, number>
  for (const entry of liveEntries.value) out[entry.level] = (out[entry.level] ?? 0) + 1
  return out
})

async function pollLive() {
  if (isPaused.value) return
  try {
    const params = new URLSearchParams()
    if (cursor.value > 0) params.set('since_id', String(cursor.value))
    params.set('limit', '500')
    params.set('min_level', minLevel.value)
    const data = await get<LiveResponse>(`${urls.logs.live}?${params.toString()}`)
    if (data.dropped_oldest) droppedGap.value = true
    totalBuffered.value = data.total_buffered
    lastPollAt.value = Date.now()
    pollError.value = null

    if (data.entries.length > 0) {
      const newFlash = new Set(flashIds.value)
      for (const entry of data.entries) newFlash.add(entry.id)
      flashIds.value = newFlash
      liveEntries.value = [...liveEntries.value, ...data.entries].slice(-LIVE_BUFFER_CAP)
      cursor.value = data.entries[data.entries.length - 1].id
      // Drop flash markers after the fade animation completes.
      setTimeout(() => {
        const pruned = new Set(flashIds.value)
        for (const entry of data.entries) pruned.delete(entry.id)
        flashIds.value = pruned
      }, 900)
      if (followTail.value) nextTick(scrollToTail)
    }
  } catch (err) {
    pollError.value = err instanceof Error ? err.message : String(err)
  }
}

function scrollToTail() {
  const pane = streamPane.value
  if (!pane) return
  pane.scrollTop = pane.scrollHeight
}

function onPaneScroll() {
  const pane = streamPane.value
  if (!pane) return
  const nearBottom = pane.scrollHeight - pane.scrollTop - pane.clientHeight < 40
  // Disengage follow when the user scrolls up; re-engage when they return.
  if (!nearBottom && followTail.value) followTail.value = false
  else if (nearBottom && !followTail.value) followTail.value = true
}

function clearLive() {
  liveEntries.value = []
  droppedGap.value = false
  flashIds.value = new Set()
}

function resetCursor() {
  // Reload-from-scratch when the level filter changes — a stricter filter
  // should not leave stale low-severity rows in view.
  liveEntries.value = []
  cursor.value = 0
  droppedGap.value = false
  flashIds.value = new Set()
  pollLive()
}

function onKeydown(event: KeyboardEvent) {
  if (activeTab.value !== 'live') return
  const target = event.target as HTMLElement | null
  const typingInInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
  if (event.key === '/' && !typingInInput) {
    event.preventDefault()
    searchInput.value?.focus()
  } else if (event.key === 'Escape' && typingInInput) {
    search.value = ''
    ;(target as HTMLInputElement).blur()
  }
}

watch(activeTab, (tab) => {
  if (tab === 'live') {
    pollLive()
    if (!pollTimer) pollTimer = setInterval(pollLive, POLL_INTERVAL_MS)
  }
  if (tab === 'files' && files.value.length === 0) loadFiles()
})

watch(minLevel, () => resetCursor())

onMounted(() => {
  pollLive()
  pollTimer = setInterval(pollLive, POLL_INTERVAL_MS)
  window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)
  window.removeEventListener('keydown', onKeydown)
})

function levelAccent(level: LiveEntry['level']): string {
  switch (level) {
    case 'ERROR': return 'text-red-500'
    case 'WARN': return 'text-amber-500'
    case 'INFO': return 'text-sky-500'
    case 'DEBUG': return 'text-slate-400 dark:text-slate-500'
    case 'TRACE': return 'text-violet-400'
  }
}

function levelStripe(level: LiveEntry['level']): string {
  switch (level) {
    case 'ERROR': return 'bg-red-500'
    case 'WARN': return 'bg-amber-500'
    case 'INFO': return 'bg-sky-500'
    case 'DEBUG': return 'bg-slate-400/60'
    case 'TRACE': return 'bg-violet-400/70'
  }
}

function formatLiveTime(ts_ms: number): string {
  const d = new Date(ts_ms)
  const h = String(d.getHours()).padStart(2, '0')
  const m = String(d.getMinutes()).padStart(2, '0')
  const s = String(d.getSeconds()).padStart(2, '0')
  const ms = String(d.getMilliseconds()).padStart(3, '0')
  return `${h}:${m}:${s}.${ms}`
}

function secondsSince(ts: number | null): string {
  if (!ts) return '—'
  const diff = Math.max(0, Math.round((Date.now() - ts) / 1000))
  if (diff < 60) return `${diff}s`
  return `${Math.floor(diff / 60)}m${diff % 60}s`
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('logs.title') }}</h1>
        <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('logs.subtitle') }}</p>
      </div>
      <div class="flex items-center gap-2">
        <button
          v-if="activeTab === 'files'"
          @click="loadFiles"
          class="px-3 py-2 text-sm font-medium rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors flex items-center gap-2"
        >
          <font-awesome-icon icon="fa-solid fa-rotate" class="text-xs" />
          {{ t('logs.refresh') }}
        </button>
      </div>
    </div>

    <!-- Tabs -->
    <div class="flex border-b border-slate-200 dark:border-slate-700 gap-1">
      <button
        @click="activeTab = 'live'"
        :class="['px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px flex items-center gap-2',
          activeTab === 'live'
            ? 'border-sky-500 text-sky-600 dark:text-sky-400'
            : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300']"
      >
        <span
          :class="[
            'inline-block w-1.5 h-1.5 rounded-full',
            activeTab === 'live' && !isPaused ? 'bg-emerald-500 ng-pulse' : 'bg-slate-400',
          ]"
        />
        {{ t('logs.tab_live') }}
        <span
          v-if="activeTab === 'live' && totalBuffered > 0"
          class="ml-1 text-[10px] font-mono text-slate-400 dark:text-slate-500"
        >{{ totalBuffered }}</span>
      </button>
      <button
        @click="activeTab = 'files'"
        :class="['px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px flex items-center gap-2',
          activeTab === 'files'
            ? 'border-sky-500 text-sky-600 dark:text-sky-400'
            : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300']"
      >
        <font-awesome-icon icon="fa-solid fa-folder-open" class="text-xs" />
        {{ t('logs.tab_files') }}
      </button>
    </div>

    <!-- ================ LIVE TAB ================ -->
    <template v-if="activeTab === 'live'">
      <!-- Toolbar -->
      <div class="ng-card">
        <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50 flex flex-wrap items-center gap-3">
          <!-- Level chip filter -->
          <div class="inline-flex rounded border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px] font-semibold uppercase tracking-wider">
            <button
              v-for="lvl in (['ERROR', 'WARN', 'INFO', 'DEBUG', 'TRACE'] as LevelFilter[])"
              :key="lvl"
              @click="minLevel = lvl"
              :class="[
                'px-2.5 py-1.5 transition-colors font-mono',
                minLevel === lvl
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800',
              ]"
            >{{ lvl }}</button>
          </div>

          <!-- Search -->
          <div class="relative flex-1 min-w-[220px] max-w-md">
            <font-awesome-icon icon="fa-solid fa-magnifying-glass" class="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400" />
            <input
              ref="searchInput"
              v-model="search"
              type="text"
              :placeholder="t('logs.live.search_hint')"
              class="w-full pl-8 pr-8 py-1.5 text-sm font-mono bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-sky-500 text-slate-800 dark:text-slate-200"
            />
            <kbd
              v-if="!search"
              class="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-mono bg-slate-200/60 dark:bg-slate-700/60 px-1.5 py-0.5 rounded text-slate-500 dark:text-slate-400"
            >/</kbd>
          </div>

          <div class="ml-auto flex items-center gap-1">
            <button
              @click="followTail = !followTail; if (followTail) scrollToTail()"
              :class="[
                'px-2.5 py-1.5 text-xs font-medium rounded transition-colors flex items-center gap-1.5',
                followTail
                  ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800',
              ]"
              :title="t('logs.live.follow_hint')"
            >
              <font-awesome-icon icon="fa-solid fa-angles-down" class="text-[10px]" />
              {{ t('logs.live.follow') }}
            </button>
            <button
              @click="isPaused = !isPaused"
              :class="[
                'px-2.5 py-1.5 text-xs font-medium rounded transition-colors flex items-center gap-1.5',
                isPaused
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800',
              ]"
            >
              <font-awesome-icon :icon="isPaused ? 'fa-solid fa-play' : 'fa-solid fa-pause'" class="text-[10px]" />
              {{ isPaused ? t('logs.live.resume') : t('logs.live.pause') }}
            </button>
            <button
              @click="clearLive"
              class="px-2.5 py-1.5 text-xs font-medium rounded text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5"
              :title="t('logs.live.clear_hint')"
            >
              <font-awesome-icon icon="fa-solid fa-eraser" class="text-[10px]" />
              {{ t('logs.live.clear') }}
            </button>
          </div>
        </div>

        <!-- Status strip: level counts + buffer + dropped warning -->
        <div class="px-4 py-2 border-b border-slate-200 dark:border-slate-800/50 bg-slate-50/50 dark:bg-slate-900/30 flex items-center gap-4 text-[10px] font-mono uppercase tracking-wider">
          <span
            v-for="lvl in (['ERROR', 'WARN', 'INFO', 'DEBUG', 'TRACE'] as LevelFilter[])"
            :key="`stat-${lvl}`"
            class="flex items-center gap-1.5"
            :class="levelAccent(lvl)"
          >
            <span :class="['inline-block w-1 h-1 rounded-full', levelStripe(lvl)]" />
            {{ lvl }} {{ levelStats[lvl] }}
          </span>
          <span class="ml-auto text-slate-400 dark:text-slate-500 flex items-center gap-2">
            <span v-if="droppedGap" class="text-amber-500 flex items-center gap-1" :title="t('logs.live.dropped_hint')">
              <font-awesome-icon icon="fa-solid fa-triangle-exclamation" class="text-[10px]" />
              {{ t('logs.live.dropped') }}
            </span>
            <span v-if="pollError" class="text-red-500 flex items-center gap-1" :title="pollError">
              <font-awesome-icon icon="fa-solid fa-circle-exclamation" class="text-[10px]" />
              {{ t('logs.live.poll_error') }}
            </span>
            <span>{{ t('logs.live.buffer_label') }} {{ totalBuffered }} / 5000</span>
            <span>· {{ t('logs.live.last_poll') }} {{ secondsSince(lastPollAt) }}</span>
          </span>
        </div>

        <!-- Stream pane -->
        <div
          ref="streamPane"
          @scroll="onPaneScroll"
          class="ng-log-pane"
        >
          <template v-if="filteredEntries.length === 0">
            <div class="px-6 py-10 text-center text-slate-500 dark:text-slate-400">
              <font-awesome-icon icon="fa-solid fa-satellite-dish" class="text-2xl text-slate-300 dark:text-slate-700 mb-2" />
              <p class="text-sm">{{ search ? t('logs.live.no_match') : t('logs.live.waiting') }}</p>
              <p v-if="!search" class="text-[11px] mt-1 font-mono text-slate-400 dark:text-slate-600">
                {{ t('logs.live.empty_hint', { level: minLevel, interval: POLL_INTERVAL_MS / 1000 }) }}
              </p>
            </div>
          </template>
          <template v-else>
            <div
              v-for="entry in filteredEntries"
              :key="entry.id"
              :class="['ng-log-row', { 'ng-log-row-flash': flashIds.has(entry.id) }]"
            >
              <span :class="['ng-log-stripe', levelStripe(entry.level)]" />
              <span class="ng-log-time">{{ formatLiveTime(entry.ts_ms) }}</span>
              <span :class="['ng-log-level', levelAccent(entry.level)]">{{ entry.level }}</span>
              <span class="ng-log-target">{{ entry.target }}</span>
              <span class="ng-log-message">{{ entry.message }}</span>
            </div>
          </template>
        </div>
      </div>
    </template>

    <!-- ================ FILES TAB ================ -->
    <template v-else>
      <Skeleton v-if="isFilesLoading" type="table" :columns="4" :rows="4" />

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
    </template>
  </div>
</template>

<style scoped>
.ng-log-pane {
  height: 62vh;
  min-height: 420px;
  overflow-y: auto;
  overflow-x: hidden;
  background:
    linear-gradient(180deg, rgba(15, 23, 42, 0.03), rgba(15, 23, 42, 0) 40%),
    repeating-linear-gradient(180deg, transparent 0, transparent 22px, rgba(14, 165, 233, 0.02) 22px, rgba(14, 165, 233, 0.02) 23px);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.55;
}

:global(.dark) .ng-log-pane {
  background:
    linear-gradient(180deg, rgba(14, 165, 233, 0.04), rgba(15, 23, 42, 0) 40%),
    repeating-linear-gradient(180deg, transparent 0, transparent 22px, rgba(14, 165, 233, 0.03) 22px, rgba(14, 165, 233, 0.03) 23px);
}

.ng-log-row {
  display: grid;
  grid-template-columns: 3px 96px 56px minmax(120px, 200px) 1fr;
  gap: 10px;
  align-items: baseline;
  padding: 2px 14px 2px 0;
  border-left: 3px solid transparent;
  transition: background-color 120ms ease;
}

.ng-log-row:hover {
  background-color: rgba(14, 165, 233, 0.06);
}

.ng-log-row-flash {
  animation: ng-log-flash 900ms ease-out;
}

@keyframes ng-log-flash {
  0% { background-color: rgba(14, 165, 233, 0.18); }
  100% { background-color: transparent; }
}

.ng-log-stripe {
  display: block;
  height: 100%;
  min-height: 16px;
  width: 3px;
}

.ng-log-time {
  color: rgb(100 116 139);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  padding-left: 6px;
}

:global(.dark) .ng-log-time {
  color: rgb(71 85 105);
}

.ng-log-level {
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  font-size: 10.5px;
}

.ng-log-target {
  color: rgb(100 116 139);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 11px;
}

:global(.dark) .ng-log-target {
  color: rgb(71 85 105);
}

.ng-log-message {
  color: rgb(30 41 59);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: break-word;
}

:global(.dark) .ng-log-message {
  color: rgb(203 213 225);
}

.ng-pulse {
  animation: ng-live-pulse 1.8s ease-in-out infinite;
}

@keyframes ng-live-pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.55); }
  50% { box-shadow: 0 0 0 4px rgba(16, 185, 129, 0); }
}
</style>
