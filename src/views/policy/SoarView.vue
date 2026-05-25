<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useThemeStore } from '@/stores/theme'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import Dialog from '@/components/Dialog.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import Skeleton from '@/components/Skeleton.vue'
import DryRunDialog from '@/components/DryRunDialog.vue'

interface PlaybookCondition {
  id?: number
  condition_type: string
  operator: string
  value: string
  value2?: string | null
}

interface Playbook {
  id: number
  name: string
  trigger_event: string
  condition_threshold: number | null
  condition_count: number | null
  condition_window_secs: number | null
  cooldown_secs: number
  enabled: boolean
  actions: any[]
  conditions?: PlaybookCondition[]
}

interface AutoBlock {
  id: number
  ip?: string
  source_ip?: string
  playbook_name?: string
  playbook_id?: number
  expires_at: string
  created_at?: string
}

interface WhitelistEntry {
  ip: string
  note?: string
}

const { t } = useI18n()
const authStore = useAuthStore()
const themeStore = useThemeStore()
const toast = useToastStore()
const { get, post, put, del } = useApi()
const isDark = computed(() => themeStore.isDark)

const soarTab = ref<'playbooks' | 'history' | 'blocks'>('playbooks')

interface SoarExecution {
  id: number
  playbook_id: number
  source_ip: string | null
  trigger_event: string
  actions_executed: unknown
  created_at: string
}

const playbooks = ref<Playbook[]>([])
const blocks = ref<AutoBlock[]>([])
const whitelist = ref<WhitelistEntry[]>([])
const executions = ref<SoarExecution[]>([])
const isLoading = ref(true)
const newWhitelistIp = ref('')

const playbookDialogOpen = ref(false)
const editingPlaybook = ref<Playbook | null>(null)

const conditionTypeOptions = [
  { value: 'Threshold', label: 'Threshold' },
  { value: 'MultiSourceMin', label: 'Multi-Source Min' },
  { value: 'SingleSourceHigh', label: 'Single-Source High' },
  { value: 'SourceCountry', label: 'Source Country' },
  { value: 'IpPattern', label: 'IP Pattern' },
  { value: 'RepeatOffender', label: 'Repeat Offender' },
  { value: 'Frequency', label: 'Frequency' },
]

const DETECTION_SOURCES = ['ML', 'Suricata', 'Beaconing', 'Correlation'] as const

const operatorsByType: Record<string, { value: string; label: string }[]> = {
  Threshold: [
    { value: '>=', label: '>=' },
    { value: '<=', label: '<=' },
  ],
  MultiSourceMin: [
    { value: '>=', label: '>=' },
  ],
  SingleSourceHigh: [
    { value: '>=', label: '>=' },
  ],
  SourceCountry: [
    { value: 'in', label: 'in' },
    { value: 'not_in', label: 'not in' },
  ],
  IpPattern: [
    { value: 'in', label: 'in' },
    { value: 'not_in', label: 'not in' },
  ],
  RepeatOffender: [
    { value: '==', label: '==' },
  ],
  Frequency: [
    { value: '>=', label: '>=' },
  ],
}

const dryRunOpen = ref(false)

const defaultPlaybookForm = {
  name: '',
  trigger_event: 'threat_detected',
  condition_threshold: 0.85,
  cooldown_secs: 300,
  enabled: true,
  actions: [{ action_type: 'block_ip', params: { ttl_secs: 3600 } }],
  conditions: [] as PlaybookCondition[],
}
const playbookForm = ref({ ...defaultPlaybookForm, conditions: [] as PlaybookCondition[] })

const hasThresholdCondition = computed(() =>
  playbookForm.value.conditions.some(c => c.condition_type === 'Threshold')
)

function addCondition() {
  playbookForm.value.conditions.push({
    condition_type: 'Threshold',
    operator: '>=',
    value: '',
    value2: null,
  })
}

function removeCondition(index: number) {
  playbookForm.value.conditions.splice(index, 1)
}

function onConditionTypeChange(index: number) {
  const cond = playbookForm.value.conditions[index]
  const ops = operatorsByType[cond.condition_type]
  if (ops && ops.length > 0) {
    cond.operator = ops[0].value
  }
  cond.value = ''
  if (cond.condition_type === 'Frequency') cond.value2 = ''
  else if (cond.condition_type === 'SingleSourceHigh') cond.value2 = '0.95'
  else cond.value2 = null
}

async function togglePlaybook(pb: Playbook) {
  const next = !pb.enabled
  pb.enabled = next
  try {
    await post(urls.soar.playbookToggle(pb.id), { enabled: next })
    toast.success(next ? t('soar.toggle_enabled', { name: pb.name }) : t('soar.toggle_disabled', { name: pb.name }))
  } catch {
    pb.enabled = !next
    toast.error(t('soar.toggle_failed'))
  }
}

const confirmDelete = ref<{ open: boolean; playbook: Playbook | null }>({ open: false, playbook: null })
const confirmUnblock = ref<{ open: boolean; block: AutoBlock | null }>({ open: false, block: null })

const now = ref(Date.now())
let countdownTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  loadData()
  countdownTimer = setInterval(() => { now.value = Date.now() }, 1000)
})

onUnmounted(() => {
  if (countdownTimer) clearInterval(countdownTimer)
})

function formatCountdown(expiresAt: string): string {
  const expiresMs = new Date(expiresAt).getTime()
  const diff = Math.max(0, expiresMs - now.value)
  const totalSecs = Math.floor(diff / 1000)
  const hours = Math.floor(totalSecs / 3600)
  const minutes = Math.floor((totalSecs % 3600) / 60)
  const seconds = totalSecs % 60

  if (diff <= 0) return 'Expired'
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`
  if (minutes > 0) return `${minutes}m ${seconds}s`
  return `${seconds}s`
}

function isExpired(expiresAt: string): boolean {
  return new Date(expiresAt).getTime() <= now.value
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleString()
}

function formatActions(actions: unknown): string {
  if (Array.isArray(actions)) return actions.map((a: { action?: string; action_type?: string }) => a.action || a.action_type || '?').join(', ')
  if (typeof actions === 'string') return actions
  return JSON.stringify(actions)
}

async function loadData() {
  isLoading.value = true
  try {
    const [pb, bl, wl, ex] = await Promise.all([
      get<Playbook[]>(urls.soar.playbooks).catch(() => []),
      get<AutoBlock[]>(urls.soar.blocks).catch(() => []),
      get<WhitelistEntry[]>(urls.soar.whitelist).catch(() => []),
      get<SoarExecution[]>(urls.soar.executions).catch(() => []),
    ])
    playbooks.value = pb as Playbook[]
    blocks.value = bl as AutoBlock[]
    whitelist.value = wl as WhitelistEntry[]
    executions.value = ex as SoarExecution[]
  } catch (err) {
    console.error('Failed to load SOAR data:', err)
    toast.error(t('soar.load_failed'))
  } finally {
    isLoading.value = false
  }
}

async function handleUnblock(id: number) {
  try {
    await post(urls.soar.unblock(id), {})
    toast.success(t('soar.unblocked'))
    blocks.value = blocks.value.filter(b => b.id !== id)
    confirmUnblock.value = { open: false, block: null }
  } catch {
    toast.error(t('soar.unblock_failed'))
  }
}

async function handleAddWhitelist() {
  const ip = newWhitelistIp.value.trim()
  if (!ip) return
  try {
    await post(urls.soar.whitelist, { ip })
    toast.success(t('soar.whitelist_added', { ip }))
    newWhitelistIp.value = ''
    whitelist.value = [...whitelist.value, { ip }]
  } catch {
    toast.error(t('soar.whitelist_add_failed'))
  }
}

async function handleRemoveWhitelist(ip: string) {
  try {
    await del(urls.soar.whitelistEntry(ip))
    toast.success(t('soar.whitelist_removed', { ip }))
    whitelist.value = whitelist.value.filter(w => w.ip !== ip)
  } catch {
    toast.error(t('soar.whitelist_remove_failed'))
  }
}

function openCreatePlaybook() {
  editingPlaybook.value = null
  playbookForm.value = { ...defaultPlaybookForm, conditions: [] }
  playbookDialogOpen.value = true
}

function openEditPlaybook(pb: Playbook) {
  editingPlaybook.value = pb
  playbookForm.value = {
    name: pb.name,
    trigger_event: pb.trigger_event,
    condition_threshold: pb.condition_threshold ?? 0.85,
    cooldown_secs: pb.cooldown_secs,
    enabled: pb.enabled,
    actions: pb.actions?.length ? pb.actions : [{ action_type: 'block_ip', params: { ttl_secs: 3600 } }],
    conditions: pb.conditions?.map(c => ({ ...c })) ?? [],
  }
  playbookDialogOpen.value = true
}

async function handleSavePlaybook() {
  try {
    if (editingPlaybook.value) {
      await put(urls.soar.playbook(editingPlaybook.value.id), playbookForm.value)
      toast.success(t('soar.playbook_updated', { name: playbookForm.value.name }))
    } else {
      await post(urls.soar.playbooks, playbookForm.value)
      toast.success(t('soar.playbook_added', { name: playbookForm.value.name }))
    }
    playbookDialogOpen.value = false
    playbookForm.value = { ...defaultPlaybookForm, conditions: [] }
    loadData()
  } catch {
    toast.error(editingPlaybook.value ? t('soar.playbook_update_failed') : t('soar.playbook_add_failed'))
  }
}

async function handleDeletePlaybook(pb: Playbook) {
  try {
    await del(urls.soar.playbook(pb.id))
    toast.success(t('soar.playbook_deleted', { name: pb.name }))
    confirmDelete.value = { open: false, playbook: null }
    loadData()
  } catch {
    toast.error(t('soar.playbook_delete_failed'))
  }
}

const numberInputClass = '[&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [appearance:textfield]'
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('soar.title') }}</h1>
        <p class="ng-page-subtitle">{{ t('soar.subtitle') }}</p>
      </div>
      <div class="flex items-center gap-2">
        <button
          @click="dryRunOpen = true"
          class="px-4 py-2 text-sm font-medium rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 transition-colors flex items-center gap-2"
        >
          <font-awesome-icon icon="fa-solid fa-vial" class="text-xs" />
          {{ t('dry_run.button') }}
        </button>
        <button
          v-if="authStore.hasPermission('system', 'write')"
          @click="openCreatePlaybook"
          class="ng-btn ng-btn-primary"
        >
          <font-awesome-icon icon="fa-solid fa-plus" class="text-xs" />
          {{ t('soar.add_playbook') }}
        </button>
      </div>
    </div>

    <!-- Dry-run dialog -->
    <DryRunDialog :is-open="dryRunOpen" @close="dryRunOpen = false" />

    <!-- Tabs -->
    <div :class="['flex gap-1 p-1 rounded-lg w-fit', isDark ? 'bg-slate-800/60' : 'bg-slate-100']">
      <button
        v-for="tab in [
          { id: 'playbooks', icon: 'fa-solid fa-bolt', label: t('soar.tab_playbooks') },
          { id: 'history', icon: 'fa-solid fa-clock-rotate-left', label: t('soar.tab_history') },
          { id: 'blocks', icon: 'fa-solid fa-shield-halved', label: t('soar.tab_blocks') },
        ]" :key="tab.id"
        @click="soarTab = tab.id as typeof soarTab"
        :class="[
          'px-4 py-1.5 text-sm font-medium rounded-md transition-all',
          soarTab === tab.id
            ? isDark ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' : 'bg-white text-blue-600 shadow-sm'
            : isDark ? 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200' : 'text-slate-600 hover:text-slate-800',
        ]"
      >
        <font-awesome-icon :icon="tab.icon" class="mr-1.5 text-xs" />
        {{ tab.label }}
      </button>
    </div>

    <Skeleton v-if="isLoading" type="table" :columns="6" :rows="3" />

    <div v-else class="space-y-4">
      <!-- Playbook Dialog -->
      <Dialog
        :is-open="playbookDialogOpen"
        :title="editingPlaybook ? t('soar.edit_playbook') : t('soar.new_playbook')"
        size="md"
        @close="playbookDialogOpen = false"
      >
        <div class="space-y-4">
          <div>
            <label class="block text-xs font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1.5">{{ t('soar.playbook_name') }}</label>
            <input
              type="text"
              v-model="playbookForm.name"
              class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              :placeholder="t('soar.playbook_name_placeholder')"
            />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1.5">{{ t('soar.trigger_event') }}</label>
            <select
              v-model="playbookForm.trigger_event"
              class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="threat_detected">threat_detected</option>
              <option value="port_scan">port_scan</option>
              <option value="brute_force">brute_force</option>
              <option value="c2_communication">c2_communication</option>
              <option value="lateral_movement">lateral_movement</option>
              <option value="bot_activity">bot_activity</option>
            </select>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div v-if="!hasThresholdCondition">
              <label class="block text-xs font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1.5">{{ t('soar.threshold') }}</label>
              <input
                type="number"
                v-model.number="playbookForm.condition_threshold"
                :class="['w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500', numberInputClass]"
                min="0"
                step="0.01"
              />
            </div>
            <div :class="hasThresholdCondition ? 'col-span-2' : ''">
              <label class="block text-xs font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1.5">{{ t('soar.cooldown') }}</label>
              <input
                type="number"
                v-model.number="playbookForm.cooldown_secs"
                :class="['w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500', numberInputClass]"
                min="60"
              />
            </div>
          </div>
          <!-- Conditions -->
          <div>
            <div class="flex items-center justify-between mb-2">
              <label class="block text-xs font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('soar.conditions') }}</label>
              <button
                type="button"
                @click="addCondition"
                class="px-2.5 py-1 text-xs font-medium rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 transition-colors flex items-center gap-1"
              >
                <font-awesome-icon icon="fa-solid fa-plus" class="text-[10px]" />
                {{ t('soar.add_condition') }}
              </button>
            </div>
            <div v-if="playbookForm.conditions.length === 0" class="text-xs text-slate-400 dark:text-slate-500 py-2">
              {{ t('soar.no_conditions') }}
            </div>
            <div v-else class="space-y-2">
              <div
                v-for="(cond, idx) in playbookForm.conditions"
                :key="idx"
                class="flex items-start gap-2 p-2.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50"
              >
                <div class="flex-1 grid grid-cols-2 gap-2">
                  <div>
                    <label class="block text-xs text-slate-400 dark:text-slate-500 mb-0.5">{{ t('soar.condition_type') }}</label>
                    <select
                      v-model="cond.condition_type"
                      @change="onConditionTypeChange(idx)"
                      class="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option v-for="opt in conditionTypeOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-xs text-slate-400 dark:text-slate-500 mb-0.5">{{ t('soar.condition_operator') }}</label>
                    <select
                      v-model="cond.operator"
                      class="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option v-for="op in operatorsByType[cond.condition_type] || []" :key="op.value" :value="op.value">{{ op.label }}</option>
                    </select>
                  </div>
                  <div :class="(cond.condition_type === 'Frequency' || cond.condition_type === 'SingleSourceHigh') ? '' : 'col-span-2'">
                    <label class="block text-xs text-slate-400 dark:text-slate-500 mb-0.5">
                      {{ cond.condition_type === 'SingleSourceHigh' ? t('soar.condition_target_source') : t('soar.condition_value') }}
                    </label>
                    <select
                      v-if="cond.condition_type === 'SingleSourceHigh'"
                      v-model="cond.value"
                      class="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">{{ t('soar.condition_pick_source') }}</option>
                      <option v-for="src in DETECTION_SOURCES" :key="src" :value="src">{{ src }}</option>
                    </select>
                    <input
                      v-else
                      type="text"
                      v-model="cond.value"
                      :placeholder="cond.condition_type === 'Threshold' ? '0.85' : cond.condition_type === 'MultiSourceMin' ? '2' : cond.condition_type === 'SourceCountry' ? 'CN,RU' : cond.condition_type === 'IpPattern' ? '192.168.*' : cond.condition_type === 'RepeatOffender' ? '3' : '10'"
                      class="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div v-if="cond.condition_type === 'Frequency'">
                    <label class="block text-xs text-slate-400 dark:text-slate-500 mb-0.5">{{ t('soar.condition_window') }}</label>
                    <input
                      type="text"
                      v-model="cond.value2"
                      placeholder="60"
                      class="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div v-if="cond.condition_type === 'SingleSourceHigh'">
                    <label class="block text-xs text-slate-400 dark:text-slate-500 mb-0.5">{{ t('soar.condition_min_confidence') }}</label>
                    <input
                      type="text"
                      v-model="cond.value2"
                      placeholder="0.95"
                      class="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  @click="removeCondition(idx)"
                  class="mt-4 p-1.5 text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors flex-shrink-0"
                >
                  <font-awesome-icon icon="fa-solid fa-trash" class="text-xs" />
                </button>
              </div>
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button
              @click="playbookDialogOpen = false"
              class="px-4 py-2 text-sm font-medium rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >{{ t('common.cancel') }}</button>
            <button
              @click="handleSavePlaybook"
              :disabled="!playbookForm.name.trim()"
              class="ng-btn ng-btn-primary"
            >{{ editingPlaybook ? t('common.save') : t('common.add') }}</button>
          </div>
        </div>
      </Dialog>

      <!-- Delete Playbook Confirm -->
      <ConfirmDialog
        :is-open="confirmDelete.open"
        :title="t('soar.delete_playbook_title')"
        :message="t('soar.delete_playbook_message', { name: confirmDelete.playbook?.name ?? '' })"
        variant="danger"
        @close="confirmDelete = { open: false, playbook: null }"
        @confirm="confirmDelete.playbook && handleDeletePlaybook(confirmDelete.playbook)"
      />

      <!-- Unblock Confirm -->
      <ConfirmDialog
        :is-open="confirmUnblock.open"
        :title="t('soar.unblock_confirm_title')"
        :message="t('soar.unblock_confirm_message', { ip: confirmUnblock.block?.ip ?? '' })"
        variant="warning"
        @close="confirmUnblock = { open: false, block: null }"
        @confirm="confirmUnblock.block && handleUnblock(confirmUnblock.block.id)"
      />

      <!-- Playbooks Cards -->
      <div v-if="soarTab === 'playbooks'" class="ng-card">
        <div class="ng-card-header">
          <font-awesome-icon icon="fa-solid fa-bolt" class="text-xs text-blue-500" />
          <h2>{{ t('soar.playbooks_title') }}</h2>
          <span class="text-xs text-slate-500 dark:text-slate-400 ml-auto">
            {{ t('soar.playbooks_count', { count: playbooks.length }) }}
          </span>
        </div>
        <div v-if="playbooks.length === 0" class="px-4 py-8 text-center">
          <p class="text-sm text-slate-500 dark:text-slate-400">{{ t('soar.no_playbooks') }}</p>
          <p class="text-xs text-slate-400 dark:text-slate-500 mt-1">{{ t('soar.no_playbooks_desc') }}</p>
        </div>
        <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-3 p-4">
          <div
            v-for="pb in playbooks"
            :key="pb.id"
            class="rounded-md border border-slate-200 dark:border-slate-700 p-4 hover:border-blue-300 dark:hover:border-blue-600 transition-colors"
          >
            <div class="flex items-start justify-between mb-3">
              <div class="flex items-center gap-2">
                <span :class="['w-2 h-2 rounded-full flex-shrink-0', pb.enabled ? 'bg-emerald-500' : 'bg-slate-400']" />
                <h3 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ pb.name }}</h3>
              </div>
              <button
                v-if="authStore.hasPermission('system', 'write')"
                @click.stop="togglePlaybook(pb)"
                :class="['ng-badge transition-colors cursor-pointer', pb.enabled ? 'ng-badge-green hover:bg-emerald-500/25' : 'ng-badge-slate hover:bg-slate-500/25']"
                :title="pb.enabled ? t('soar.click_to_disable') : t('soar.click_to_enable')"
              >
                {{ pb.enabled ? t('soar.enabled') : t('soar.disabled') }}
              </button>
              <span
                v-else
                :class="['ng-badge', pb.enabled ? 'ng-badge-green' : 'ng-badge-slate']"
              >
                {{ pb.enabled ? t('soar.enabled') : t('soar.disabled') }}
              </span>
            </div>
            <div class="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
              <div class="flex justify-between">
                <span>{{ t('soar.col_trigger') }}</span>
                <span class="font-mono text-slate-600 dark:text-slate-300">{{ pb.trigger_event }}</span>
              </div>
              <div class="flex justify-between">
                <span>{{ t('soar.col_threshold') }}</span>
                <span class="font-mono text-slate-600 dark:text-slate-300">{{ pb.condition_threshold ?? '\u2014' }}</span>
              </div>
              <div class="flex justify-between">
                <span>{{ t('soar.col_cooldown') }}</span>
                <span class="font-mono text-slate-600 dark:text-slate-300">{{ pb.cooldown_secs }}s</span>
              </div>
              <div v-if="pb.conditions && pb.conditions.length > 0" class="flex justify-between">
                <span>{{ t('soar.conditions') }}</span>
                <span class="font-mono text-slate-600 dark:text-slate-300">{{ pb.conditions.length }} ({{ pb.conditions.map(c => c.condition_type).join(', ') }})</span>
              </div>
              <div class="flex justify-between">
                <span>{{ t('soar.col_actions') }}</span>
                <span class="font-mono text-slate-600 dark:text-slate-300">{{ pb.actions?.length || 0 }} {{ t('soar.actions_unit') }}</span>
              </div>
            </div>
            <div v-if="authStore.hasPermission('system', 'write')" class="flex items-center gap-2 mt-3 pt-3 border-t border-slate-200/50 dark:border-slate-700/50">
              <button
                @click="openEditPlaybook(pb)"
                class="flex-1 px-3 py-1.5 text-xs font-medium rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 transition-colors flex items-center justify-center gap-1.5"
              >
                <font-awesome-icon icon="fa-solid fa-pen" class="text-[10px]" />
                {{ t('common.edit') }}
              </button>
              <button
                @click="confirmDelete = { open: true, playbook: pb }"
                class="flex-1 px-3 py-1.5 text-xs font-medium rounded bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 transition-colors flex items-center justify-center gap-1.5"
              >
                <font-awesome-icon icon="fa-solid fa-trash" class="text-[10px]" />
                {{ t('common.delete') }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Execution History -->
      <div v-if="soarTab === 'history'" class="ng-card">
        <div class="ng-card-header">
          <font-awesome-icon icon="fa-solid fa-clock-rotate-left" class="text-xs text-amber-500" />
          <div>
            <h2>{{ t('soar.execution_history') }}</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {{ t('soar.execution_count', { count: executions.length }) }}
            </p>
          </div>
        </div>
        <div v-if="executions.length === 0" class="px-4 py-8 text-center">
          <p class="text-sm text-slate-500 dark:text-slate-400">{{ t('soar.no_executions') }}</p>
          <p class="text-xs text-slate-400 dark:text-slate-500 mt-1">{{ t('soar.no_executions_desc') }}</p>
        </div>
        <div v-else class="overflow-x-auto max-h-[calc(100vh-16rem)] overflow-y-auto">
          <table class="ng-table">
            <thead class="sticky top-0 z-10 bg-white dark:bg-[#111827]">
              <tr>
                <th>IP</th>
                <th>{{ t('soar.trigger_event') }}</th>
                <th>{{ t('soar.actions_executed') }}</th>
                <th>{{ t('soar.executed_at') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="exec in executions" :key="exec.id">
                <td class="font-mono text-slate-800 dark:text-slate-200">{{ exec.source_ip || '-' }}</td>
                <td class="text-slate-600 dark:text-slate-400">{{ exec.trigger_event }}</td>
                <td class="text-slate-600 dark:text-slate-400 text-xs">{{ formatActions(exec.actions_executed) }}</td>
                <td class="text-slate-500 dark:text-slate-400 text-xs">{{ formatDate(exec.created_at) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Whitelist Management -->
      <div v-if="soarTab === 'blocks'" class="ng-card">
        <div class="ng-card-header">
          <div>
            <h2>{{ t('soar.whitelist_title') }}</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{{ t('soar.whitelist_desc') }}</p>
          </div>
        </div>
        <div v-if="authStore.hasPermission('system', 'write')" class="ng-card-header">
          <input
            type="text"
            v-model="newWhitelistIp"
            @keydown.enter="handleAddWhitelist"
            :placeholder="t('soar.whitelist_placeholder')"
            class="flex-1 ng-input font-mono"
          />
          <button
            @click="handleAddWhitelist"
            :disabled="!newWhitelistIp.trim()"
            class="ng-btn ng-btn-primary"
          >{{ t('common.add') }}</button>
        </div>
        <div v-if="whitelist.length === 0" class="px-4 py-6 text-center">
          <p class="text-sm text-slate-500 dark:text-slate-400">{{ t('soar.no_whitelist') }}</p>
        </div>
        <div v-else class="divide-y divide-slate-200 dark:divide-slate-700">
          <div v-for="entry in whitelist" :key="entry.ip" class="px-4 py-2 flex items-center justify-between hover:bg-blue-500/5">
            <span class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ entry.ip }}</span>
            <button
              v-if="authStore.hasPermission('system', 'write')"
              @click="handleRemoveWhitelist(entry.ip)"
              class="p-1.5 text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"
            >
              <font-awesome-icon icon="fa-solid fa-trash" class="text-xs" />
            </button>
          </div>
        </div>
      </div>

      <!-- Active Blocks -->
      <div v-if="soarTab === 'blocks'" class="ng-card">
        <div class="ng-card-header">
          <font-awesome-icon icon="fa-solid fa-shield-halved" class="text-xs text-amber-500" />
          <div>
            <h2>{{ t('soar.active_blocks') }}</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {{ t('soar.active_blocks_count', { count: blocks.length }) }}
            </p>
          </div>
        </div>
        <div v-if="blocks.length === 0" class="px-4 py-8 text-center">
          <p class="text-sm text-slate-500 dark:text-slate-400">{{ t('soar.no_blocks') }}</p>
          <p class="text-xs text-slate-400 dark:text-slate-500 mt-1">{{ t('soar.no_blocks_desc') }}</p>
        </div>
        <div v-else class="divide-y divide-slate-200 dark:divide-slate-700">
          <div v-for="block in blocks" :key="block.id" class="px-4 py-3 flex items-center justify-between hover:bg-blue-500/5 transition-colors">
            <div class="flex items-center gap-4 min-w-0">
              <div class="flex flex-col">
                <span class="font-mono text-sm font-medium text-slate-800 dark:text-slate-200">{{ block.source_ip || block.ip }}</span>
                <span class="text-xs text-slate-400 dark:text-slate-500">{{ block.playbook_name || (block.playbook_id != null ? `Playbook #${block.playbook_id}` : '') }}</span>
              </div>
            </div>
            <div class="flex items-center gap-3">
              <div class="flex items-center gap-1.5 text-xs">
                <font-awesome-icon icon="fa-solid fa-clock" class="text-xs text-slate-400" />
                <span :class="['font-mono text-xs', isExpired(block.expires_at) ? 'text-slate-400 dark:text-slate-500' : 'text-amber-600 dark:text-amber-600 dark:text-amber-400']">
                  {{ formatCountdown(block.expires_at) }}
                </span>
              </div>
              <button
                v-if="authStore.hasPermission('system', 'write')"
                @click="confirmUnblock = { open: true, block }"
                class="px-3 py-1 text-xs font-medium rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 transition-colors flex items-center gap-1.5"
              >
                <font-awesome-icon icon="fa-solid fa-lock-open" class="text-[10px]" />
                {{ t('soar.unblock') }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
