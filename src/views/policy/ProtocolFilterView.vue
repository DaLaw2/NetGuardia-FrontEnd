<script setup lang="ts">
import { errorMessage } from '@/utils/formatters'
import { ref, watch, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import Skeleton from '@/components/Skeleton.vue'
import Dialog from '@/components/Dialog.vue'

const { t } = useI18n()
const authStore = useAuthStore()
const toastStore = useToastStore()

const { get, put, del } = useApi()

type IpVersion = 'ipv4' | 'ipv6'

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'DELETE', 'HEAD', 'OPTIONS', 'PATCH'] as const

const methodColorMap: Record<string, string> = {
  GET: 'bg-emerald-500/15 text-emerald-500/60',
  POST: 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
  PUT: 'bg-amber-500/15 text-amber-600 dark:text-amber-600 dark:text-amber-400',
  DELETE: 'bg-red-500/15 text-red-600 dark:text-red-600 dark:text-red-400',
  HEAD: 'bg-purple-500/15 text-purple-600 dark:text-purple-400',
  OPTIONS: 'bg-slate-500/15 text-slate-600 dark:text-slate-400',
  PATCH: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400',
}

const ipVersion = ref<IpVersion>('ipv4')
interface ProtocolRule {
  addr: string
  methods?: string[]
  [key: string]: unknown
}

const rules = ref<ProtocolRule[]>([])
const isLoading = ref(true)
const error = ref('')

const dialogOpen = ref(false)
const newAddr = ref('')
const newMethods = ref<string[]>(['GET'])

async function loadData() {
  isLoading.value = true
  try {
    const url = ipVersion.value === 'ipv4' ? urls.filter.http.ipv4 : urls.filter.http.ipv6
    const data = await get(url)
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      rules.value = Object.entries(data).map(([addr, methods]) => ({ addr, methods }))
    } else {
      rules.value = []
    }
  } catch (err) {
    console.error('Failed to load protocol filter data:', err)
    toastStore.error(t('protocol_filter.load_failed'))
  } finally {
    isLoading.value = false
  }
}

onMounted(() => { loadData() })
watch(ipVersion, () => { loadData() })

function showToast(msg: string, isError = false) {
  if (isError) { error.value = msg; toastStore.error(msg) }
  else toastStore.success(msg)
}

function openAddDialog() {
  newAddr.value = ''
  newMethods.value = ['GET']
  error.value = ''
  dialogOpen.value = true
}

async function handleAddRule() {
  const addr = newAddr.value.trim()
  if (!addr) return
  if (!addr.includes(':')) {
    showToast(t('protocol_filter.format_error'), true)
    return
  }
  if (newMethods.value.length === 0) {
    showToast(t('protocol_filter.method_required'), true)
    return
  }
  const url = ipVersion.value === 'ipv4' ? urls.filter.http.ipv4 : urls.filter.http.ipv6
  try {
    await put(url, [addr, newMethods.value])
    showToast(t('protocol_filter.rule_added', { addr }))
    dialogOpen.value = false
    newAddr.value = ''
    newMethods.value = ['GET']
    loadData()
  } catch (err) {
    showToast(errorMessage(err), true)
  }
}

async function handleDeleteRule(rule: any) {
  const url = ipVersion.value === 'ipv4' ? urls.filter.http.ipv4 : urls.filter.http.ipv6
  try {
    await del(url, [rule.addr, rule.methods])
    showToast(t('protocol_filter.rule_deleted'))
    loadData()
  } catch (err) {
    showToast(errorMessage(err), true)
  }
}

function toggleMethod(method: string) {
  const idx = newMethods.value.indexOf(method)
  if (idx >= 0) {
    newMethods.value.splice(idx, 1)
  } else {
    newMethods.value.push(method)
  }
}
</script>

<template>
  <div class="space-y-4">
    <div>
      <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('protocol_filter.title') }}</h1>
      <p class="ng-page-subtitle">{{ t('protocol_filter.subtitle') }}</p>
    </div>

    <div class="flex items-center gap-4">
      <div class="flex bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
        <button
          v-for="v in (['ipv4', 'ipv6'] as IpVersion[])"
          :key="v"
          @click="ipVersion = v"
          :class="[
            'px-3 py-1.5 text-sm font-medium transition-colors',
            ipVersion === v
              ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          ]"
        >
          {{ v.toUpperCase() }}
        </button>
      </div>
      <button
        v-if="authStore.hasPermission('protocol_filter', 'write')"
        @click="openAddDialog"
        class="ml-auto ng-btn ng-btn-sm ng-btn-primary"
      >
        <font-awesome-icon icon="fa-solid fa-plus" class="text-xs" />
        {{ t('protocol_filter.add_rule') }}
      </button>
    </div>

    <!-- Add Rule Dialog -->
    <Dialog
      :is-open="dialogOpen"
      :title="t('protocol_filter.add_http_rule')"
      size="md"
      @close="dialogOpen = false"
    >
      <div class="space-y-4">
        <div>
          <label class="block text-xs font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1.5">
            IP:Port
          </label>
          <input
            v-model="newAddr"
            type="text"
            :placeholder="t('protocol_filter.placeholder_http')"
            class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            @keydown.enter="handleAddRule"
          />
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-2">
            {{ t('protocol_filter.methods') }}
          </label>
          <div class="grid grid-cols-3 gap-2">
            <button
              v-for="m in HTTP_METHODS"
              :key="m"
              type="button"
              @click="toggleMethod(m)"
              :class="[
                'px-3 py-1.5 text-xs font-mono font-medium rounded-md border transition-colors',
                newMethods.includes(m)
                  ? `${methodColorMap[m]} border-current`
                  : 'bg-slate-50 dark:bg-slate-700 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-600 hover:border-slate-400 dark:hover:border-slate-400'
              ]"
            >
              {{ m }}
            </button>
          </div>
        </div>

        <p v-if="error" class="text-sm text-red-600 dark:text-red-400">{{ error }}</p>

        <div class="flex justify-end gap-2 pt-2">
          <button
            @click="dialogOpen = false"
            class="px-4 py-2 text-sm font-medium rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            @click="handleAddRule"
            :disabled="!newAddr.trim() || newMethods.length === 0"
            class="ng-btn ng-btn-primary"
          >
            {{ t('common.add') }}
          </button>
        </div>
      </div>
    </Dialog>

    <!-- Rules list -->
    <Skeleton v-if="isLoading" type="table" :columns="2" :rows="5" />
    <div v-else-if="rules.length === 0" class="ng-card p-12 text-center">
      <div class="text-slate-700 dark:text-slate-300 text-lg font-medium mb-2">
        {{ t('protocol_filter.no_rules', { protocol: 'HTTP' }) }}
      </div>
      <p class="text-slate-500 dark:text-slate-400 text-sm">
        {{ t('protocol_filter.no_rules_desc') }}
      </p>
    </div>
    <div v-else class="ng-card overflow-hidden">
      <div class="ng-card-header">
        <span class="text-xs text-slate-500 dark:text-slate-400">
          {{ t('protocol_filter.rules_count', { protocol: 'HTTP', version: ipVersion.toUpperCase(), count: rules.length }) }}
        </span>
      </div>
      <div class="max-h-[500px] overflow-y-auto">
        <div
          v-for="(rule, i) in rules"
          :key="i"
          class="flex items-center justify-between px-3 py-2 border-b border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-50 dark:hover:bg-blue-500/[0.03]"
        >
          <div class="flex items-center gap-2 min-w-0">
            <span class="font-mono text-sm text-slate-700 dark:text-slate-300">
              {{ typeof rule === 'string' ? rule : rule.addr }}
            </span>
            <div v-if="rule.methods" class="flex gap-1 flex-wrap">
              <span
                v-for="m in (rule.methods as string[])"
                :key="m"
                :class="[
                  'text-xs px-1.5 py-0.5 rounded font-mono font-medium',
                  methodColorMap[m] || 'bg-slate-500/10 text-slate-600 dark:text-slate-400'
                ]"
              >
                {{ m }}
              </span>
            </div>
          </div>
          <button
            v-if="authStore.hasPermission('protocol_filter', 'write')"
            @click="handleDeleteRule(rule)"
            class="text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors px-2 py-1"
          >
            {{ t('common.delete') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
