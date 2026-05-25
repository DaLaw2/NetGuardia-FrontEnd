<script setup lang="ts">
import { errorMessage } from '@/utils/formatters'
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import Skeleton from '@/components/Skeleton.vue'

withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })

const { t } = useI18n()
const authStore = useAuthStore()
const toastStore = useToastStore()
const { get, put } = useApi()

interface RateLimitConfig {
  packet_rate?: number
  syn_rate?: number
  udp_rate?: number
  dns_rate?: number
  window_ns?: number
}

const config = ref<RateLimitConfig>({})
const editConfig = ref<RateLimitConfig>({})
const isLoading = ref(true)
const isEditing = ref(false)
const error = ref('')

async function loadConfig() {
  isLoading.value = true
  try {
    const data = await get<RateLimitConfig>(urls.rateLimit.config)
    config.value = data
    editConfig.value = { ...data }
  } catch (err) {
    console.error('Failed to load rate limit config:', err)
    toastStore.error(t('rate_limit.load_failed'))
  } finally {
    isLoading.value = false
  }
}

onMounted(() => { loadConfig() })

async function handleSave() {
  error.value = ''
  try {
    await put(urls.rateLimit.config, editConfig.value)
    config.value = { ...editConfig.value }
    isEditing.value = false
    toastStore.success(t('rate_limit.saved'))
  } catch (err) {
    error.value = errorMessage(err)
    toastStore.error(errorMessage(err))
  }
}

function handleEditField(key: keyof RateLimitConfig, value: string) {
  editConfig.value = {
    ...editConfig.value,
    [key]: value ? Number(value) : undefined,
  }
}

const fields: { key: keyof RateLimitConfig; labelKey: string; unit: string; descKey: string }[] = [
  { key: 'packet_rate', labelKey: 'rate_limit.packet_rate', unit: 'pps', descKey: 'rate_limit.packet_rate_desc' },
  { key: 'syn_rate', labelKey: 'rate_limit.syn_rate', unit: 'pps', descKey: 'rate_limit.syn_rate_desc' },
  { key: 'udp_rate', labelKey: 'rate_limit.udp_rate', unit: 'pps', descKey: 'rate_limit.udp_rate_desc' },
  { key: 'dns_rate', labelKey: 'rate_limit.dns_rate', unit: 'qps', descKey: 'rate_limit.dns_rate_desc' },
  { key: 'window_ns', labelKey: 'rate_limit.window_ns', unit: 'ns', descKey: 'rate_limit.window_ns_desc' },
]
</script>

<template>
  <div class="space-y-4">
    <div v-if="!embedded" class="flex items-center justify-between">
      <div>
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('rate_limit.title') }}</h1>
        <p class="ng-page-subtitle">{{ t('rate_limit.subtitle') }}</p>
      </div>
      <button
        v-if="authStore.hasPermission('rate_limit', 'write') && !isEditing"
        @click="isEditing = true"
        class="ng-btn ng-btn-primary"
      >
        <font-awesome-icon icon="fa-solid fa-pen" class="text-xs" />
        {{ t('rate_limit.edit') }}
      </button>
    </div>
    <div v-if="embedded" class="flex justify-end">
      <button
        v-if="authStore.hasPermission('rate_limit', 'write') && !isEditing"
        @click="isEditing = true"
        class="ng-btn ng-btn-primary"
      >
        <font-awesome-icon icon="fa-solid fa-pen" class="text-xs" />
        {{ t('rate_limit.edit') }}
      </button>
    </div>

    <Skeleton v-if="isLoading" type="table" :columns="2" :rows="5" />
    <div v-else class="ng-card">
      <div class="divide-y divide-slate-200 dark:divide-slate-700">
        <div v-for="field in fields" :key="field.key" class="flex items-center justify-between px-4 py-3">
          <div>
            <div class="text-sm font-medium text-slate-800 dark:text-slate-200">{{ t(field.labelKey) }}</div>
            <div class="text-xs text-slate-500">{{ t(field.descKey) }}</div>
          </div>
          <div class="flex items-center gap-2">
            <template v-if="isEditing">
              <input
                type="number"
                :value="editConfig[field.key] ?? ''"
                @input="handleEditField(field.key, ($event.target as HTMLInputElement).value)"
                class="w-32 px-3 py-1.5 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 text-left font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [appearance:textfield]"
              />
              <span class="text-xs text-slate-500 w-8">{{ field.unit }}</span>
            </template>
            <span v-else class="font-mono text-sm text-slate-700 dark:text-slate-300">
              {{ config[field.key] != null
                ? `${config[field.key]?.toLocaleString()} ${field.unit}`
                : '\u2014'
              }}
            </span>
          </div>
        </div>
      </div>

      <div v-if="isEditing" class="px-4 py-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
        <div>
          <span v-if="error" class="text-sm text-red-600 dark:text-red-400">{{ error }}</span>
        </div>
        <div class="flex gap-2">
          <button
            @click="isEditing = false; editConfig = { ...config }"
            class="px-4 py-1.5 text-sm rounded bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
          >
            {{ t('rate_limit.cancel') }}
          </button>
          <button
            @click="handleSave"
            class="px-4 py-1.5 text-sm rounded bg-blue-500 hover:bg-blue-600 text-white font-medium transition-colors"
          >
            {{ t('rate_limit.save') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
