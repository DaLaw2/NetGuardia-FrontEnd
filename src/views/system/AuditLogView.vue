<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import Skeleton from '@/components/Skeleton.vue'
import { formatDate } from '@/utils/formatters'

interface AuditEntry {
  id: number
  actor: string
  action: string
  detail: string
  created_at: string
}

interface PerSource {
  source: string
  confidence: number
  local_attack_type?: string
}

interface ArtifactDigest {
  file: string
  kind: string
  sha256: string
}

interface FusionDetail {
  kind: 'fusion'
  src_ip?: string
  attack_type?: string
  fused_confidence?: number
  per_source: PerSource[]
  raw: Record<string, unknown>
}

interface ModelSwapDetail {
  kind: 'model_swap'
  manifest_name?: string
  adapter_kind?: string
  manifest_sha256?: string
  artifacts?: ArtifactDigest[]
  before?: Record<string, unknown>
  raw: Record<string, unknown>
}

interface ModelDormantDetail {
  kind: 'model_dormant'
  before?: Record<string, unknown>
  raw: Record<string, unknown>
}

interface MlDriftDetail {
  kind: 'ml_drift'
  drifted_features: string[]
  max_deviation: number
  raw: Record<string, unknown>
}

interface GenericJsonDetail {
  kind: 'json'
  raw: Record<string, unknown>
}

interface TextDetail {
  kind: 'text'
  text: string
}

type ParsedDetail = FusionDetail | ModelSwapDetail | ModelDormantDetail | MlDriftDetail | GenericJsonDetail | TextDetail

interface ChainVerifyResult {
  chain_intact: boolean | null
  verified: number
  kind?: 'prev_hash_mismatch' | 'row_hash_mismatch'
  detail?: string
  error?: string
}

const { t } = useI18n()
const toast = useToastStore()
const { get } = useApi()

const entries = ref<AuditEntry[]>([])
const isLoading = ref(true)
const expandedId = ref<number | null>(null)
const verifyState = ref<{
  status: 'idle' | 'running' | 'ok' | 'tamper' | 'error'
  verified?: number
  kind?: string
  detail?: string
  ranAt?: Date
}>({ status: 'idle' })

let refreshTimer: ReturnType<typeof setInterval> | null = null

async function runVerify() {
  if (verifyState.value.status === 'running') return
  verifyState.value = { status: 'running' }
  try {
    const result = await get<ChainVerifyResult>(urls.audit.verify)
    if (result.chain_intact === true) {
      verifyState.value = { status: 'ok', verified: result.verified, ranAt: new Date() }
      toast.success(t('audit.verify_ok', { count: result.verified }))
    } else if (result.chain_intact === false) {
      verifyState.value = { status: 'tamper', kind: result.kind, detail: result.detail, ranAt: new Date() }
      toast.error(t('audit.verify_tampered'))
    } else {
      verifyState.value = { status: 'error', detail: result.error, ranAt: new Date() }
      toast.error(t('audit.verify_failed'))
    }
  } catch (err) {
    verifyState.value = { status: 'error', detail: err instanceof Error ? err.message : String(err), ranAt: new Date() }
    toast.error(t('audit.verify_failed'))
  }
}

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
    if (isLoading.value) toast.error(t('audit.load_failed'))
  } finally {
    isLoading.value = false
  }
}

function actionBadgeClass(action: string): string {
  const lower = action.toLowerCase()
  if (lower.includes('delete') || lower.includes('revoke') || lower.includes('block')) return 'bg-red-500/15 text-red-500'
  if (lower.includes('create') || lower.includes('add') || lower.includes('generate')) return 'bg-emerald-500/15 text-emerald-500'
  if (lower.includes('update') || lower.includes('edit') || lower.includes('change')) return 'bg-amber-500/15 text-amber-600 dark:text-amber-600 dark:text-amber-400'
  if (lower === 'fused_threat_emitted') return 'bg-violet-500/15 text-violet-500'
  if (lower === 'model_swap' || lower === 'model_dormant' || lower === 'model_enable') return 'bg-sky-500/15 text-sky-500'
  if (lower === 'ml_drift_detected') return 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
  if (lower === 'enforce_mode_changed') return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
  if (lower === 'flow_trace_stopped') return 'bg-slate-500/15 text-slate-600 dark:text-slate-400'
  return 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
}

function parseDetail(action: string, raw: string): ParsedDetail {
  const trimmed = raw.trim()
  if (!trimmed.startsWith('{')) return { kind: 'text', text: raw }
  let obj: Record<string, unknown>
  try {
    const parsed = JSON.parse(trimmed)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { kind: 'text', text: raw }
    }
    obj = parsed as Record<string, unknown>
  } catch {
    return { kind: 'text', text: raw }
  }
  if (action === 'fused_threat_emitted') {
    return {
      kind: 'fusion',
      src_ip: asString(obj.src_ip),
      attack_type: asString(obj.attack_type),
      fused_confidence: asNumber(obj.fused_confidence),
      per_source: Array.isArray(obj.per_source)
        ? (obj.per_source as unknown[]).map(coercePerSource).filter((s): s is PerSource => s !== null)
        : [],
      raw: obj,
    }
  }
  if (action === 'model_swap') {
    return {
      kind: 'model_swap',
      manifest_name: asString(obj.manifest_name),
      adapter_kind: asString(obj.adapter_kind),
      manifest_sha256: asString(obj.manifest_sha256),
      artifacts: coerceArtifacts(obj.artifacts),
      before: isObject(obj.before) ? obj.before : undefined,
      raw: obj,
    }
  }
  if (action === 'model_dormant') {
    return {
      kind: 'model_dormant',
      before: isObject(obj.before) ? obj.before : undefined,
      raw: obj,
    }
  }
  if (action === 'model_enable') {
    const after = isObject(obj.after) ? obj.after : undefined
    return {
      kind: 'model_swap',
      manifest_name: after ? asString(after.name) : undefined,
      adapter_kind: after ? asString(after.adapter_kind) : undefined,
      before: isObject(obj.before) ? obj.before : undefined,
      raw: obj,
    }
  }
  if (action === 'ml_drift_detected') {
    const features = Array.isArray(obj.drifted_features) ? (obj.drifted_features as string[]) : []
    const deviation = typeof obj.max_deviation === 'number' ? obj.max_deviation : 0
    return {
      kind: 'ml_drift',
      drifted_features: features,
      max_deviation: deviation,
      raw: obj,
    }
  }
  if (action === 'enforce_mode_changed') {
    const mode = asString(obj.new_mode) || '?'
    return { kind: 'text', text: `enforce mode → ${mode}` }
  }
  if (action === 'flow_trace_stopped') {
    const reason = asString(obj.reason) || '?'
    return { kind: 'text', text: `flow trace stopped: ${reason}` }
  }
  return { kind: 'json', raw: obj }
}

function asString(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined
}
function asNumber(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined
}
function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}
function coercePerSource(v: unknown): PerSource | null {
  if (!isObject(v)) return null
  const source = asString(v.source)
  const confidence = asNumber(v.confidence)
  if (!source || confidence === undefined) return null
  return { source, confidence, local_attack_type: asString(v.local_attack_type) }
}

function coerceArtifacts(v: unknown): ArtifactDigest[] | undefined {
  if (!Array.isArray(v)) return undefined
  const artifacts = (v as unknown[])
    .map((artifact): ArtifactDigest | null => {
      if (!isObject(artifact)) return null
      const file = asString(artifact.file)
      const kind = asString(artifact.kind)
      const sha256 = asString(artifact.sha256)
      return file && kind && sha256 ? { file, kind, sha256 } : null
    })
    .filter((artifact): artifact is ArtifactDigest => artifact !== null)
  return artifacts.length > 0 ? artifacts : undefined
}

function sourceChip(name: string): string {
  const map: Record<string, string> = {
    ML: 'bg-blue-500/15 text-blue-500',
    Suricata: 'bg-amber-500/15 text-amber-600 dark:text-amber-600 dark:text-amber-400',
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

function shortHash(hash?: string): string {
  if (!hash) return '—'
  return hash.length > 16 ? `${hash.slice(0, 8)}…${hash.slice(-6)}` : hash
}

function firstOnnxArtifact(detail: ModelSwapDetail): ArtifactDigest | undefined {
  return detail.artifacts?.find(artifact => artifact.kind === 'onnx')
}

const parsedByEntry = computed(() => {
  const map = new Map<number, ParsedDetail>()
  for (const e of entries.value) map.set(e.id, parseDetail(e.action, e.detail))
  return map
})

function collapsedSummary(entry: AuditEntry): string {
  const parsed = parsedByEntry.value.get(entry.id)
  if (!parsed) return entry.detail
  if (parsed.kind === 'text') return parsed.text
  if (parsed.kind === 'fusion') {
    const conf = parsed.fused_confidence !== undefined
      ? `${Math.round(parsed.fused_confidence * 100)}%`
      : '?'
    const src = parsed.per_source.length > 0
      ? parsed.per_source.map(s => s.source).join('+')
      : '—'
    return `${parsed.src_ip ?? '?'} · ${parsed.attack_type ?? '?'} · ${conf} · ${src}`
  }
  if (parsed.kind === 'model_swap') {
    return `${parsed.manifest_name ?? '?'} (${parsed.adapter_kind ?? '?'}) · ${shortHash(firstOnnxArtifact(parsed)?.sha256)}`
  }
  if (parsed.kind === 'model_dormant') {
    const name = parsed.before && typeof parsed.before.name === 'string' ? parsed.before.name : undefined
    return name ? t('audit.summary_dormant', { name }) : t('audit.summary_dormant_unnamed')
  }
  if (parsed.kind === 'ml_drift') {
    const features = parsed.drifted_features.join(', ')
    return `${t('audit.summary_drift')}: ${features} (max ${parsed.max_deviation.toFixed(2)}σ)`
  }
  return `{ ${Object.keys(parsed.raw).slice(0, 4).join(', ')} }`
}

function toggleExpand(id: number) {
  expandedId.value = expandedId.value === id ? null : id
}

function isStructured(entry: AuditEntry): boolean {
  const parsed = parsedByEntry.value.get(entry.id)
  return !!parsed && parsed.kind !== 'text'
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('audit.title') }}</h1>
        <p class="ng-page-subtitle">{{ t('audit.subtitle') }}</p>
      </div>
      <div class="flex items-center gap-3 flex-wrap">
        <div v-if="verifyState.status !== 'idle'" class="flex items-center gap-1.5">
          <span
            v-if="verifyState.status === 'ok'"
            class="ng-badge ng-badge-green flex items-center gap-1"
            :title="verifyState.ranAt?.toLocaleTimeString()"
          >
            <font-awesome-icon icon="fa-solid fa-shield-halved" class="text-[11px]" />
            {{ t('audit.chain_ok', { count: verifyState.verified ?? 0 }) }}
          </span>
          <span
            v-else-if="verifyState.status === 'tamper'"
            class="ng-badge ng-badge-red flex items-center gap-1"
            :title="verifyState.detail"
          >
            <font-awesome-icon icon="fa-solid fa-triangle-exclamation" class="text-[11px]" />
            {{ verifyState.kind === 'row_hash_mismatch' ? t('audit.chain_tamper_row') : t('audit.chain_tamper_prev') }}
          </span>
          <span
            v-else-if="verifyState.status === 'error'"
            class="ng-badge ng-badge-amber flex items-center gap-1"
            :title="verifyState.detail"
          >
            <font-awesome-icon icon="fa-solid fa-circle-exclamation" class="text-[11px]" />
            {{ t('audit.chain_error') }}
          </span>
        </div>
        <button
          @click="runVerify"
          :disabled="verifyState.status === 'running'"
          class="px-3 py-1.5 text-xs font-medium rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 transition-colors flex items-center gap-1.5 disabled:opacity-50"
        >
          <font-awesome-icon
            :icon="verifyState.status === 'running' ? 'fa-solid fa-spinner' : 'fa-solid fa-shield-halved'"
            :class="['text-[10px]', verifyState.status === 'running' && 'animate-spin']"
          />
          {{ verifyState.status === 'running' ? t('audit.verifying') : t('audit.verify_chain') }}
        </button>
        <div class="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500">
          <font-awesome-icon icon="fa-solid fa-rotate" class="text-[10px]" />
          {{ t('audit.auto_refresh') }}
        </div>
      </div>
    </div>

    <Skeleton v-if="isLoading" type="table" :columns="4" :rows="5" />

    <div v-else class="ng-card">
      <div class="ng-card-header">
        <font-awesome-icon icon="fa-solid fa-clipboard-list" class="text-xs text-blue-500" />
        <h2>{{ t('audit.recent_activity') }}</h2>
        <span class="text-xs text-slate-500 dark:text-slate-400 ml-auto">
          {{ entries.length }} entr{{ entries.length !== 1 ? 'ies' : 'y' }}
        </span>
      </div>
      <div v-if="entries.length === 0" class="px-4 py-8 text-center">
        <p class="text-sm text-slate-500 dark:text-slate-400">{{ t('audit.no_entries') }}</p>
        <p class="text-xs text-slate-400 dark:text-slate-500 mt-1">{{ t('audit.no_entries_desc') }}</p>
      </div>
      <div v-else class="overflow-x-auto max-h-[calc(100vh-11rem)] overflow-y-auto">
        <table class="ng-table table-fixed">
          <thead>
            <tr>
              <th class="w-8"></th>
              <th class="w-44">{{ t('audit.col_timestamp') }}</th>
              <th class="w-36">{{ t('audit.col_actor') }}</th>
              <th class="w-40">{{ t('audit.col_action') }}</th>
              <th>{{ t('audit.col_detail') }}</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="entry in entries" :key="entry.id">
              <tr
                :class="[
                  expandedId === entry.id ? 'bg-blue-500/5' : '',
                  isStructured(entry) ? 'cursor-pointer' : '',
                ]"
                @click="isStructured(entry) && toggleExpand(entry.id)"
              >
                <td class="w-8 text-center text-slate-400 dark:text-slate-600">
                  <font-awesome-icon
                    v-if="isStructured(entry)"
                    :icon="expandedId === entry.id ? 'fa-solid fa-chevron-down' : 'fa-solid fa-chevron-right'"
                    class="text-[10px]"
                  />
                </td>
                <td class="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  <font-awesome-icon icon="fa-solid fa-clock" class="text-xs text-slate-400 mr-1.5" />
                  {{ formatDate(entry.created_at) }}
                </td>
                <td class="text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap">
                  <font-awesome-icon icon="fa-solid fa-user" class="text-xs text-slate-400 mr-1.5" />
                  {{ entry.actor }}
                </td>
                <td>
                  <span :class="['ng-badge font-mono whitespace-nowrap', actionBadgeClass(entry.action)]">
                    {{ entry.action }}
                  </span>
                </td>
                <td class="text-xs text-slate-500 dark:text-slate-400 max-w-md">
                  <div v-if="parsedByEntry.get(entry.id)?.kind === 'fusion'" class="flex items-center gap-1.5 flex-wrap">
                    <span class="font-mono text-slate-700 dark:text-slate-300">{{ (parsedByEntry.get(entry.id) as FusionDetail).src_ip || '?' }}</span>
                    <span class="ng-badge ng-badge-violet">{{ (parsedByEntry.get(entry.id) as FusionDetail).attack_type || '?' }}</span>
                    <span class="font-mono font-bold text-blue-500">{{ (parsedByEntry.get(entry.id) as FusionDetail).fused_confidence !== undefined ? `${Math.round(((parsedByEntry.get(entry.id) as FusionDetail).fused_confidence ?? 0) * 100)}%` : '?' }}</span>
                    <span v-for="src in (parsedByEntry.get(entry.id) as FusionDetail).per_source" :key="src.source" :class="['ng-badge', sourceChip(src.source)]">{{ src.source }}</span>
                  </div>
                  <div v-else-if="parsedByEntry.get(entry.id)?.kind === 'ml_drift'" class="flex items-center gap-1.5 flex-wrap">
                    <span class="ng-badge ng-badge-amber">{{ t('audit.summary_drift') }}</span>
                    <span v-for="feat in (parsedByEntry.get(entry.id) as MlDriftDetail).drifted_features.slice(0, 3)" :key="feat" class="font-mono text-2xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">{{ feat }}</span>
                    <span v-if="(parsedByEntry.get(entry.id) as MlDriftDetail).drifted_features.length > 3" class="text-xs text-slate-400">+{{ (parsedByEntry.get(entry.id) as MlDriftDetail).drifted_features.length - 3 }}</span>
                    <span class="font-mono font-bold text-amber-500">{{ (parsedByEntry.get(entry.id) as MlDriftDetail).max_deviation.toFixed(2) }}σ</span>
                  </div>
                  <span v-else class="font-mono truncate block">{{ collapsedSummary(entry) }}</span>
                </td>
              </tr>

              <!-- Expanded detail row -->
              <tr v-if="expandedId === entry.id" class="bg-slate-50/60 dark:bg-slate-900/30">
                <td colspan="5" class="px-4 py-4 max-w-0">
                  <div class="border-l-2 border-sky-500/40 pl-4 space-y-3 overflow-hidden">
                    <template v-if="parsedByEntry.get(entry.id)?.kind === 'fusion'">
                      <div class="flex items-center gap-3 flex-wrap">
                        <div class="flex items-center gap-2">
                          <span class="ng-stat-label">{{ t('audit.detail.src_ip') }}</span>
                          <span class="font-mono text-sm text-slate-700 dark:text-slate-300">{{ (parsedByEntry.get(entry.id) as FusionDetail).src_ip || '—' }}</span>
                        </div>
                        <div class="flex items-center gap-2">
                          <span class="ng-stat-label">{{ t('audit.detail.attack_type') }}</span>
                          <span class="font-mono text-sm text-slate-700 dark:text-slate-300">{{ (parsedByEntry.get(entry.id) as FusionDetail).attack_type || '—' }}</span>
                        </div>
                        <div
                          v-if="(parsedByEntry.get(entry.id) as FusionDetail).fused_confidence !== undefined"
                          class="flex items-center gap-2 ml-auto"
                        >
                          <span class="ng-stat-label">{{ t('audit.detail.fused_confidence') }}</span>
                          <span class="ng-data text-sm font-bold text-blue-500">{{ Math.round(((parsedByEntry.get(entry.id) as FusionDetail).fused_confidence ?? 0) * 100) }}%</span>
                        </div>
                      </div>

                      <div v-if="(parsedByEntry.get(entry.id) as FusionDetail).per_source.length" class="space-y-1.5">
                        <p class="ng-stat-label">{{ t('audit.detail.per_source') }}</p>
                        <div
                          v-for="(src, idx) in (parsedByEntry.get(entry.id) as FusionDetail).per_source"
                          :key="idx"
                          class="flex items-center gap-2"
                        >
                          <span :class="['ng-badge whitespace-nowrap', sourceChip(src.source)]">{{ src.source }}</span>
                          <span v-if="src.local_attack_type" class="text-xs font-mono text-slate-500 dark:text-slate-400 truncate max-w-[180px] flex-shrink-0">{{ src.local_attack_type }}</span>
                          <div class="flex-1 h-1.5 rounded-full bg-slate-200/70 dark:bg-slate-800/60 overflow-hidden">
                            <div :class="['h-full rounded-full', confidenceBar(src.confidence).color]" :style="{ width: `${confidenceBar(src.confidence).pct}%` }" />
                          </div>
                          <span class="ng-data text-xs w-12 text-right text-slate-700 dark:text-slate-300">{{ confidenceBar(src.confidence).pct }}%</span>
                        </div>
                      </div>
                    </template>

                    <template v-else-if="parsedByEntry.get(entry.id)?.kind === 'model_swap'">
                      <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                        <div class="flex items-center gap-2">
                          <span class="ng-stat-label">{{ t('audit.detail.manifest_name') }}</span>
                          <span class="font-mono text-slate-700 dark:text-slate-300">{{ (parsedByEntry.get(entry.id) as ModelSwapDetail).manifest_name || '—' }}</span>
                        </div>
                        <div class="flex items-center gap-2">
                          <span class="ng-stat-label">{{ t('audit.detail.adapter_kind') }}</span>
                          <span class="font-mono text-slate-700 dark:text-slate-300">{{ (parsedByEntry.get(entry.id) as ModelSwapDetail).adapter_kind || '—' }}</span>
                        </div>
                        <div class="flex items-center gap-2">
                          <span class="ng-stat-label">manifest.sha256</span>
                          <span class="font-mono text-slate-700 dark:text-slate-300" :title="(parsedByEntry.get(entry.id) as ModelSwapDetail).manifest_sha256">{{ shortHash((parsedByEntry.get(entry.id) as ModelSwapDetail).manifest_sha256) }}</span>
                        </div>
                        <div class="flex items-center gap-2">
                          <span class="ng-stat-label">onnx.sha256</span>
                          <span class="font-mono text-slate-700 dark:text-slate-300" :title="firstOnnxArtifact(parsedByEntry.get(entry.id) as ModelSwapDetail)?.sha256">{{ shortHash(firstOnnxArtifact(parsedByEntry.get(entry.id) as ModelSwapDetail)?.sha256) }}</span>
                        </div>
                      </div>
                      <details v-if="(parsedByEntry.get(entry.id) as ModelSwapDetail).before" class="mt-2">
                        <summary class="cursor-pointer text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 select-none uppercase tracking-wider">{{ t('audit.detail.previous_state') }}</summary>
                        <pre class="mt-1.5 text-xs font-mono text-slate-500 dark:text-slate-400 bg-slate-100/60 dark:bg-slate-800/40 p-2 rounded overflow-x-auto max-h-48 whitespace-pre-wrap break-all">{{ JSON.stringify((parsedByEntry.get(entry.id) as ModelSwapDetail).before, null, 2) }}</pre>
                      </details>
                    </template>

                    <template v-else-if="parsedByEntry.get(entry.id)?.kind === 'model_dormant'">
                      <p class="text-xs text-slate-600 dark:text-slate-400">
                        {{ t('audit.detail.dormant_notice') }}
                      </p>
                      <details v-if="(parsedByEntry.get(entry.id) as ModelDormantDetail).before" class="mt-2" open>
                        <summary class="cursor-pointer text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 select-none uppercase tracking-wider">{{ t('audit.detail.previous_state') }}</summary>
                        <pre class="mt-1.5 text-xs font-mono text-slate-500 dark:text-slate-400 bg-slate-100/60 dark:bg-slate-800/40 p-2 rounded overflow-x-auto max-h-48 whitespace-pre-wrap break-all">{{ JSON.stringify((parsedByEntry.get(entry.id) as ModelDormantDetail).before, null, 2) }}</pre>
                      </details>
                    </template>

                    <template v-else-if="parsedByEntry.get(entry.id)?.kind === 'ml_drift'">
                      <div class="space-y-2">
                        <div class="flex items-center gap-3">
                          <span class="ng-stat-label">{{ t('audit.detail.drift_title') }}</span>
                          <span class="ng-data text-sm font-bold text-amber-500">{{ (parsedByEntry.get(entry.id) as MlDriftDetail).max_deviation.toFixed(2) }}σ</span>
                        </div>
                        <div class="flex flex-wrap gap-1.5">
                          <span
                            v-for="feat in (parsedByEntry.get(entry.id) as MlDriftDetail).drifted_features"
                            :key="feat"
                            class="ng-badge ng-badge-amber font-mono"
                          >{{ feat }}</span>
                        </div>
                      </div>
                    </template>

                    <template v-else-if="parsedByEntry.get(entry.id)?.kind === 'json'">
                      <pre class="text-xs font-mono text-slate-600 dark:text-slate-300 bg-slate-100/60 dark:bg-slate-800/40 p-2 rounded overflow-x-auto max-h-48 whitespace-pre-wrap break-all">{{ JSON.stringify((parsedByEntry.get(entry.id) as GenericJsonDetail).raw, null, 2) }}</pre>
                    </template>

                    <details v-if="parsedByEntry.get(entry.id)?.kind !== 'text' && parsedByEntry.get(entry.id)?.kind !== 'json'" class="pt-1">
                      <summary class="cursor-pointer text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 select-none uppercase tracking-wider">{{ t('audit.detail.raw_json') }}</summary>
                      <pre class="mt-1.5 text-xs font-mono text-slate-500 dark:text-slate-400 bg-slate-100/60 dark:bg-slate-800/40 p-2 rounded overflow-x-auto max-h-48 whitespace-pre-wrap break-all">{{ entry.detail }}</pre>
                    </details>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
