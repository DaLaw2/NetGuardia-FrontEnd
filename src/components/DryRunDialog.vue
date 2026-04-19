<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import Dialog from '@/components/Dialog.vue'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'

interface DryRunCondition {
  condition_type: string
  operator: string
  value: string
  value2?: string | null
  met: boolean
  note?: string
}

interface DryRunAction {
  action_order: number
  action_type: string
  params: Record<string, unknown>
}

interface DryRunMatch {
  playbook_id: number
  playbook_name: string
  enabled: boolean
  trigger_event: string
  trigger_matches: boolean
  has_frequency_condition: boolean
  would_fire: boolean
  conditions: DryRunCondition[]
  actions: DryRunAction[]
}

interface DryRunResponse {
  match_count: number
  playbooks_evaluated: number
  results: DryRunMatch[]
}

const props = defineProps<{ isOpen: boolean }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const { post } = useApi()

const SOURCE_OPTIONS = ['ML', 'Suricata', 'Beaconing', 'Correlation'] as const
type Source = typeof SOURCE_OPTIONS[number]

const form = ref({
  attack_type: 'brute_force',
  confidence: 0.92,
  source_ip: '198.51.100.42',
  sources: ['ML', 'Suricata'] as Source[],
  fused_confidence: 0.95,
  geoip_country: '',
  is_repeat_offender: false,
})

const submitting = ref(false)
const result = ref<DryRunResponse | null>(null)
const lastError = ref<string | null>(null)

watch(() => props.isOpen, (open) => {
  if (open) {
    result.value = null
    lastError.value = null
  }
})

function toggleSource(s: Source) {
  const idx = form.value.sources.indexOf(s)
  if (idx >= 0) form.value.sources.splice(idx, 1)
  else form.value.sources.push(s)
}

const activeSourceCount = computed(() => Math.max(1, form.value.sources.length))

async function submit() {
  if (!form.value.attack_type.trim() || !form.value.source_ip.trim()) return
  submitting.value = true
  lastError.value = null
  try {
    const body = {
      attack_type: form.value.attack_type.trim(),
      confidence: form.value.confidence,
      source_ip: form.value.source_ip.trim(),
      sources: form.value.sources,
      active_source_count: activeSourceCount.value,
      fused_confidence: form.value.fused_confidence,
      geoip_country: form.value.geoip_country.trim() || undefined,
      is_repeat_offender: form.value.is_repeat_offender,
    }
    result.value = await post<DryRunResponse>(urls.soar.dryRun, body)
  } catch (err) {
    lastError.value = err instanceof Error ? err.message : String(err)
  } finally {
    submitting.value = false
  }
}

const sortedResults = computed(() => {
  if (!result.value) return []
  // Would-fire on top, then trigger-matches but not firing, then unrelated.
  return [...result.value.results].sort((a, b) => {
    const score = (m: DryRunMatch) =>
      (m.would_fire ? 0 : 100) + (m.trigger_matches ? 0 : 10) + (m.enabled ? 0 : 1)
    return score(a) - score(b)
  })
})
</script>

<template>
  <Dialog :is-open="isOpen" :title="t('dry_run.title')" size="lg" @close="emit('close')">
    <div class="space-y-4 overflow-y-auto pr-1">
      <p class="text-xs text-slate-500 dark:text-slate-400">{{ t('dry_run.intro') }}</p>

      <!-- Form -->
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1.5">{{ t('dry_run.attack_type') }}</label>
          <input
            type="text"
            v-model="form.attack_type"
            class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="brute_force"
          />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1.5">{{ t('dry_run.source_ip') }}</label>
          <input
            type="text"
            v-model="form.source_ip"
            class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="203.0.113.10"
          />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1.5">{{ t('dry_run.confidence') }}</label>
          <input
            type="number"
            v-model.number="form.confidence"
            min="0" max="1" step="0.01"
            class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1.5">{{ t('dry_run.fused_confidence') }}</label>
          <input
            type="number"
            v-model.number="form.fused_confidence"
            min="0" max="1" step="0.01"
            class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div class="col-span-2">
          <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1.5">{{ t('dry_run.sources') }}</label>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="src in SOURCE_OPTIONS"
              :key="src"
              type="button"
              @click="toggleSource(src)"
              :class="[
                'px-3 py-1.5 text-xs font-medium rounded border transition-colors',
                form.sources.includes(src)
                  ? 'bg-blue-500 border-blue-500 text-white'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-blue-400',
              ]"
            >
              {{ src }}
            </button>
          </div>
          <p class="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
            {{ t('dry_run.active_count', { n: activeSourceCount }) }}
          </p>
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1.5">{{ t('dry_run.geoip_country') }}</label>
          <input
            type="text"
            v-model="form.geoip_country"
            maxlength="2"
            class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono uppercase text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="CN"
          />
        </div>
        <div class="flex items-end">
          <label class="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" v-model="form.is_repeat_offender" class="rounded text-blue-500 focus:ring-blue-500" />
            <span class="text-xs text-slate-700 dark:text-slate-300">{{ t('dry_run.is_repeat_offender') }}</span>
          </label>
        </div>
      </div>

      <button
        @click="submit"
        :disabled="submitting"
        class="w-full px-4 py-2 text-sm font-medium rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
      >
        <font-awesome-icon
          :icon="submitting ? 'fa-solid fa-spinner' : 'fa-solid fa-vial'"
          :class="['text-xs', submitting && 'animate-spin']"
        />
        {{ submitting ? t('dry_run.running') : t('dry_run.run') }}
      </button>

      <div v-if="lastError" class="text-xs text-red-500 font-mono">{{ lastError }}</div>

      <!-- Results -->
      <div v-if="result" class="pt-3 border-t border-slate-200 dark:border-slate-800/50 space-y-3">
        <div class="flex items-center gap-3 text-xs">
          <span class="text-[10px] uppercase tracking-wider text-slate-400 dark:text-slate-600">{{ t('dry_run.summary') }}</span>
          <span class="px-2 py-0.5 rounded-full font-medium bg-emerald-500/15 text-emerald-500">
            {{ t('dry_run.would_fire_count', { n: result.match_count }) }}
          </span>
          <span class="px-2 py-0.5 rounded-full font-medium bg-slate-500/15 text-slate-500">
            {{ t('dry_run.evaluated_count', { n: result.playbooks_evaluated }) }}
          </span>
        </div>

        <div v-if="sortedResults.length === 0" class="text-center text-xs text-slate-500 py-3">
          {{ t('dry_run.no_playbooks') }}
        </div>

        <div v-else class="space-y-2">
          <div
            v-for="match in sortedResults"
            :key="match.playbook_id"
            :class="[
              'rounded-md p-3 border',
              match.would_fire
                ? 'border-emerald-500/30 bg-emerald-500/5'
                : match.trigger_matches
                  ? 'border-amber-500/20 bg-amber-500/5'
                  : 'border-slate-200 dark:border-slate-700/60 bg-slate-50/30 dark:bg-slate-800/30',
            ]"
          >
            <div class="flex items-center justify-between mb-2 flex-wrap gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <font-awesome-icon
                  :icon="match.would_fire ? 'fa-solid fa-circle-check' : match.trigger_matches ? 'fa-solid fa-circle-pause' : 'fa-regular fa-circle'"
                  :class="match.would_fire ? 'text-emerald-500' : match.trigger_matches ? 'text-amber-500' : 'text-slate-400'"
                />
                <span class="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">{{ match.playbook_name }}</span>
                <span v-if="!match.enabled" class="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/60 dark:bg-slate-700 text-slate-500">{{ t('dry_run.disabled') }}</span>
                <span v-if="match.has_frequency_condition" class="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">{{ t('dry_run.has_frequency') }}</span>
              </div>
              <span class="text-[10px] font-mono text-slate-400 dark:text-slate-500">
                trigger: {{ match.trigger_event }} {{ match.trigger_matches ? '✓' : '✗' }}
              </span>
            </div>

            <div v-if="match.conditions.length > 0" class="space-y-1">
              <div
                v-for="(cond, idx) in match.conditions"
                :key="idx"
                class="flex items-start gap-2 text-[11px]"
              >
                <font-awesome-icon
                  :icon="cond.met ? 'fa-solid fa-check' : 'fa-solid fa-xmark'"
                  :class="cond.met ? 'text-emerald-500' : 'text-red-500'"
                  class="mt-0.5 flex-shrink-0"
                />
                <div class="min-w-0 flex-1">
                  <span class="font-mono text-slate-700 dark:text-slate-300">
                    {{ cond.condition_type }} {{ cond.operator }} {{ cond.value }}<span v-if="cond.value2">/{{ cond.value2 }}</span>
                  </span>
                  <p v-if="cond.note" class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{{ cond.note }}</p>
                </div>
              </div>
            </div>

            <div v-if="match.actions.length > 0" class="mt-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/40">
              <p class="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-0.5">{{ t('dry_run.actions') }}</p>
              <div class="flex flex-wrap gap-1.5">
                <span
                  v-for="action in match.actions"
                  :key="action.action_order"
                  class="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-200/60 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                >
                  {{ action.action_type }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="flex justify-end pt-2">
        <button
          @click="emit('close')"
          class="px-4 py-2 text-sm font-medium rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
        >
          {{ t('common.close') }}
        </button>
      </div>
    </div>
  </Dialog>
</template>
