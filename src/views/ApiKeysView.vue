<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import Dialog from '@/components/Dialog.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import Skeleton from '@/components/Skeleton.vue'

interface ApiKey {
  id: number
  name: string
  level: string
  created_at: string
  last_used_at: string | null
}

const { t } = useI18n()
const authStore = useAuthStore()
const toast = useToastStore()
const { get, post, del } = useApi()

const apiKeys = ref<ApiKey[]>([])
const isLoading = ref(true)

// Generate dialog
const generateDialogOpen = ref(false)
const newKeyName = ref('')
const newKeyLevel = ref('read_only')

// Reveal dialog (shown after generation)
const revealDialogOpen = ref(false)
const generatedKey = ref('')
const copied = ref(false)

// Revoke confirm
const confirmRevoke = ref<{ open: boolean; key: ApiKey | null }>({ open: false, key: null })

onMounted(() => {
  loadKeys()
})

async function loadKeys() {
  isLoading.value = true
  try {
    const data = await get<ApiKey[]>(urls.apiKeys.list)
    apiKeys.value = data as ApiKey[]
  } catch {
    toast.error(t('api_keys.load_failed'))
  } finally {
    isLoading.value = false
  }
}

function openGenerate() {
  newKeyName.value = ''
  newKeyLevel.value = 'read_only'
  generateDialogOpen.value = true
}

async function handleGenerate() {
  if (!newKeyName.value.trim()) return
  try {
    const data = await post<{ key: string }>(urls.apiKeys.generate, {
      name: newKeyName.value.trim(),
      level: newKeyLevel.value,
    })
    generateDialogOpen.value = false
    generatedKey.value = (data as { key: string }).key
    copied.value = false
    revealDialogOpen.value = true
    toast.success(t('api_keys.generated'))
    loadKeys()
  } catch {
    toast.error(t('api_keys.generate_failed'))
  }
}

async function handleRevoke(key: ApiKey) {
  try {
    await del(urls.apiKeys.revoke(key.id))
    toast.success(t('api_keys.revoked', { name: key.name }))
    confirmRevoke.value = { open: false, key: null }
    apiKeys.value = apiKeys.value.filter(k => k.id !== key.id)
  } catch {
    toast.error(t('api_keys.revoke_failed'))
  }
}

async function copyToClipboard() {
  try {
    await navigator.clipboard.writeText(generatedKey.value)
    copied.value = true
    toast.success(t('api_keys.copied_to_clipboard'))
  } catch {
    toast.error(t('api_keys.copy_failed'))
  }
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '\u2014'
  return new Date(dateStr).toLocaleString()
}

function levelBadgeClass(level: string): string {
  switch (level) {
    case 'full_access':
      return 'bg-red-500/15 text-red-500'
    case 'read_write':
      return 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
    default:
      return 'bg-emerald-500/15 text-emerald-500'
  }
}

function levelLabel(level: string): string {
  switch (level) {
    case 'full_access': return t('api_keys.level_full_access')
    case 'read_write': return t('api_keys.level_read_write')
    default: return t('api_keys.level_read_only')
  }
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('api_keys.title') }}</h1>
        <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('api_keys.subtitle') }}</p>
      </div>
      <button
        v-if="authStore.hasPermission('system', 'write')"
        @click="openGenerate"
        class="px-4 py-2 text-sm font-medium rounded bg-blue-500 text-white hover:bg-blue-600 transition-colors flex items-center gap-2"
      >
        <font-awesome-icon icon="fa-solid fa-plus" class="text-xs" />
        {{ t('api_keys.generate') }}
      </button>
    </div>

    <Skeleton v-if="isLoading" type="table" :columns="5" :rows="3" />

    <div v-else class="space-y-4">
      <!-- Generate Key Dialog -->
      <Dialog
        :is-open="generateDialogOpen"
        :title="t('api_keys.generate_title')"
        size="sm"
        @close="generateDialogOpen = false"
      >
        <div class="space-y-4">
          <div>
            <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1.5">{{ t('api_keys.key_name') }}</label>
            <input
              type="text"
              v-model="newKeyName"
              class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="e.g. CI Pipeline, Grafana"
            />
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1.5">{{ t('api_keys.permission_level') }}</label>
            <select
              v-model="newKeyLevel"
              class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="read_only">{{ t('api_keys.level_read_only') }}</option>
              <option value="read_write">{{ t('api_keys.level_read_write') }}</option>
              <option value="full_access">{{ t('api_keys.level_full_access') }}</option>
            </select>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button
              @click="generateDialogOpen = false"
              class="px-4 py-2 text-sm font-medium rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >{{ t('common.cancel') }}</button>
            <button
              @click="handleGenerate"
              :disabled="!newKeyName.trim()"
              class="px-4 py-2 text-sm font-medium rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50 transition-colors"
            >{{ t('api_keys.generate') }}</button>
          </div>
        </div>
      </Dialog>

      <!-- Reveal Key Dialog -->
      <Dialog
        :is-open="revealDialogOpen"
        :title="t('api_keys.generated_title')"
        size="sm"
        @close="revealDialogOpen = false"
      >
        <div class="space-y-4">
          <p class="text-sm text-amber-600 dark:text-amber-400">
            <font-awesome-icon icon="fa-solid fa-triangle-exclamation" class="mr-1.5" />
            {{ t('api_keys.copy_warning') }}
          </p>
          <div class="flex items-center gap-2">
            <code class="flex-1 px-3 py-2 bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-xs font-mono text-slate-800 dark:text-slate-200 break-all select-all">
              {{ generatedKey }}
            </code>
            <button
              @click="copyToClipboard"
              class="px-3 py-2 text-sm font-medium rounded transition-colors flex items-center gap-1.5"
              :class="copied ? 'bg-emerald-500/15 text-emerald-500' : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20'"
            >
              <font-awesome-icon :icon="copied ? 'fa-solid fa-check' : 'fa-solid fa-copy'" class="text-xs" />
              {{ copied ? t('api_keys.copied') : t('api_keys.copy') }}
            </button>
          </div>
          <div class="flex justify-end pt-2">
            <button
              @click="revealDialogOpen = false"
              class="px-4 py-2 text-sm font-medium rounded bg-blue-500 text-white hover:bg-blue-600 transition-colors"
            >{{ t('common.done') }}</button>
          </div>
        </div>
      </Dialog>

      <!-- Revoke Confirm -->
      <ConfirmDialog
        :is-open="confirmRevoke.open"
        :title="t('api_keys.revoke_title')"
        :message="t('api_keys.revoke_message', { name: confirmRevoke.key?.name ?? '' })"
        variant="danger"
        @close="confirmRevoke = { open: false, key: null }"
        @confirm="confirmRevoke.key && handleRevoke(confirmRevoke.key)"
      />

      <!-- API Keys Table -->
      <div class="ng-card">
        <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50 flex items-center gap-2">
          <font-awesome-icon icon="fa-solid fa-key" class="text-xs text-blue-500" />
          <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('api_keys.active_keys') }}</h2>
          <span class="text-xs text-slate-500 dark:text-slate-400 ml-auto">
            {{ apiKeys.length }} key{{ apiKeys.length !== 1 ? 's' : '' }}
          </span>
        </div>
        <div v-if="apiKeys.length === 0" class="px-4 py-8 text-center">
          <p class="text-sm text-slate-500 dark:text-slate-400">{{ t('api_keys.no_keys') }}</p>
          <p class="text-xs text-slate-400 dark:text-slate-500 mt-1">{{ t('api_keys.no_keys_desc') }}</p>
        </div>
        <div v-else class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-slate-200 dark:border-slate-700">
                <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('api_keys.col_id') }}</th>
                <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('api_keys.col_name') }}</th>
                <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('api_keys.col_level') }}</th>
                <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('api_keys.col_created') }}</th>
                <th class="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('api_keys.col_last_used') }}</th>
                <th class="px-4 py-2.5 text-right text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('api_keys.col_actions') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200 dark:divide-slate-700">
              <tr v-for="key in apiKeys" :key="key.id" class="hover:bg-blue-500/5 transition-colors">
                <td class="px-4 py-2.5 font-mono text-xs text-slate-500 dark:text-slate-400">{{ key.id }}</td>
                <td class="px-4 py-2.5 text-slate-800 dark:text-slate-200 font-medium">{{ key.name }}</td>
                <td class="px-4 py-2.5">
                  <span :class="['text-[10px] font-medium px-2 py-0.5 rounded-full', levelBadgeClass(key.level)]">
                    {{ levelLabel(key.level) }}
                  </span>
                </td>
                <td class="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400">{{ formatDate(key.created_at) }}</td>
                <td class="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400">{{ formatDate(key.last_used_at) }}</td>
                <td class="px-4 py-2.5 text-right">
                  <button
                    v-if="authStore.hasPermission('system', 'write')"
                    @click="confirmRevoke = { open: true, key }"
                    class="px-3 py-1 text-xs font-medium rounded bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 transition-colors inline-flex items-center gap-1.5"
                  >
                    <font-awesome-icon icon="fa-solid fa-trash" class="text-[10px]" />
                    {{ t('api_keys.revoke') }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>
