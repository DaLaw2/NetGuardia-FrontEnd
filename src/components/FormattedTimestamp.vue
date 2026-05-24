<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'

const props = withDefaults(defineProps<{
  value: string | number | { secs: number; nanos?: number } | null | undefined
  format?: 'relative' | 'absolute' | 'both'
}>(), {
  format: 'both',
})

const { t, locale } = useI18n()
const tick = ref(0)
let timer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  timer = setInterval(() => tick.value++, 60_000)
})
onUnmounted(() => {
  if (timer) clearInterval(timer)
})

function toMs(value: string | number | { secs: number; nanos?: number } | null | undefined): number | null {
  if (value == null) return null
  if (typeof value === 'string') {
    const ms = Date.parse(value)
    return Number.isNaN(ms) ? null : ms
  }
  if (typeof value === 'object' && 'secs' in value) {
    return value.secs * 1000 + (value.nanos ?? 0) / 1e6
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) return null
    if (value > 1e15) return value / 1e6
    if (value > 1e12) return value / 1e3
    return value * 1000
  }
  return null
}

function formatAbsolute(date: Date, loc: string): string {
  try {
    return new Intl.DateTimeFormat(loc, {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).format(date)
  } catch {
    return date.toLocaleString()
  }
}

const MINUTE = 60_000, HOUR = 3_600_000, DAY = 86_400_000, MONTH = 30 * DAY

function formatRelative(diffMs: number, abs: string): string {
  const a = Math.abs(diffMs)
  if (a < MINUTE) return t('timestamp.justNow', 'just now')
  if (a < HOUR) { const m = Math.floor(a / MINUTE); return t('timestamp.minutesAgo', { count: m }, `${m} min ago`) }
  if (a < DAY) { const h = Math.floor(a / HOUR); return t('timestamp.hoursAgo', { count: h }, `${h}h ago`) }
  if (a < MONTH) { const d = Math.floor(a / DAY); return t('timestamp.daysAgo', { count: d }, `${d}d ago`) }
  return abs
}

const display = computed(() => {
  void tick.value
  const ms = toMs(props.value)
  if (ms === null) return { text: '—', tooltip: undefined }
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return { text: '—', tooltip: undefined }
  const abs = formatAbsolute(date, locale.value)
  const rel = formatRelative(Date.now() - ms, abs)
  switch (props.format) {
    case 'absolute': return { text: abs, tooltip: undefined }
    case 'relative': return { text: rel, tooltip: undefined }
    default: return { text: rel, tooltip: abs }
  }
})
</script>

<template>
  <span :title="display.tooltip">{{ display.text }}</span>
</template>
