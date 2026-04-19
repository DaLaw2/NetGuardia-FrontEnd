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
  onnx_sha256?: string
  before?: Record<string, unknown>
  raw: Record<string, unknown>
}

interface ModelDormantDetail {
  kind: 'model_dormant'
  before?: Record<string, unknown>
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

type ParsedDetail = FusionDetail | ModelSwapDetail | ModelDormantDetail | GenericJsonDetail | TextDetail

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
  if (lower.includes('update') || lower.includes('edit') || lower.includes('change')) return 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
  if (lower === 'fused_threat_emitted') return 'bg-violet-500/15 text-violet-500'
  if (lower === 'model_swap' || lower === 'model_dormant') return 'bg-sky-500/15 text-sky-500'
  return 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
}

// Detail JSON is authored server-side per action and only shaped at a few
// known call sites (see orchestrator.rs::build_fusion_audit_detail and
// adapter/http/ml.rs / model_upload.rs). Parse defensively — unknown
// shapes fall through to the plain-text renderer.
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
      onnx_sha256: asString(obj.onnx_sha256),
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

function sourceChip(name: string): string {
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

function shortHash(hash?: string): string {
  if (!hash) return '—'
  return hash.length > 16 ? `${hash.slice(0, 8)}…${hash.slice(-6)}` : hash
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
    return `${parsed.manifest_name ?? '?'} (${parsed.adapter_kind ?? '?'}) · ${shortHash(parsed.onnx_sha256)}`
  }
  if (parsed.kind === 'model_dormant') {
    const name = parsed.before && typeof parsed.before.name === 'string' ? parsed.before.name : undefined
    return name ? t('audit.summary_dormant', { name }) : t('audit.summary_dormant_unnamed')
  }
  // Generic JSON — show a short key list instead of the full string.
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
        <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('audit.subtitle') }}</p>
      </div>
      <div class="flex items-center gap-3 flex-wrap">
        <div v-if="verifyState.status !== 'idle'" class="flex items-center gap-1.5">
          <span
            v-if="verifyState.status === 'ok'"
            class="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center gap-1"
            :title="verifyState.ranAt?.toLocaleTimeString()"
          >
            <font-awesome-icon icon="fa-solid fa-shield-halved" class="text-[9px]" />
            {{ t('audit.chain_ok', { count: verifyState.verified ?? 0 }) }}
          </span>
          <span
            v-else-if="verifyState.status === 'tamper'"
            class="text-[10px] font-medium px-2 py-0.5 rounded-full bg-red-500/15 text-red-500 flex items-center gap-1"
            :title="verifyState.detail"
          >
            <font-awesome-icon icon="fa-solid fa-triangle-exclamation" class="text-[9px]" />
            {{ verifyState.kind === 'row_hash_mismatch' ? t('audit.chain_tamper_row') : t('audit.chain_tamper_prev') }}
          </span>
          <span
            v-else-if="verifyState.status === 'error'"
            class="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center gap-1"
            :title="verifyState.detail"
          >
            <font-awesome-icon icon="fa-solid fa-circle-exclamation" class="text-[9px]" />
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
              <th class="w-8 px-2"></th>
              <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('audit.col_timestamp') }}</th>
              <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('audit.col_actor') }}</th>
              <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('audit.col_action') }}</th>
              <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('audit.col_detail') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200 dark:divide-slate-700">
            <template v-for="entry in entries" :key="entry.id">
              <tr
                :class="[
                  'transition-colors',
                  expandedId === entry.id ? 'bg-blue-500/5' : 'hover:bg-blue-500/5',
                  isStructured(entry) ? 'cursor-pointer' : '',
                ]"
                @click="isStructured(entry) && toggleExpand(entry.id)"
              >
                <td class="w-8 px-2 text-center text-slate-400 dark:text-slate-600">
                  <font-awesome-icon
                    v-if="isStructured(entry)"
                    :icon="expandedId === entry.id ? 'fa-solid fa-chevron-down' : 'fa-solid fa-chevron-right'"
                    class="text-[10px]"
                  />
                </td>
                <td class="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  <font-awesome-icon icon="fa-solid fa-clock" class="text-[10px] text-slate-400 mr-1.5" />
                  {{ formatDate(entry.created_at) }}
                </td>
                <td class="px-4 py-2.5 text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap">
                  <font-awesome-icon icon="fa-solid fa-user" class="text-[10px] text-slate-400 mr-1.5" />
                  {{ entry.actor }}
                </td>
                <td class="px-4 py-2.5">
                  <span :class="['text-[10px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap font-mono', actionBadgeClass(entry.action)]">
                    {{ entry.action }}
                  </span>
                </td>
                <td class="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 max-w-md">
                  <span class="font-mono truncate block">{{ collapsedSummary(entry) }}</span>
                </td>
              </tr>

              <!-- Expanded detail row -->
              <tr v-if="expandedId === entry.id" class="bg-slate-50/60 dark:bg-slate-900/30">
                <td colspan="5" class="px-4 py-4">
                  <div class="border-l-2 border-sky-500/40 pl-4 space-y-3">
                    <template v-if="parsedByEntry.get(entry.id)?.kind === 'fusion'">
                      <div class="flex items-center gap-3 flex-wrap">
                        <div class="flex items-center gap-2">
                          <span class="text-[10px] uppercase tracking-wider text-slate-400 dark:text-slate-500">{{ t('audit.detail.src_ip') }}</span>
                          <span class="font-mono text-sm text-slate-700 dark:text-slate-300">{{ (parsedByEntry.get(entry.id) as FusionDetail).src_ip || '—' }}</span>
                        </div>
                        <div class="flex items-center gap-2">
                          <span class="text-[10px] uppercase tracking-wider text-slate-400 dark:text-slate-500">{{ t('audit.detail.attack_type') }}</span>
                          <span class="font-mono text-sm text-slate-700 dark:text-slate-300">{{ (parsedByEntry.get(entry.id) as FusionDetail).attack_type || '—' }}</span>
                        </div>
                        <div
                          v-if="(parsedByEntry.get(entry.id) as FusionDetail).fused_confidence !== undefined"
                          class="flex items-center gap-2 ml-auto"
                        >
                          <span class="text-[10px] uppercase tracking-wider text-slate-400 dark:text-slate-500">{{ t('audit.detail.fused_confidence') }}</span>
                          <span class="ng-data text-sm font-bold text-blue-500">{{ Math.round(((parsedByEntry.get(entry.id) as FusionDetail).fused_confidence ?? 0) * 100) }}%</span>
                        </div>
                      </div>

                      <div v-if="(parsedByEntry.get(entry.id) as FusionDetail).per_source.length" class="space-y-1.5">
                        <p class="text-[10px] uppercase tracking-wider text-slate-400 dark:text-slate-500">{{ t('audit.detail.per_source') }}</p>
                        <div
                          v-for="(src, idx) in (parsedByEntry.get(entry.id) as FusionDetail).per_source"
                          :key="idx"
                          class="flex items-center gap-2"
                        >
                          <span :class="['text-[10px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap', sourceChip(src.source)]">{{ src.source }}</span>
                          <span v-if="src.local_attack_type" class="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-[180px] flex-shrink-0">{{ src.local_attack_type }}</span>
                          <div class="flex-1 h-1.5 rounded-full bg-slate-200/70 dark:bg-slate-800/60 overflow-hidden">
                            <div :class="['h-full rounded-full', confidenceBar(src.confidence).color]" :style="{ width: `${confidenceBar(src.confidence).pct}%` }" />
                          </div>
                          <span class="ng-data text-[11px] w-12 text-right text-slate-700 dark:text-slate-300">{{ confidenceBar(src.confidence).pct }}%</span>
                        </div>
                      </div>
                    </template>

                    <template v-else-if="parsedByEntry.get(entry.id)?.kind === 'model_swap'">
                      <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                        <div class="flex items-center gap-2">
                          <span class="text-[10px] uppercase tracking-wider text-slate-400 dark:text-slate-500">{{ t('audit.detail.manifest_name') }}</span>
                          <span class="font-mono text-slate-700 dark:text-slate-300">{{ (parsedByEntry.get(entry.id) as ModelSwapDetail).manifest_name || '—' }}</span>
                        </div>
                        <div class="flex items-center gap-2">
                          <span class="text-[10px] uppercase tracking-wider text-slate-400 dark:text-slate-500">{{ t('audit.detail.adapter_kind') }}</span>
                          <span class="font-mono text-slate-700 dark:text-slate-300">{{ (parsedByEntry.get(entry.id) as ModelSwapDetail).adapter_kind || '—' }}</span>
                        </div>
                        <div class="flex items-center gap-2">
                          <span class="text-[10px] uppercase tracking-wider text-slate-400 dark:text-slate-500">manifest.sha256</span>
                          <span class="font-mono text-slate-700 dark:text-slate-300" :title="(parsedByEntry.get(entry.id) as ModelSwapDetail).manifest_sha256">{{ shortHash((parsedByEntry.get(entry.id) as ModelSwapDetail).manifest_sha256) }}</span>
                        </div>
                        <div class="flex items-center gap-2">
                          <span class="text-[10px] uppercase tracking-wider text-slate-400 dark:text-slate-500">onnx.sha256</span>
                          <span class="font-mono text-slate-700 dark:text-slate-300" :title="(parsedByEntry.get(entry.id) as ModelSwapDetail).onnx_sha256">{{ shortHash((parsedByEntry.get(entry.id) as ModelSwapDetail).onnx_sha256) }}</span>
                        </div>
                      </div>
                      <details v-if="(parsedByEntry.get(entry.id) as ModelSwapDetail).before" class="mt-2">
                        <summary class="cursor-pointer text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 select-none uppercase tracking-wider">{{ t('audit.detail.previous_state') }}</summary>
                        <pre class="mt-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 bg-slate-100/60 dark:bg-slate-800/40 p-2 rounded overflow-x-auto">{{ JSON.stringify((parsedByEntry.get(entry.id) as ModelSwapDetail).before, null, 2) }}</pre>
                      </details>
                    </template>

                    <template v-else-if="parsedByEntry.get(entry.id)?.kind === 'model_dormant'">
                      <p class="text-xs text-slate-600 dark:text-slate-400">
                        {{ t('audit.detail.dormant_notice') }}
                      </p>
                      <details v-if="(parsedByEntry.get(entry.id) as ModelDormantDetail).before" class="mt-2" open>
                        <summary class="cursor-pointer text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 select-none uppercase tracking-wider">{{ t('audit.detail.previous_state') }}</summary>
                        <pre class="mt-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 bg-slate-100/60 dark:bg-slate-800/40 p-2 rounded overflow-x-auto">{{ JSON.stringify((parsedByEntry.get(entry.id) as ModelDormantDetail).before, null, 2) }}</pre>
                      </details>
                    </template>

                    <template v-else-if="parsedByEntry.get(entry.id)?.kind === 'json'">
                      <pre class="text-[11px] font-mono text-slate-600 dark:text-slate-300 bg-slate-100/60 dark:bg-slate-800/40 p-2 rounded overflow-x-auto">{{ JSON.stringify((parsedByEntry.get(entry.id) as GenericJsonDetail).raw, null, 2) }}</pre>
                    </template>

                    <details v-if="parsedByEntry.get(entry.id)?.kind !== 'text' && parsedByEntry.get(entry.id)?.kind !== 'json'" class="pt-1">
                      <summary class="cursor-pointer text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 select-none uppercase tracking-wider">{{ t('audit.detail.raw_json') }}</summary>
                      <pre class="mt-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 bg-slate-100/60 dark:bg-slate-800/40 p-2 rounded overflow-x-auto">{{ entry.detail }}</pre>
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
