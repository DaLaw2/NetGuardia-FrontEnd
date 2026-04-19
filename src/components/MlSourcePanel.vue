<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { urls } from '@/config'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import ModelUploadDialog from '@/components/ModelUploadDialog.vue'

interface ModelInfo {
  name: string
  adapter_kind: string
  loaded_at_secs: number
  features_count: number
  qps_recent: number
}

type ModelStatus =
  | { state: 'dormant' }
  | { state: 'active'; info: ModelInfo }
  | { state: 'error'; msg: string; since_secs: number; last_attempted_path?: string }

interface ModelEnvelope {
  label: 'active' | 'dormant' | 'error'
  status: ModelStatus
}

const { t } = useI18n()
const authStore = useAuthStore()
const toast = useToastStore()
const { get, del } = useApi()

const data = ref<ModelEnvelope | null>(null)
const isLoading = ref(true)
const reverting = ref(false)

const confirmRevert = ref(false)
const uploadOpen = ref(false)

let timer: ReturnType<typeof setInterval> | null = null

async function refresh() {
  try {
    const env = await get<ModelEnvelope>(urls.ml.modelsCurrent)
    data.value = env
  } catch {
    /* ignore — keep last */
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  refresh()
  timer = setInterval(refresh, 5000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})

const isAdmin = computed(() => authStore.hasPermission('users', 'admin'))

const labelTone = computed(() => {
  if (!data.value) return { ring: 'bg-slate-500', text: 'text-slate-500' }
  switch (data.value.label) {
    case 'active':
      return { ring: 'bg-emerald-500', text: 'text-emerald-500' }
    case 'dormant':
      return { ring: 'bg-slate-400', text: 'text-slate-400' }
    case 'error':
      return { ring: 'bg-red-500', text: 'text-red-500' }
  }
})

function formatLoadedAt(secs: number) {
  if (!secs) return '—'
  return new Date(secs * 1000).toLocaleString()
}

async function doRevert() {
  reverting.value = true
  try {
    const res = await del<{ already_dormant: boolean }>(urls.ml.modelsCurrent)
    if (res?.already_dormant) {
      toast.success(t('ml_source.already_dormant'))
    } else {
      toast.success(t('ml_source.reverted'))
    }
    confirmRevert.value = false
    await refresh()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : t('ml_source.revert_failed'))
  } finally {
    reverting.value = false
  }
}

function onUploadSuccess() {
  uploadOpen.value = false
  toast.success(t('ml_source.upload_succeeded'))
  refresh()
}
</script>

<template>
  <div class="ng-card p-4">
    <!-- Header -->
    <div class="flex items-center justify-between mb-4 flex-wrap gap-2">
      <div class="flex items-center gap-2">
        <font-awesome-icon icon="fa-solid fa-microchip" class="text-xs text-blue-500" />
        <h2 class="text-[13px] font-semibold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
          {{ t('ml_source.title') }}
        </h2>
      </div>
      <div v-if="isAdmin" class="flex items-center gap-2">
        <button
          @click="uploadOpen = true"
          class="px-3 py-1.5 text-xs font-medium rounded bg-blue-500 text-white hover:bg-blue-600 transition-colors flex items-center gap-1.5"
        >
          <font-awesome-icon icon="fa-solid fa-cloud-arrow-up" class="text-[10px]" />
          {{ t('ml_source.upload_model') }}
        </button>
        <button
          v-if="data?.label === 'active'"
          @click="confirmRevert = true"
          class="px-3 py-1.5 text-xs font-medium rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 transition-colors flex items-center gap-1.5"
        >
          <font-awesome-icon icon="fa-solid fa-power-off" class="text-[10px]" />
          {{ t('ml_source.revert_dormant') }}
        </button>
      </div>
    </div>

    <!-- Loading -->
    <div v-if="isLoading" class="space-y-2">
      <div class="ng-skeleton h-4 w-32" />
      <div class="ng-skeleton h-12 w-full" />
    </div>

    <!-- Active -->
    <div v-else-if="data?.status.state === 'active'" class="space-y-3">
      <div class="flex items-center gap-2">
        <span class="relative flex w-2 h-2">
          <span class="animate-ping absolute inline-flex h-full w-full rounded-full opacity-60" :class="labelTone.ring" />
          <span class="relative inline-flex rounded-full h-2 w-2" :class="labelTone.ring" />
        </span>
        <span class="text-sm font-semibold uppercase tracking-wider" :class="labelTone.text">{{ t('ml_source.state_active') }}</span>
      </div>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <div class="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider">{{ t('ml_source.model_name') }}</div>
          <div class="ng-data text-sm font-semibold text-slate-800 dark:text-slate-200 truncate" :title="data.status.info.name">{{ data.status.info.name }}</div>
        </div>
        <div>
          <div class="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider">{{ t('ml_source.adapter_kind') }}</div>
          <div class="ng-data text-sm font-semibold text-slate-800 dark:text-slate-200">{{ data.status.info.adapter_kind }}</div>
        </div>
        <div>
          <div class="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider">{{ t('ml_source.features') }}</div>
          <div class="ng-data text-sm font-semibold text-slate-800 dark:text-slate-200">{{ data.status.info.features_count }}</div>
        </div>
        <div>
          <div class="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider">{{ t('ml_source.qps') }}</div>
          <div class="ng-data text-sm font-semibold text-blue-500">{{ data.status.info.qps_recent.toFixed(2) }}</div>
        </div>
      </div>
      <div class="text-[10px] text-slate-400 dark:text-slate-500">
        {{ t('ml_source.loaded_at', { ts: formatLoadedAt(data.status.info.loaded_at_secs) }) }}
      </div>
    </div>

    <!-- Dormant -->
    <div v-else-if="data?.status.state === 'dormant'" class="space-y-2">
      <div class="flex items-center gap-2">
        <span class="w-2 h-2 rounded-full" :class="labelTone.ring" />
        <span class="text-sm font-semibold uppercase tracking-wider" :class="labelTone.text">{{ t('ml_source.state_dormant') }}</span>
      </div>
      <p class="text-xs text-slate-500 dark:text-slate-400">{{ t('ml_source.dormant_desc') }}</p>
    </div>

    <!-- Error -->
    <div v-else-if="data?.status.state === 'error'" class="space-y-2">
      <div class="flex items-center gap-2">
        <span class="w-2 h-2 rounded-full" :class="labelTone.ring" />
        <span class="text-sm font-semibold uppercase tracking-wider" :class="labelTone.text">{{ t('ml_source.state_error') }}</span>
      </div>
      <div class="rounded-md border border-red-500/20 bg-red-500/5 p-3 space-y-1">
        <p class="text-xs font-mono text-red-500 break-words">{{ data.status.msg }}</p>
        <p v-if="data.status.last_attempted_path" class="text-[10px] text-slate-500 dark:text-slate-400 font-mono truncate">
          {{ data.status.last_attempted_path }}
        </p>
        <p class="text-[10px] text-slate-400 dark:text-slate-500">
          {{ t('ml_source.error_since', { ts: formatLoadedAt(data.status.since_secs) }) }}
        </p>
      </div>
    </div>

    <ConfirmDialog
      :is-open="confirmRevert"
      :title="t('ml_source.revert_confirm_title')"
      :message="t('ml_source.revert_confirm_message')"
      variant="warning"
      :loading="reverting"
      @close="confirmRevert = false"
      @confirm="doRevert"
    />

    <ModelUploadDialog
      :is-open="uploadOpen"
      @close="uploadOpen = false"
      @uploaded="onUploadSuccess"
    />
  </div>
</template>
