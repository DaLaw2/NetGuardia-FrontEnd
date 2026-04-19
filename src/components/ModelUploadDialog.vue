<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import Dialog from '@/components/Dialog.vue'
import FeatureRegistryDialog from '@/components/FeatureRegistryDialog.vue'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'

const { t } = useI18n()
const { postFormData } = useApi()

const props = defineProps<{ isOpen: boolean }>()
const emit = defineEmits<{
  close: []
  uploaded: [payload: UploadResponse]
}>()

interface UploadResponse {
  promoted: boolean
  staging_id: string
  manifest_bytes: number
  onnx_bytes: number
  scaler_bytes?: number
  manifest_name: string
  adapter_kind: string
  manifest_sha256: string
  onnx_sha256: string
}

const manifestFile = ref<File | null>(null)
const onnxFile = ref<File | null>(null)
const scalerFile = ref<File | null>(null)

const uploading = ref(false)
const progressLoaded = ref(0)
const progressTotal = ref(0)

const errorPayload = ref<{ status: number; message: string } | null>(null)
const successPayload = ref<UploadResponse | null>(null)

const featureBrowserOpen = ref(false)

watch(() => props.isOpen, (open) => {
  if (open) {
    manifestFile.value = null
    onnxFile.value = null
    scalerFile.value = null
    progressLoaded.value = 0
    progressTotal.value = 0
    errorPayload.value = null
    successPayload.value = null
    uploading.value = false
  }
})

function bytes(n: number | undefined): string {
  if (!n) return '—'
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`
}

const canSubmit = computed(() =>
  !uploading.value && !!manifestFile.value && !!onnxFile.value,
)

const progressPct = computed(() =>
  progressTotal.value > 0 ? Math.min(100, Math.round((progressLoaded.value / progressTotal.value) * 100)) : 0,
)

function pickFile(kind: 'manifest' | 'onnx' | 'scaler', file: File | null) {
  if (kind === 'manifest') manifestFile.value = file
  else if (kind === 'onnx') onnxFile.value = file
  else scalerFile.value = file
}

function handleDrop(e: DragEvent, kind: 'manifest' | 'onnx' | 'scaler') {
  e.preventDefault()
  const file = e.dataTransfer?.files?.[0] ?? null
  pickFile(kind, file)
}

function handleFileInput(e: Event, kind: 'manifest' | 'onnx' | 'scaler') {
  const file = (e.target as HTMLInputElement).files?.[0] ?? null
  pickFile(kind, file)
}

async function submit() {
  if (!manifestFile.value || !onnxFile.value) return
  errorPayload.value = null
  successPayload.value = null
  uploading.value = true
  progressLoaded.value = 0
  progressTotal.value = 0

  const fd = new FormData()
  fd.append('manifest', manifestFile.value, manifestFile.value.name || 'manifest.yaml')
  fd.append('onnx', onnxFile.value, onnxFile.value.name)
  if (scalerFile.value) fd.append('scaler', scalerFile.value, scalerFile.value.name)

  try {
    const res = await postFormData<UploadResponse>(
      urls.ml.modelsUpload,
      fd,
      (loaded, total) => {
        progressLoaded.value = loaded
        progressTotal.value = total
      },
    )
    successPayload.value = res
    emit('uploaded', res)
  } catch (err) {
    const e = err as Error & { status?: number }
    errorPayload.value = {
      status: e.status ?? 0,
      message: e.message || t('model_upload.unknown_error'),
    }
  } finally {
    uploading.value = false
  }
}

const errorTone = computed(() => {
  const s = errorPayload.value?.status ?? 0
  if (s === 413) return { color: 'amber', label: t('model_upload.error_too_large') }
  if (s === 422) return { color: 'red', label: t('model_upload.error_invalid') }
  if (s === 409) return { color: 'amber', label: t('model_upload.error_concurrent') }
  if (s === 403) return { color: 'red', label: t('model_upload.error_forbidden') }
  if (s >= 500) return { color: 'red', label: t('model_upload.error_server') }
  return { color: 'red', label: t('model_upload.error_generic') }
})

interface DropTarget {
  kind: 'manifest' | 'onnx' | 'scaler'
  file: File | null
  label: string
  hint: string
  accept: string
  required: boolean
}

const targets = computed<DropTarget[]>(() => [
  {
    kind: 'manifest',
    file: manifestFile.value,
    label: t('model_upload.manifest_label'),
    hint: t('model_upload.manifest_hint'),
    accept: '.yaml,.yml',
    required: true,
  },
  {
    kind: 'onnx',
    file: onnxFile.value,
    label: t('model_upload.onnx_label'),
    hint: t('model_upload.onnx_hint'),
    accept: '.onnx',
    required: true,
  },
  {
    kind: 'scaler',
    file: scalerFile.value,
    label: t('model_upload.scaler_label'),
    hint: t('model_upload.scaler_hint'),
    accept: '.json',
    required: false,
  },
])
</script>

<template>
  <Dialog :is-open="isOpen" :title="t('model_upload.title')" size="lg" @close="emit('close')">
    <div class="space-y-4 overflow-y-auto pr-1">
      <p class="text-xs text-slate-500 dark:text-slate-400">
        {{ t('model_upload.intro') }}
        <button
          type="button"
          @click="featureBrowserOpen = true"
          class="text-blue-500 hover:underline"
        >
          {{ t('model_upload.view_features') }}
        </button>
      </p>

      <!-- File slots -->
      <div class="space-y-2">
        <div
          v-for="target in targets"
          :key="target.kind"
          @dragover.prevent
          @drop="(e) => handleDrop(e, target.kind)"
          :class="[
            'rounded-lg border-2 border-dashed p-3 transition-colors',
            target.file
              ? 'border-emerald-500/40 bg-emerald-500/5'
              : 'border-slate-300/60 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500/60',
          ]"
        >
          <div class="flex items-center justify-between gap-3 flex-wrap">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <span class="text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">{{ target.label }}</span>
                <span v-if="target.required" class="text-[10px] text-red-500">*</span>
                <span v-else class="text-[10px] text-slate-400">{{ t('model_upload.optional') }}</span>
              </div>
              <div v-if="target.file" class="mt-1 flex items-center gap-2 text-xs">
                <font-awesome-icon icon="fa-solid fa-file" class="text-emerald-500 text-[10px]" />
                <span class="font-mono text-slate-700 dark:text-slate-200 truncate">{{ target.file.name }}</span>
                <span class="text-[10px] text-slate-500 dark:text-slate-400">{{ bytes(target.file.size) }}</span>
              </div>
              <p v-else class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{{ target.hint }}</p>
            </div>
            <label class="cursor-pointer px-3 py-1.5 text-xs font-medium rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 transition-colors flex-shrink-0">
              <input
                type="file"
                class="hidden"
                :accept="target.accept"
                @change="(e) => handleFileInput(e, target.kind)"
              />
              {{ target.file ? t('model_upload.replace') : t('model_upload.choose_file') }}
            </label>
            <button
              v-if="target.file"
              @click="pickFile(target.kind, null)"
              class="p-1.5 text-slate-400 hover:text-red-500 transition-colors"
              :aria-label="t('common.remove')"
            >
              <font-awesome-icon icon="fa-solid fa-xmark" class="text-xs" />
            </button>
          </div>
        </div>
      </div>

      <!-- Progress -->
      <div v-if="uploading" class="space-y-1.5">
        <div class="flex justify-between text-[10px] text-slate-500 dark:text-slate-400">
          <span>{{ t('model_upload.uploading') }}</span>
          <span class="font-mono">{{ progressPct }}%</span>
        </div>
        <div class="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
          <div class="h-full bg-blue-500 transition-all duration-200" :style="{ width: `${progressPct}%` }" />
        </div>
        <div class="text-[10px] text-slate-400 dark:text-slate-500 font-mono text-right">
          {{ bytes(progressLoaded) }} / {{ bytes(progressTotal) }}
        </div>
      </div>

      <!-- Error -->
      <div
        v-if="errorPayload"
        :class="[
          'rounded-md p-3 space-y-1 border',
          errorTone.color === 'amber'
            ? 'border-amber-500/20 bg-amber-500/5'
            : 'border-red-500/20 bg-red-500/5',
        ]"
      >
        <div class="flex items-center gap-2">
          <font-awesome-icon icon="fa-solid fa-circle-exclamation" :class="errorTone.color === 'amber' ? 'text-amber-500' : 'text-red-500'" />
          <span class="text-xs font-semibold" :class="errorTone.color === 'amber' ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'">
            {{ errorTone.label }}
            <span v-if="errorPayload.status" class="font-mono text-[10px] ml-1">HTTP {{ errorPayload.status }}</span>
          </span>
        </div>
        <p class="text-[11px] font-mono text-slate-600 dark:text-slate-300 break-words">{{ errorPayload.message }}</p>
      </div>

      <!-- Success summary -->
      <div v-if="successPayload" class="rounded-md border border-emerald-500/20 bg-emerald-500/5 p-3 space-y-1.5">
        <div class="flex items-center gap-2">
          <font-awesome-icon icon="fa-solid fa-circle-check" class="text-emerald-500" />
          <span class="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{{ t('model_upload.success_title') }}</span>
        </div>
        <dl class="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-0.5 text-[11px]">
          <dt class="text-slate-500 dark:text-slate-400">{{ t('model_upload.manifest_name') }}</dt>
          <dd class="font-mono text-slate-700 dark:text-slate-200 truncate">{{ successPayload.manifest_name }}</dd>
          <dt class="text-slate-500 dark:text-slate-400">{{ t('model_upload.adapter_kind') }}</dt>
          <dd class="font-mono text-slate-700 dark:text-slate-200">{{ successPayload.adapter_kind }}</dd>
          <dt class="text-slate-500 dark:text-slate-400">SHA-256 ONNX</dt>
          <dd class="font-mono text-slate-700 dark:text-slate-200 truncate" :title="successPayload.onnx_sha256">{{ successPayload.onnx_sha256.slice(0, 16) }}…</dd>
          <dt class="text-slate-500 dark:text-slate-400">SHA-256 manifest</dt>
          <dd class="font-mono text-slate-700 dark:text-slate-200 truncate" :title="successPayload.manifest_sha256">{{ successPayload.manifest_sha256.slice(0, 16) }}…</dd>
        </dl>
      </div>

      <!-- Footer -->
      <div class="flex justify-end gap-2 pt-2">
        <button
          @click="emit('close')"
          :disabled="uploading"
          class="px-4 py-2 text-sm font-medium rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
        >
          {{ successPayload ? t('common.done') : t('common.cancel') }}
        </button>
        <button
          v-if="!successPayload"
          @click="submit"
          :disabled="!canSubmit"
          class="px-4 py-2 text-sm font-medium rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50 transition-colors flex items-center gap-2"
        >
          <font-awesome-icon
            :icon="uploading ? 'fa-solid fa-spinner' : 'fa-solid fa-cloud-arrow-up'"
            :class="['text-xs', uploading && 'animate-spin']"
          />
          {{ uploading ? t('model_upload.uploading') : t('model_upload.promote') }}
        </button>
      </div>
    </div>
  </Dialog>

  <FeatureRegistryDialog :is-open="featureBrowserOpen" @close="featureBrowserOpen = false" />
</template>
