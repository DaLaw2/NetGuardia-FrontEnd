<script setup lang="ts">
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
const { get, put, del, post } = useApi()

type Tab = 'http' | 'ssh'
type IpVersion = 'ipv4' | 'ipv6'

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'DELETE', 'HEAD', 'OPTIONS', 'PATCH'] as const

const methodColorMap: Record<string, string> = {
  GET: 'bg-emerald-500/15 text-emerald-500/60',
  POST: 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
  PUT: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  DELETE: 'bg-red-500/15 text-red-600 dark:text-red-400',
  HEAD: 'bg-purple-500/15 text-purple-600 dark:text-purple-400',
  OPTIONS: 'bg-slate-500/15 text-slate-600 dark:text-slate-400',
  PATCH: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400',
}

const tab = ref<Tab>('http')
const ipVersion = ref<IpVersion>('ipv4')
const rules = ref<any[]>([])
const isLoading = ref(true)
const error = ref('')

// Dialog state
const dialogOpen = ref(false)
const newAddr = ref('')
const newMethods = ref<string[]>(['GET'])

// SSH whitelist state
const sshWhitelistEnabled = ref(false)
const sshWhitelist = ref<string[]>([])
const sshBlacklist = ref<string[]>([])
const newWlIp = ref('')
const newBlIp = ref('')

async function loadData() {
  isLoading.value = true
  try {
    if (tab.value === 'http') {
      const url = ipVersion.value === 'ipv4' ? urls.filter.http.ipv4 : urls.filter.http.ipv6
      const data = await get(url)
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        rules.value = Object.entries(data).map(([addr, methods]) => ({ addr, methods }))
      } else {
        rules.value = []
      }
    } else {
      const url = ipVersion.value === 'ipv4' ? urls.filter.ssh.ipv4 : urls.filter.ssh.ipv6
      const data = await get(url)
      rules.value = Array.isArray(data) ? data : []

      try {
        const status = await get<{ enabled: boolean } | boolean>(urls.filter.ssh.whitelist.status)
        sshWhitelistEnabled.value = typeof status === 'boolean' ? status : status.enabled
      } catch { /* ignore */ }

      try {
        const wlUrl = ipVersion.value === 'ipv4' ? urls.filter.ssh.whitelist.ipv4 : urls.filter.ssh.whitelist.ipv6
        const wl = await get(wlUrl)
        sshWhitelist.value = Array.isArray(wl) ? wl : []
      } catch { /* ignore */ }

      try {
        const blUrl = ipVersion.value === 'ipv4' ? urls.filter.ssh.blacklist.ipv4 : urls.filter.ssh.blacklist.ipv6
        const bl = await get(blUrl)
        sshBlacklist.value = Array.isArray(bl) ? bl : []
      } catch { /* ignore */ }
    }
  } catch (err) {
    console.error('Failed to load protocol filter data:', err)
    toastStore.error(t('protocol_filter.load_failed'))
  } finally {
    isLoading.value = false
  }
}

onMounted(() => { loadData() })
watch([tab, ipVersion], () => { loadData() })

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
  if (tab.value === 'http' && !addr.includes(':')) {
    showToast(t('protocol_filter.format_error'), true)
    return
  }
  if (tab.value === 'http' && newMethods.value.length === 0) {
    showToast(t('protocol_filter.method_required'), true)
    return
  }
  const url = tab.value === 'http'
    ? (ipVersion.value === 'ipv4' ? urls.filter.http.ipv4 : urls.filter.http.ipv6)
    : (ipVersion.value === 'ipv4' ? urls.filter.ssh.ipv4 : urls.filter.ssh.ipv6)
  const body = tab.value === 'http' ? [addr, newMethods.value] : addr
  try {
    await put(url, body)
    showToast(t('protocol_filter.rule_added', { addr }))
    dialogOpen.value = false
    newAddr.value = ''
    newMethods.value = ['GET']
    loadData()
  } catch (err: any) {
    showToast(err.message, true)
  }
}

async function handleDeleteRule(rule: any) {
  const url = tab.value === 'http'
    ? (ipVersion.value === 'ipv4' ? urls.filter.http.ipv4 : urls.filter.http.ipv6)
    : (ipVersion.value === 'ipv4' ? urls.filter.ssh.ipv4 : urls.filter.ssh.ipv6)
  const body = tab.value === 'http' ? [rule.addr, rule.methods] : rule
  try {
    await del(url, body)
    showToast(t('protocol_filter.rule_deleted'))
    loadData()
  } catch (err: any) {
    showToast(err.message, true)
  }
}

async function toggleSshWhitelist() {
  const url = sshWhitelistEnabled.value ? urls.filter.ssh.whitelist.disable : urls.filter.ssh.whitelist.enable
  try {
    await post(url, {})
    sshWhitelistEnabled.value = !sshWhitelistEnabled.value
    showToast(t('protocol_filter.ssh_whitelist_toggled', { status: sshWhitelistEnabled.value ? t('protocol_filter.enabled') : t('protocol_filter.disabled') }))
  } catch (err: any) {
    showToast(err.message, true)
  }
}

async function handleAddSshList(listType: 'whitelist' | 'blacklist') {
  const ip = listType === 'whitelist' ? newWlIp.value.trim() : newBlIp.value.trim()
  if (!ip) return
  const urlMap = listType === 'whitelist' ? urls.filter.ssh.whitelist : urls.filter.ssh.blacklist
  const url = ipVersion.value === 'ipv4' ? urlMap.ipv4 : urlMap.ipv6
  const listName = listType === 'whitelist' ? t('protocol_filter.white') : t('protocol_filter.black')
  try {
    await put(url, ip)
    showToast(t('protocol_filter.ssh_list_added', { list: listName, ip }))
    if (listType === 'whitelist') newWlIp.value = ''; else newBlIp.value = ''
    loadData()
  } catch (err: any) {
    showToast(err.message, true)
  }
}

async function handleRemoveSshList(ip: string, listType: 'whitelist' | 'blacklist') {
  const urlMap = listType === 'whitelist' ? urls.filter.ssh.whitelist : urls.filter.ssh.blacklist
  const url = ipVersion.value === 'ipv4' ? urlMap.ipv4 : urlMap.ipv6
  const listName = listType === 'whitelist' ? t('protocol_filter.white') : t('protocol_filter.black')
  try {
    await del(url, ip)
    showToast(t('protocol_filter.ssh_list_removed', { list: listName, ip }))
    loadData()
  } catch (err: any) {
    showToast(err.message, true)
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
      <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('protocol_filter.subtitle') }}</p>
    </div>

    <!-- Tabs + Add Rule button -->
    <div class="flex items-center gap-4">
      <div class="flex bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
        <button
          v-for="t_ in (['http', 'ssh'] as Tab[])"
          :key="t_"
          @click="tab = t_"
          :class="[
            'px-4 py-1.5 text-sm font-medium transition-colors',
            tab === t_
              ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          ]"
        >
          {{ t_.toUpperCase() }}
        </button>
      </div>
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
        class="ml-auto px-4 py-1.5 text-sm font-medium rounded bg-blue-500 text-white hover:bg-blue-600 transition-colors flex items-center gap-2"
      >
        <font-awesome-icon icon="fa-solid fa-plus" class="text-xs" />
        {{ t('protocol_filter.add_rule') }}
      </button>
    </div>

    <!-- SSH whitelist toggle -->
    <div
      v-if="tab === 'ssh' && authStore.hasPermission('protocol_filter', 'write')"
      class="ng-card p-4 flex items-center justify-between"
    >
      <div>
        <div class="text-sm font-medium text-slate-800 dark:text-slate-200">{{ t('protocol_filter.ssh_whitelist_mode') }}</div>
        <div class="text-xs text-slate-500">{{ t('protocol_filter.ssh_whitelist_desc') }}</div>
      </div>
      <button
        @click="toggleSshWhitelist"
        :class="[
          'px-3 py-1.5 text-sm rounded transition-colors',
          sshWhitelistEnabled
            ? 'bg-emerald-500/15 text-emerald-500/60 hover:bg-emerald-500/25'
            : 'bg-slate-50 dark:bg-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-600'
        ]"
      >
        {{ sshWhitelistEnabled ? t('protocol_filter.enabled') : t('protocol_filter.disabled') }}
      </button>
    </div>

    <!-- Add Rule Dialog -->
    <Dialog
      :is-open="dialogOpen"
      :title="tab === 'http' ? t('protocol_filter.add_http_rule') : t('protocol_filter.add_ssh_rule')"
      size="md"
      @close="dialogOpen = false"
    >
      <div class="space-y-4">
        <div>
          <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1.5">
            {{ tab === 'http' ? 'IP:Port' : 'IP' }}
          </label>
          <input
            v-model="newAddr"
            type="text"
            :placeholder="tab === 'http' ? t('protocol_filter.placeholder_http') : t('protocol_filter.placeholder_ssh')"
            class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            @keydown.enter="handleAddRule"
          />
        </div>

        <div v-if="tab === 'http'">
          <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-2">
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
            :disabled="!newAddr.trim() || (tab === 'http' && newMethods.length === 0)"
            class="px-4 py-2 text-sm font-medium rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50 transition-colors"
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
        {{ t('protocol_filter.no_rules', { protocol: tab.toUpperCase() }) }}
      </div>
      <p class="text-slate-500 dark:text-slate-400 text-sm">
        {{ t('protocol_filter.no_rules_desc') }}
      </p>
    </div>
    <div v-else class="ng-card overflow-hidden">
      <div class="px-3 py-2 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800/50">
        {{ t('protocol_filter.rules_count', { protocol: tab.toUpperCase(), version: ipVersion.toUpperCase(), count: rules.length }) }}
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
                  'text-[10px] px-1.5 py-0.5 rounded font-mono font-medium',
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

    <!-- SSH whitelist / blacklist -->
    <div v-if="tab === 'ssh'" class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <!-- Whitelist -->
      <div class="ng-card p-4">
        <h3 class="text-sm font-semibold text-slate-800 dark:text-slate-200 mb-3">{{ t('protocol_filter.ssh_whitelist') }}</h3>
        <div v-if="authStore.hasPermission('protocol_filter', 'write')" class="flex items-center gap-2 mb-3">
          <input
            v-model="newWlIp"
            type="text"
            :placeholder="t('protocol_filter.ip_placeholder_wl')"
            class="flex-1 px-2 py-1.5 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            @keydown.enter="handleAddSshList('whitelist')"
          />
          <button
            @click="handleAddSshList('whitelist')"
            class="px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white text-xs font-medium rounded transition-colors"
          >
            {{ t('common.add') }}
          </button>
        </div>
        <p v-if="sshWhitelist.length === 0" class="text-xs text-slate-500">{{ t('protocol_filter.no_whitelist') }}</p>
        <div v-else class="space-y-1">
          <div v-for="ip in sshWhitelist" :key="ip" class="flex items-center justify-between">
            <span class="font-mono text-sm text-slate-700 dark:text-slate-300">{{ ip }}</span>
            <button
              v-if="authStore.hasPermission('protocol_filter', 'write')"
              @click="handleRemoveSshList(ip, 'whitelist')"
              class="text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors px-1"
            >
              {{ t('common.remove') }}
            </button>
          </div>
        </div>
      </div>
      <!-- Blacklist -->
      <div class="ng-card p-4">
        <h3 class="text-sm font-semibold text-slate-800 dark:text-slate-200 mb-3">{{ t('protocol_filter.ssh_blacklist') }}</h3>
        <div v-if="authStore.hasPermission('protocol_filter', 'write')" class="flex items-center gap-2 mb-3">
          <input
            v-model="newBlIp"
            type="text"
            :placeholder="t('protocol_filter.ip_placeholder_bl')"
            class="flex-1 px-2 py-1.5 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            @keydown.enter="handleAddSshList('blacklist')"
          />
          <button
            @click="handleAddSshList('blacklist')"
            class="px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white text-xs font-medium rounded transition-colors"
          >
            {{ t('common.add') }}
          </button>
        </div>
        <p v-if="sshBlacklist.length === 0" class="text-xs text-slate-500">{{ t('protocol_filter.no_blacklist') }}</p>
        <div v-else class="space-y-1">
          <div v-for="ip in sshBlacklist" :key="ip" class="flex items-center justify-between">
            <span class="font-mono text-sm text-slate-700 dark:text-slate-300">{{ ip }}</span>
            <button
              v-if="authStore.hasPermission('protocol_filter', 'write')"
              @click="handleRemoveSshList(ip, 'blacklist')"
              class="text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors px-1"
            >
              {{ t('common.remove') }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
