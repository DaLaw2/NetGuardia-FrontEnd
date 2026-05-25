<script setup lang="ts">
import { errorMessage } from '@/utils/formatters'
import { ref, computed, watch, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAccessControlStore } from '@/stores/accessControl'
import { useApi } from '@/composables/useApi'
import { useToastStore } from '@/stores/toast'
import { urls } from '@/config'
import Dialog from '@/components/Dialog.vue'

const { t } = useI18n()
const acStore = useAccessControlStore()
const toast = useToastStore()
const { put, del } = useApi()

const isIPv6 = ref(false)
const listType = ref<'black_list' | 'white_list'>('black_list')
const searchTerm = ref('')
const isModalOpen = ref(false)
const newIp = ref('')
const newPort = ref('')
const blockAllPorts = ref(false)
const isConfirmModalOpen = ref(false)
const itemToDelete = ref<{ ip: string; port: string | number } | null>(null)
const isSubmitting = ref(false)

const filteredBySearch = computed(() => {
  if (!searchTerm.value.trim()) return acStore.filteredData
  const lower = searchTerm.value.toLowerCase()
  return acStore.filteredData.filter(({ ip }) => ip.toLowerCase().includes(lower))
})

const flatData = computed(() =>
  filteredBySearch.value.flatMap(({ ip, ports }) =>
    ports.map((port) => ({ ip, port }))
  )
)

const stats = computed(() => {
  const uniqueIPs = new Set(filteredBySearch.value.map(item => item.ip)).size
  const totalEntries = flatData.value.length
  const allPortsEntries = flatData.value.filter(item => item.port === '0' || item.port === 0).length
  return {
    uniqueIPs,
    totalEntries,
    allPortsEntries,
    specificPortEntries: totalEntries - allPortsEntries,
  }
})

watch([searchTerm, () => acStore.currentData], () => {
  acStore.setFilteredData(acStore.currentData)
})

function handleIPVersionChange(newIsIPv6: boolean) {
  if (newIsIPv6 !== isIPv6.value) {
    isIPv6.value = newIsIPv6
    acStore.switchTo(newIsIPv6, listType.value)
  }
}

function handleListTypeChange(newListType: 'black_list' | 'white_list') {
  if (newListType !== listType.value) {
    listType.value = newListType
    acStore.switchTo(isIPv6.value, newListType)
  }
}

function handleAddItemClick() {
  isModalOpen.value = true
  newIp.value = ''
  newPort.value = ''
  blockAllPorts.value = false
}

function handleModalClose() {
  isModalOpen.value = false
  newIp.value = ''
  newPort.value = ''
  blockAllPorts.value = false
}

async function handleRefresh() {
  try {
    await acStore.refreshData(isIPv6.value, listType.value)
    toast.success(t('access_control.data_updated'))
  } catch {
    toast.error(t('access_control.update_failed'))
  }
}

function validateIP(ip: string, ipv6: boolean): boolean {
  if (ipv6) {
    const ipv6Regex = /^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$|^::1$|^::$/
    return ipv6Regex.test(ip) || ip.includes('::')
  } else {
    const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/
    if (!ipv4Regex.test(ip)) return false
    return ip.split('.').every(part => {
      const num = parseInt(part, 10)
      return num >= 0 && num <= 255
    })
  }
}

function validatePort(port: string): boolean {
  if (!port.trim()) return false
  const portNum = parseInt(port, 10)
  return !isNaN(portNum) && portNum >= 1 && portNum <= 65535
}

function formatSocketAddress(ip: string, port: string | number, ipv6: boolean): string {
  return ipv6 ? `[${ip}]:${port}` : `${ip}:${port}`
}

async function handleAddItemSubmit() {
  if (!newIp.value.trim()) {
    toast.error(t('access_control.valid_ip_required'))
    return
  }
  if (!validateIP(newIp.value.trim(), isIPv6.value)) {
    toast.error(t('access_control.valid_ip_version', { version: isIPv6.value ? 'IPv6' : 'IPv4' }))
    return
  }
  if (!blockAllPorts.value && !validatePort(newPort.value)) {
    toast.error(t('access_control.valid_port_required'))
    return
  }

  const portToSend = blockAllPorts.value ? '0' : newPort.value
  const url = isIPv6.value
    ? urls.acl.ipv6('source', listType.value === 'white_list' ? 'whitelist' : 'blacklist')
    : urls.acl.ipv4('source', listType.value === 'white_list' ? 'whitelist' : 'blacklist')

  isSubmitting.value = true
  try {
    await put(url, formatSocketAddress(newIp.value.trim(), portToSend, isIPv6.value))
    toast.success(t('access_control.add_success', { entry: `${newIp.value.trim()}:${blockAllPorts.value ? '*' : portToSend}` }))
    handleModalClose()
    acStore.refreshData(isIPv6.value, listType.value)
  } catch (err) {
    toast.error(t('access_control.add_failed', { error: errorMessage(err) }))
  } finally {
    isSubmitting.value = false
  }
}

function handleDeleteClick(ip: string, port: string | number) {
  itemToDelete.value = { ip, port }
  isConfirmModalOpen.value = true
}

function handleDeleteCancel() {
  isConfirmModalOpen.value = false
  itemToDelete.value = null
}

async function handleDeleteConfirm() {
  if (!itemToDelete.value) return
  const { ip, port } = itemToDelete.value
  const url = isIPv6.value
    ? urls.acl.ipv6('source', listType.value === 'white_list' ? 'whitelist' : 'blacklist')
    : urls.acl.ipv4('source', listType.value === 'white_list' ? 'whitelist' : 'blacklist')

  isSubmitting.value = true
  try {
    const address = formatSocketAddress(ip, port, isIPv6.value)
    await del(url, address)
    toast.success(t('access_control.delete_success', {
      entry: formatSocketAddress(ip, port === '0' || port === 0 ? '*' : port, isIPv6.value),
    }))
    acStore.refreshData(isIPv6.value, listType.value)
  } catch (err) {
    toast.error(t('access_control.delete_failed', { error: errorMessage(err) }))
  } finally {
    isConfirmModalOpen.value = false
    itemToDelete.value = null
    isSubmitting.value = false
  }
}

function handleBlockAllPortsChange(e: Event) {
  const checked = (e.target as HTMLInputElement).checked
  blockAllPorts.value = checked
  if (checked) newPort.value = ''
}

onMounted(() => {
  acStore.switchTo(isIPv6.value, listType.value)
})
</script>

<template>
  <div class="space-y-4">
    <!-- Page Header -->
    <div class="flex items-center justify-between">
      <div>
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('access_control.title') }}</h1>
        <p class="ng-page-subtitle">{{ t('access_control.subtitle') }}</p>
      </div>
      <button
        class="ng-btn ng-btn-sm ng-btn-primary"
        @click="handleAddItemClick"
      >
        <font-awesome-icon icon="fa-solid fa-plus" class="text-[10px]" />
        {{ t('access_control.add_rule') }}
      </button>
    </div>

    <!-- Toolbar -->
    <div class="ng-card p-3">
      <div class="flex flex-wrap items-center gap-4">
        <!-- Search -->
        <div class="flex-1 min-w-64">
          <div class="relative">
            <font-awesome-icon icon="fa-solid fa-search" class="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-300" />
            <input
              type="text"
              v-model="searchTerm"
              :placeholder="t('access_control.search_ip')"
              class="w-full pl-9 pr-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/50 text-slate-900 dark:text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <!-- IP Version -->
        <div class="ng-toggle-group">
          <button
            :class="['px-3 py-1 text-xs rounded font-medium transition-colors', !isIPv6 ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200']"
            @click="handleIPVersionChange(false)"
          >IPv4</button>
          <button
            :class="['px-3 py-1 text-xs rounded font-medium transition-colors', isIPv6 ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200']"
            @click="handleIPVersionChange(true)"
          >IPv6</button>
        </div>

        <!-- List Type -->
        <div class="ng-toggle-group">
          <button
            :class="['px-3 py-1 text-xs rounded font-medium transition-colors', listType === 'black_list' ? 'bg-red-500/15 text-red-600 dark:text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200']"
            @click="handleListTypeChange('black_list')"
          >Blacklist</button>
          <button
            :class="['px-3 py-1 text-xs rounded font-medium transition-colors', listType === 'white_list' ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200']"
            @click="handleListTypeChange('white_list')"
          >Whitelist</button>
        </div>

        <!-- Inline stats -->
        <div class="ml-auto flex items-center gap-3 text-xs text-slate-500">
          <span>{{ t('access_control.total_rules') }}: <span class="ng-data text-slate-300">{{ stats.totalEntries }}</span></span>
          <span>{{ t('access_control.unique_ips') }}: <span class="ng-data text-slate-300">{{ stats.uniqueIPs }}</span></span>
          <button
            class="p-1.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            @click="handleRefresh"
            :title="t('access_control.update')"
          >
            <font-awesome-icon icon="fa-solid fa-rotate-right" class="text-xs" />
          </button>
        </div>
      </div>
    </div>

    <!-- Data Table -->
    <div class="ng-card overflow-hidden">
      <div class="ng-card-header">
        <h2 class="flex items-center">
          {{ isIPv6 ? 'IPv6' : 'IPv4' }} {{ listType === 'black_list' ? t('access_control.blacklist') : t('access_control.whitelist') }}
          <div v-if="acStore.isLoading" class="ml-3">
            <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600" />
          </div>
        </h2>
        <span class="text-sm text-slate-500 dark:text-slate-400 ml-auto">
          {{ t('access_control.rules_count', { count: flatData.length }) }}
        </span>
      </div>

      <div v-if="flatData.length === 0" class="ng-empty">
        <font-awesome-icon icon="fa-solid fa-shield-halved" class="ng-empty-icon text-slate-600" />
        <p class="ng-empty-text">{{ searchTerm ? t('access_control.no_match') : t('access_control.no_data') }}</p>
        <p class="text-xs text-slate-500 mt-1">{{ searchTerm ? t('access_control.no_match_desc') : t('access_control.no_data_desc') }}</p>
      </div>

      <div v-else class="overflow-x-auto">
        <div class="max-h-[calc(100vh-16rem)] overflow-y-auto"><table class="ng-table">
          <thead>
            <tr>
              <th>{{ t('access_control.col_ip') }}</th>
              <th>{{ t('access_control.col_port') }}</th>
              <th>{{ t('access_control.col_action') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="({ ip, port }, index) in flatData"
              :key="`${ip}-${port}-${index}`"
              :class="[listType === 'black_list' ? 'border-l-2 border-red-500/50' : 'border-l-2 border-emerald-500/50']"
            >
              <td class="whitespace-nowrap font-medium text-slate-900 dark:text-slate-300">{{ ip }}</td>
              <td class="whitespace-nowrap text-slate-900 dark:text-slate-300">
                <span :class="['ng-badge', port === '0' || port === 0 ? 'ng-badge-red' : 'ng-badge-blue']">
                  {{ port === '0' || port === 0 ? t('access_control.all_ports') : port }}
                </span>
              </td>
              <td class="whitespace-nowrap text-right">
                <button
                  class="p-1.5 rounded text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                  @click="handleDeleteClick(ip, port)"
                  :aria-label="t('access_control.delete_rule', 'Delete rule')"
                >
                  <font-awesome-icon icon="fa-solid fa-trash-can" class="text-xs" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
        </div>
      </div>
    </div>

    <!-- Add Rule Dialog -->
    <Dialog :is-open="isModalOpen" :title="t('access_control.add_modal_title', { version: isIPv6 ? 'IPv6' : 'IPv4', list: listType === 'black_list' ? t('access_control.blacklist') : t('access_control.whitelist') })" size="md" @close="handleModalClose">
      <div class="space-y-4">
        <div>
          <label class="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">{{ t('access_control.ip_address') }}</label>
          <input
            type="text"
            v-model="newIp"
            :placeholder="isIPv6 ? '2001:db8::' : '192.168.1.1'"
            class="w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 ng-input"
          />
        </div>

        <div>
          <div class="flex items-center space-x-2 mb-2">
            <input
              id="block-all-ports"
              type="checkbox"
              :checked="blockAllPorts"
              @change="handleBlockAllPortsChange"
              class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-slate-300 rounded"
            />
            <label for="block-all-ports" class="text-sm font-medium text-slate-700 dark:text-slate-300">{{ t('access_control.block_all_ports') }}</label>
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">{{ t('access_control.port') }}</label>
          <input
            type="text"
            :value="blockAllPorts ? '' : newPort"
            @input="newPort = ($event.target as HTMLInputElement).value"
            placeholder="80"
            :disabled="blockAllPorts"
            :class="['w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500', blockAllPorts ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700' : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-300']"
          />
          <p v-if="blockAllPorts" class="mt-1 text-sm text-slate-500 dark:text-slate-400">{{ t('access_control.block_all_ports_desc') }}</p>
        </div>

        <div class="border rounded-lg p-3 bg-blue-50 dark:bg-blue-900/30 border-blue-200 dark:border-blue-800">
          <div class="flex items-start">
            <font-awesome-icon icon="fa-solid fa-circle-info" class="mt-0.5 mr-2 text-blue-400" />
            <div class="text-sm text-blue-700 dark:text-blue-300">
              <p class="font-medium mb-1">{{ t('access_control.add_to_list', { list: listType === 'black_list' ? t('access_control.blacklist') : t('access_control.whitelist') }) }}</p>
              <p>
                {{ listType === 'black_list' ? t('access_control.blacklist_desc') : t('access_control.whitelist_desc') }}
                {{ blockAllPorts ? t('access_control.all_ports_affected') : '' }}
              </p>
            </div>
          </div>
        </div>

        <div class="flex justify-end space-x-3 pt-2">
          <button @click="handleModalClose" class="px-4 py-2 rounded-lg transition-colors ng-btn-ghost border border-slate-200 dark:border-slate-700">
            {{ t('access_control.cancel') }}
          </button>
          <button @click="handleAddItemSubmit" :disabled="isSubmitting" :class="['px-4 py-2 rounded-lg transition-colors', isSubmitting ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-blue-500 text-white hover:bg-blue-600']">
            {{ t('access_control.add') }}
          </button>
        </div>
      </div>
    </Dialog>

    <!-- Delete Confirm Dialog -->
    <Dialog :is-open="isConfirmModalOpen" :title="t('access_control.confirm_delete')" size="md" @close="handleDeleteCancel">
      <div class="space-y-4">
        <div class="flex items-center text-yellow-600 mb-4">
          <font-awesome-icon icon="fa-solid fa-triangle-exclamation" class="mr-2" />
          <span class="font-medium">{{ t('access_control.warning') }}</span>
        </div>

        <p class="text-slate-700 dark:text-slate-300">{{ t('access_control.confirm_delete_msg') }}</p>

        <div v-if="itemToDelete" class="border rounded-lg p-4 bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700">
          <div class="space-y-2">
            <div class="flex justify-between">
              <span class="font-medium text-slate-700 dark:text-slate-400">{{ t('access_control.col_ip') }}:</span>
              <span class="text-slate-900 dark:text-slate-300">{{ itemToDelete.ip }}</span>
            </div>
            <div class="flex justify-between">
              <span class="font-medium text-slate-700 dark:text-slate-400">{{ t('access_control.col_port') }}:</span>
              <span class="text-slate-900 dark:text-slate-300">
                {{ itemToDelete.port === '0' || itemToDelete.port === 0 ? t('access_control.all_ports') : itemToDelete.port }}
              </span>
            </div>
            <div class="flex justify-between">
              <span class="font-medium text-slate-700 dark:text-slate-400">{{ t('access_control.list_type') }}</span>
              <span class="text-slate-900 dark:text-slate-300">
                {{ listType === 'black_list' ? t('access_control.blacklist') : t('access_control.whitelist') }}
              </span>
            </div>
          </div>
        </div>

        <div class="border rounded-lg p-3 bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800">
          <div class="flex items-start">
            <font-awesome-icon icon="fa-solid fa-triangle-exclamation" class="mt-0.5 mr-2 text-red-400" />
            <p class="text-sm text-red-700 dark:text-red-300">{{ t('access_control.delete_warning') }}</p>
          </div>
        </div>

        <div class="flex justify-end space-x-3 pt-2">
          <button @click="handleDeleteCancel" class="px-4 py-2 rounded-lg transition-colors ng-btn-ghost border border-slate-200 dark:border-slate-700">
            {{ t('access_control.cancel') }}
          </button>
          <button @click="handleDeleteConfirm" :disabled="isSubmitting" :class="['px-4 py-2 rounded-lg transition-colors', isSubmitting ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-red-600 text-white hover:bg-red-700']">
            {{ t('access_control.delete') }}
          </button>
        </div>
      </div>
    </Dialog>
  </div>
</template>
