<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import Dialog from '@/components/Dialog.vue'
import FeatureRegistryDialog from '@/components/FeatureRegistryDialog.vue'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'

const { t } = useI18n()
const { get, postFormData } = useApi()

const props = defineProps<{ isOpen: boolean }>()
const emit = defineEmits<{
  close: []
  uploaded: [payload: UploadResponse]
}>()

interface ArtifactDigest {
  file: string
  kind: string
  sha256: string
}

interface ArtifactSummary {
  bundle_bytes: number
  manifest_bytes: number
  onnx_bytes: number
  scaler_bytes?: number
  manifest_name?: string
  adapter_kind?: string
  manifest_sha256?: string
  artifacts?: ArtifactDigest[]
}

interface ValidationDiagnostic {
  severity: 'error' | 'warning' | 'info'
  code: string
  path: string
  message: string
  hint: string
}

interface ValidationResponse {
  valid: boolean
  staging_id: string
  artifact_summary: ArtifactSummary
  diagnostics: ValidationDiagnostic[]
}

interface UploadResponse {
  promoted: boolean
  staging_id: string
  bundle_bytes: number
  manifest_bytes: number
  onnx_bytes: number
  scaler_bytes?: number
  manifest_name: string
  adapter_kind: string
  manifest_sha256: string
  artifacts?: ArtifactDigest[]
}

interface ApiErrorBody {
  code?: string
  category?: string
  message?: string
  hint?: string
  error?: string
}

interface SchemaResponse {
  manifest_version: number
  runtime_adapters?: string[]
  required_manifest_sections?: string[]
}

const bundleFile = ref<File | null>(null)

const validating = ref(false)
const promoting = ref(false)
const progressLoaded = ref(0)
const progressTotal = ref(0)

const errorPayload = ref<{ status: number; message: string; code?: string; hint?: string } | null>(null)
const validationPayload = ref<ValidationResponse | null>(null)
const successPayload = ref<UploadResponse | null>(null)
const schemaPayload = ref<SchemaResponse | null>(null)

const featureBrowserOpen = ref(false)

watch(() => props.isOpen, (open) => {
  if (open) {
    resetDialog()
    loadSchema()
  } else {
    featureBrowserOpen.value = false
  }
})

function resetDialog() {
  bundleFile.value = null
  progressLoaded.value = 0
  progressTotal.value = 0
  errorPayload.value = null
  validationPayload.value = null
  successPayload.value = null
  validating.value = false
  promoting.value = false
}

function resetResultState() {
  progressLoaded.value = 0
  progressTotal.value = 0
  errorPayload.value = null
  validationPayload.value = null
  successPayload.value = null
}

function closeDialog(force: boolean) {
  if (busy.value && !force) return
  featureBrowserOpen.value = false
  emit('close')
}

function requestClose() {
  closeDialog(false)
}

function bytes(n: number | undefined): string {
  if (!n) return '—'
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`
}

const busy = computed(() => validating.value || promoting.value)
const canValidate = computed(() => !busy.value && !!bundleFile.value && !successPayload.value)
const canPromote = computed(() => !busy.value && !!bundleFile.value && validationPayload.value?.valid === true && !successPayload.value)

const progressPct = computed(() =>
  progressTotal.value > 0 ? Math.min(100, Math.round((progressLoaded.value / progressTotal.value) * 100)) : 0,
)

const progressLabel = computed(() => {
  if (validating.value) return t('model_upload.validating')
  if (promoting.value) return t('model_upload.uploading')
  return t('model_upload.uploading')
})

function pickFile(file: File | null) {
  bundleFile.value = file
  resetResultState()
}

function handleDrop(e: DragEvent) {
  e.preventDefault()
  const file = e.dataTransfer?.files?.[0] ?? null
  pickFile(file)
}

function handleFileInput(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0] ?? null
  pickFile(file)
}

function buildFormData(): FormData | null {
  if (!bundleFile.value) return null
  const fd = new FormData()
  fd.append('bundle', bundleFile.value, bundleFile.value.name || 'model_bundle.zip')
  return fd
}

async function loadSchema() {
  try {
    schemaPayload.value = await get<SchemaResponse>(urls.byo.schema)
  } catch {
    schemaPayload.value = null
  }
}

function setError(err: unknown) {
  const e = err as Error & { status?: number; body?: ApiErrorBody }
  errorPayload.value = {
    status: e.status ?? 0,
    message: e.body?.message || e.body?.error || e.message || t('model_upload.unknown_error'),
    code: e.body?.code,
    hint: e.body?.hint,
  }
}

async function validateBundle() {
  const fd = buildFormData()
  if (!fd) return
  errorPayload.value = null
  validationPayload.value = null
  successPayload.value = null
  validating.value = true
  progressLoaded.value = 0
  progressTotal.value = 0

  try {
    validationPayload.value = await postFormData<ValidationResponse>(
      urls.byo.validate,
      fd,
      (loaded, total) => {
        progressLoaded.value = loaded
        progressTotal.value = total
      },
    )
  } catch (err) {
    setError(err)
  } finally {
    validating.value = false
  }
}

async function promoteBundle() {
  const fd = buildFormData()
  if (!fd) return
  errorPayload.value = null
  successPayload.value = null
  promoting.value = true
  progressLoaded.value = 0
  progressTotal.value = 0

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
    closeDialog(true)
  } catch (err) {
    setError(err)
  } finally {
    promoting.value = false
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

function diagnosticTone(severity: ValidationDiagnostic['severity']) {
  if (severity === 'info') return 'border-emerald-500/20 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400'
  if (severity === 'warning') return 'border-amber-500/20 bg-amber-500/5 text-amber-600 dark:text-amber-400'
  return 'border-red-500/20 bg-red-500/5 text-red-600 dark:text-red-400'
}

interface DropTarget {
  file: File | null
  label: string
  hint: string
  accept: string
}

const target = computed<DropTarget>(() => ({
  file: bundleFile.value,
  label: t('model_upload.bundle_label'),
  hint: t('model_upload.bundle_hint'),
  accept: '.zip',
}))

const schemaRuntime = computed(() => schemaPayload.value?.runtime_adapters?.join(', ') || '—')
const schemaSections = computed(() => schemaPayload.value?.required_manifest_sections?.join(', ') || '—')
</script>

<template>
  <Dialog :is-open="isOpen" :title="t('model_upload.title')" size="lg" @close="requestClose">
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

      <div v-if="schemaPayload" class="rounded-md border border-slate-200 dark:border-slate-700 p-3">
        <dl class="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1 text-xs">
          <dt class="text-slate-500 dark:text-slate-400">{{ t('model_upload.manifest_version') }}</dt>
          <dd class="font-mono text-slate-700 dark:text-slate-200">v{{ schemaPayload.manifest_version }}</dd>
          <dt class="text-slate-500 dark:text-slate-400">{{ t('model_upload.runtime_adapter') }}</dt>
          <dd class="font-mono text-slate-700 dark:text-slate-200">{{ schemaRuntime }}</dd>
          <dt class="text-slate-500 dark:text-slate-400">{{ t('model_upload.required_sections') }}</dt>
          <dd class="font-mono text-slate-700 dark:text-slate-200 break-words">{{ schemaSections }}</dd>
        </dl>
      </div>

      <div
        @dragover.prevent
        @drop="handleDrop"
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
              <span class="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">{{ target.label }}</span>
            </div>
            <div v-if="target.file" class="mt-1 flex items-center gap-2 text-xs">
              <font-awesome-icon icon="fa-solid fa-file" class="text-emerald-500 text-[10px]" />
              <span class="font-mono text-slate-700 dark:text-slate-200 truncate">{{ target.file.name }}</span>
              <span class="text-xs text-slate-500 dark:text-slate-400">{{ bytes(target.file.size) }}</span>
            </div>
            <p v-else class="text-xs text-slate-500 dark:text-slate-400 mt-1">{{ target.hint }}</p>
          </div>
          <label class="cursor-pointer px-3 py-1.5 text-xs font-medium rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 transition-colors flex-shrink-0">
            <input
              type="file"
              class="hidden"
              :accept="target.accept"
              @change="handleFileInput"
            />
            {{ target.file ? t('model_upload.replace') : t('model_upload.choose_file') }}
          </label>
          <button
            v-if="target.file"
            @click="pickFile(null)"
            class="p-1.5 text-slate-400 hover:text-red-500 transition-colors"
            :aria-label="t('common.remove')"
          >
            <font-awesome-icon icon="fa-solid fa-xmark" class="text-xs" />
          </button>
        </div>
      </div>

      <div v-if="busy" class="space-y-1.5">
        <div class="flex justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>{{ progressLabel }}</span>
          <span class="font-mono">{{ progressPct }}%</span>
        </div>
        <div class="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
          <div class="h-full bg-blue-500 transition-all duration-200" :style="{ width: `${progressPct}%` }" />
        </div>
        <div class="text-xs text-slate-400 dark:text-slate-500 font-mono text-right">
          {{ bytes(progressLoaded) }} / {{ bytes(progressTotal) }}
        </div>
      </div>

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
            <span v-if="errorPayload.status" class="font-mono text-xs ml-1">HTTP {{ errorPayload.status }}</span>
            <span v-if="errorPayload.code" class="font-mono text-xs ml-1">{{ errorPayload.code }}</span>
          </span>
        </div>
        <p class="text-xs font-mono text-slate-600 dark:text-slate-300 break-words">{{ errorPayload.message }}</p>
        <p v-if="errorPayload.hint" class="text-xs text-slate-500 dark:text-slate-400">{{ errorPayload.hint }}</p>
      </div>

      <div v-if="validationPayload" class="space-y-2">
        <div
          :class="[
            'rounded-md border p-3 space-y-1.5',
            validationPayload.valid
              ? 'border-emerald-500/20 bg-emerald-500/5'
              : 'border-red-500/20 bg-red-500/5',
          ]"
        >
          <div class="flex items-center gap-2">
            <font-awesome-icon
              :icon="validationPayload.valid ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-exclamation'"
              :class="validationPayload.valid ? 'text-emerald-500' : 'text-red-500'"
            />
            <span
              class="text-xs font-semibold"
              :class="validationPayload.valid ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'"
            >
              {{ validationPayload.valid ? t('model_upload.validation_passed') : t('model_upload.validation_failed') }}
            </span>
          </div>
          <dl class="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-0.5 text-xs">
            <dt class="text-slate-500 dark:text-slate-400">{{ t('model_upload.manifest_name') }}</dt>
            <dd class="font-mono text-slate-700 dark:text-slate-200 truncate">{{ validationPayload.artifact_summary.manifest_name ?? '—' }}</dd>
            <dt class="text-slate-500 dark:text-slate-400">{{ t('model_upload.adapter_kind') }}</dt>
            <dd class="font-mono text-slate-700 dark:text-slate-200">{{ validationPayload.artifact_summary.adapter_kind ?? '—' }}</dd>
            <dt class="text-slate-500 dark:text-slate-400">{{ t('model_upload.onnx_bytes') }}</dt>
            <dd class="font-mono text-slate-700 dark:text-slate-200">{{ bytes(validationPayload.artifact_summary.onnx_bytes) }}</dd>
          </dl>
        </div>

        <div class="space-y-1">
          <div class="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{{ t('model_upload.diagnostics') }}</div>
          <div
            v-for="diag in validationPayload.diagnostics"
            :key="`${diag.code}:${diag.path}`"
            :class="['rounded-md border p-2 space-y-1', diagnosticTone(diag.severity)]"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-semibold">{{ diag.message }}</span>
              <span class="font-mono text-[10px]">{{ diag.code }}</span>
            </div>
            <div class="text-xs font-mono opacity-80">{{ diag.path }}</div>
            <div class="text-xs opacity-80">{{ diag.hint }}</div>
          </div>
        </div>
      </div>

      <div v-if="successPayload" class="rounded-md border border-emerald-500/20 bg-emerald-500/5 p-3 space-y-1.5">
        <div class="flex items-center gap-2">
          <font-awesome-icon icon="fa-solid fa-circle-check" class="text-emerald-500" />
          <span class="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{{ t('model_upload.success_title') }}</span>
        </div>
        <dl class="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-0.5 text-xs">
          <dt class="text-slate-500 dark:text-slate-400">{{ t('model_upload.bundle_label') }}</dt>
          <dd class="font-mono text-slate-700 dark:text-slate-200 truncate">{{ bytes(successPayload.bundle_bytes) }}</dd>
          <dt class="text-slate-500 dark:text-slate-400">{{ t('model_upload.manifest_name') }}</dt>
          <dd class="font-mono text-slate-700 dark:text-slate-200 truncate">{{ successPayload.manifest_name }}</dd>
          <dt class="text-slate-500 dark:text-slate-400">{{ t('model_upload.adapter_kind') }}</dt>
          <dd class="font-mono text-slate-700 dark:text-slate-200">{{ successPayload.adapter_kind }}</dd>
          <dt class="text-slate-500 dark:text-slate-400">SHA-256 manifest</dt>
          <dd class="font-mono text-slate-700 dark:text-slate-200 truncate" :title="successPayload.manifest_sha256">{{ successPayload.manifest_sha256.slice(0, 16) }}...</dd>
        </dl>
        <div v-if="successPayload.artifacts?.length" class="space-y-1 pt-1">
          <div class="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{{ t('model_upload.artifacts') }}</div>
          <div
            v-for="artifact in successPayload.artifacts"
            :key="artifact.file"
            class="grid grid-cols-[max-content_1fr] gap-x-2 text-xs"
          >
            <span class="text-slate-500 dark:text-slate-400">{{ artifact.kind }}</span>
            <span class="font-mono text-slate-700 dark:text-slate-200 truncate" :title="artifact.sha256">{{ artifact.file }} {{ artifact.sha256.slice(0, 12) }}...</span>
          </div>
        </div>
      </div>

      <div class="flex justify-end gap-2 pt-2">
        <button
          @click="requestClose"
          :disabled="busy"
          class="px-4 py-2 text-sm font-medium rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
        >
          {{ successPayload ? t('common.done') : t('common.cancel') }}
        </button>
        <button
          v-if="!successPayload"
          @click="validateBundle"
          :disabled="!canValidate"
          class="px-4 py-2 text-sm font-medium rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 disabled:opacity-50 transition-colors flex items-center gap-2"
        >
          <font-awesome-icon
            :icon="validating ? 'fa-solid fa-spinner' : 'fa-solid fa-shield-halved'"
            :class="['text-xs', validating && 'animate-spin']"
          />
          {{ validating ? t('model_upload.validating') : t('model_upload.validate') }}
        </button>
        <button
          v-if="!successPayload"
          @click="promoteBundle"
          :disabled="!canPromote"
          class="px-4 py-2 text-sm font-medium rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50 transition-colors flex items-center gap-2"
        >
          <font-awesome-icon
            :icon="promoting ? 'fa-solid fa-spinner' : 'fa-solid fa-cloud-arrow-up'"
            :class="['text-xs', promoting && 'animate-spin']"
          />
          {{ promoting ? t('model_upload.uploading') : t('model_upload.promote') }}
        </button>
      </div>
    </div>
  </Dialog>

  <FeatureRegistryDialog :is-open="featureBrowserOpen" @close="featureBrowserOpen = false" />
</template>
