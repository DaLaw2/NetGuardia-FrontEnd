<script setup lang="ts">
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
    await put(url, `${newIp.value.trim()}:${portToSend}`)
    toast.success(t('access_control.add_success', { entry: `${newIp.value.trim()}:${blockAllPorts.value ? '*' : portToSend}` }))
    handleModalClose()
    acStore.refreshData(isIPv6.value, listType.value)
  } catch (err: any) {
    toast.error(t('access_control.add_failed', { error: err.message }))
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
  const formattedIp = isIPv6.value ? `[${ip}]` : ip
  const url = isIPv6.value
    ? urls.acl.ipv6('source', listType.value === 'white_list' ? 'whitelist' : 'blacklist')
    : urls.acl.ipv4('source', listType.value === 'white_list' ? 'whitelist' : 'blacklist')

  isSubmitting.value = true
  try {
    await del(url, `${formattedIp}:${port}`)
    toast.success(t('access_control.delete_success', { entry: `${formattedIp}:${port === '0' || port === 0 ? '*' : port}` }))
    acStore.refreshData(isIPv6.value, listType.value)
  } catch (err: any) {
    toast.error(t('access_control.delete_failed', { error: err.message }))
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
  <div class="space-y-6">
    <!-- Page Header -->
    <div class="mb-8">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('access_control.title') }}</h1>
          <p class="text-gray-600 dark:text-gray-400">{{ t('access_control.subtitle') }}</p>
        </div>
      </div>
    </div>

    <!-- Stats Cards -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
      <div
        v-for="(card, idx) in [
          { title: t('access_control.unique_ips'), value: stats.uniqueIPs, icon: 'fa-solid fa-globe', color: 'bg-blue-500' },
          { title: t('access_control.total_rules'), value: stats.totalEntries, icon: 'fa-solid fa-network-wired', color: 'bg-green-500' },
          { title: t('access_control.all_ports_rules'), value: stats.allPortsEntries, icon: 'fa-solid fa-filter', color: 'bg-purple-500' },
          { title: t('access_control.specific_port_rules'), value: stats.specificPortEntries, icon: 'fa-solid fa-check', color: 'bg-orange-500' },
        ]"
        :key="idx"
        class="rounded-lg shadow-md p-6 bg-white dark:bg-gray-600"
      >
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm font-medium mb-1 text-gray-600 dark:text-gray-400">{{ card.title }}</p>
            <p class="text-2xl font-bold text-gray-900 dark:text-white">{{ card.value.toLocaleString() }}</p>
          </div>
          <div :class="[card.color, 'p-3 rounded-lg']">
            <font-awesome-icon :icon="card.icon" class="text-white text-xl" />
          </div>
        </div>
      </div>
    </div>

    <!-- Control Panel -->
    <div class="rounded-lg shadow-md p-6 mb-6 bg-white dark:bg-gray-600">
      <div class="flex flex-wrap items-center gap-4">
        <!-- Search -->
        <div class="flex-1 min-w-64">
          <div class="relative">
            <font-awesome-icon icon="fa-solid fa-search" class="absolute left-2.5 top-1/2 transform -translate-y-1/2 text-sm text-gray-400" />
            <input
              type="text"
              v-model="searchTerm"
              :placeholder="t('access_control.search_ip')"
              class="w-full pl-8 pr-3 py-1 text-sm border rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-500 text-gray-900 dark:text-gray-300 placeholder-gray-400"
            />
          </div>
        </div>

        <!-- IP Version -->
        <div class="flex items-center space-x-2">
          <span class="text-sm font-medium text-gray-600 dark:text-gray-300">{{ t('access_control.ip_version') }}</span>
          <div class="flex space-x-1">
            <button
              :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors', !isIPv6 ? 'bg-blue-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-650']"
              @click="handleIPVersionChange(false)"
            >IPv4</button>
            <button
              :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors', isIPv6 ? 'bg-blue-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-650']"
              @click="handleIPVersionChange(true)"
            >IPv6</button>
          </div>
        </div>

        <!-- List Type -->
        <div class="flex items-center space-x-2">
          <span class="text-sm font-medium text-gray-600 dark:text-gray-300">{{ t('access_control.list_type') }}</span>
          <div class="flex space-x-1">
            <button
              :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors border', listType === 'black_list' ? 'bg-red-500/10 text-red-500 border-red-500' : 'border-transparent bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-650']"
              @click="handleListTypeChange('black_list')"
            >
              <font-awesome-icon icon="fa-solid fa-ban" class="mr-1" />
              Blacklist
            </button>
            <button
              :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors border', listType === 'white_list' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500' : 'border-transparent bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-650']"
              @click="handleListTypeChange('white_list')"
            >
              <font-awesome-icon icon="fa-solid fa-circle-check" class="mr-1" />
              Whitelist
            </button>
          </div>
        </div>

        <!-- Actions -->
        <div class="flex items-center space-x-2 ml-auto">
          <button
            class="px-3 py-1 rounded-lg text-sm font-medium transition-colors flex items-center space-x-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-650"
            @click="handleRefresh"
          >
            <font-awesome-icon icon="fa-solid fa-rotate-right" class="text-xs" />
            <span>{{ t('access_control.update') }}</span>
          </button>
          <button
            class="px-3 py-1 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors flex items-center space-x-1"
            @click="handleAddItemClick"
          >
            <font-awesome-icon icon="fa-solid fa-plus" class="text-xs" />
            <span>{{ t('access_control.add_rule') }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Data Table -->
    <div class="rounded-lg shadow-md overflow-hidden bg-white dark:bg-gray-600">
      <div class="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
        <div class="flex justify-between items-center">
          <h2 class="text-xl font-semibold flex items-center text-gray-900 dark:text-gray-300">
            {{ isIPv6 ? 'IPv6' : 'IPv4' }} {{ listType === 'black_list' ? t('access_control.blacklist') : t('access_control.whitelist') }}
            <div v-if="acStore.isLoading" class="ml-3">
              <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600" />
            </div>
          </h2>
          <span class="text-sm text-gray-500 dark:text-gray-400">
            {{ t('access_control.rules_count', { count: flatData.length }) }}
          </span>
        </div>
      </div>

      <div v-if="flatData.length === 0" class="p-12 text-center">
        <font-awesome-icon icon="fa-solid fa-circle-info" class="text-6xl mb-4 text-gray-300 dark:text-gray-500" />
        <h3 class="text-xl font-semibold mb-2 text-gray-700 dark:text-gray-300">
          {{ searchTerm ? t('access_control.no_match') : t('access_control.no_data') }}
        </h3>
        <p class="mb-4 text-gray-500 dark:text-gray-400">
          {{ searchTerm ? t('access_control.no_match_desc') : t('access_control.no_data_desc') }}
        </p>
        <button
          v-if="!searchTerm"
          class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          @click="handleAddItemClick"
        >
          <font-awesome-icon icon="fa-solid fa-plus" class="mr-2" />
          {{ t('access_control.add_rule') }}
        </button>
      </div>

      <div v-else class="overflow-x-auto">
        <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
          <thead class="bg-gray-50 dark:bg-gray-700">
            <tr>
              <th class="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">IP Address</th>
              <th class="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">Port</th>
              <th class="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">Action</th>
            </tr>
          </thead>
          <tbody class="divide-y bg-white dark:bg-gray-600 divide-gray-200 dark:divide-gray-700">
            <tr
              v-for="({ ip, port }, index) in flatData"
              :key="`${ip}-${port}-${index}`"
              :class="['transition-colors hover:bg-gray-50 dark:hover:bg-gray-700', listType === 'black_list' ? 'border-l-2 border-red-500/50' : 'border-l-2 border-emerald-500/50']"
            >
              <td class="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-gray-300">{{ ip }}</td>
              <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-300">
                <span :class="['inline-flex px-2 py-1 text-xs font-medium rounded-full', port === '0' || port === 0 ? 'bg-red-100 text-red-800' : 'bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-300']">
                  {{ port === '0' || port === 0 ? t('access_control.all_ports') : port }}
                </span>
              </td>
              <td class="px-6 py-4 whitespace-nowrap text-sm font-medium">
                <button
                  class="px-3 py-1 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition-colors flex items-center space-x-1"
                  @click="handleDeleteClick(ip, port)"
                >
                  <font-awesome-icon icon="fa-solid fa-trash" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Add Rule Dialog -->
    <Dialog :is-open="isModalOpen" :title="t('access_control.add_modal_title', { version: isIPv6 ? 'IPv6' : 'IPv4', list: listType === 'black_list' ? t('access_control.blacklist') : t('access_control.whitelist') })" size="md" @close="handleModalClose">
      <div class="space-y-4">
        <div>
          <label class="block text-sm font-medium mb-2 text-gray-700 dark:text-gray-300">{{ t('access_control.ip_address') }}</label>
          <input
            type="text"
            v-model="newIp"
            :placeholder="isIPv6 ? '2001:db8::' : '192.168.1.1'"
            class="w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-900 dark:text-gray-300 placeholder-gray-400"
          />
        </div>

        <div>
          <div class="flex items-center space-x-2 mb-2">
            <input
              id="block-all-ports"
              type="checkbox"
              :checked="blockAllPorts"
              @change="handleBlockAllPortsChange"
              class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
            />
            <label for="block-all-ports" class="text-sm font-medium text-gray-700 dark:text-gray-300">Block All Ports</label>
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium mb-2 text-gray-700 dark:text-gray-300">{{ t('access_control.port') }}</label>
          <input
            type="text"
            :value="blockAllPorts ? '' : newPort"
            @input="newPort = ($event.target as HTMLInputElement).value"
            placeholder="80"
            :disabled="blockAllPorts"
            :class="['w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500', blockAllPorts ? 'bg-gray-100 dark:bg-gray-600 text-gray-500 border-gray-300 dark:border-gray-600' : 'bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-900 dark:text-gray-300']"
          />
          <p v-if="blockAllPorts" class="mt-1 text-sm text-gray-500 dark:text-gray-400">{{ t('access_control.block_all_ports_desc') }}</p>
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
          <button @click="handleModalClose" class="px-4 py-2 rounded-lg transition-colors text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600">
            {{ t('access_control.cancel') }}
          </button>
          <button @click="handleAddItemSubmit" :disabled="isSubmitting" :class="['px-4 py-2 rounded-lg transition-colors', isSubmitting ? 'bg-gray-300 text-gray-500 cursor-not-allowed' : 'bg-blue-600 text-white hover:bg-blue-700']">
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

        <p class="text-gray-700 dark:text-gray-300">{{ t('access_control.confirm_delete_msg') }}</p>

        <div v-if="itemToDelete" class="border rounded-lg p-4 bg-gray-50 dark:bg-gray-700 border-gray-200 dark:border-gray-600">
          <div class="space-y-2">
            <div class="flex justify-between">
              <span class="font-medium text-gray-700 dark:text-gray-400">{{ t('access_control.col_ip') }}:</span>
              <span class="text-gray-900 dark:text-gray-300">{{ itemToDelete.ip }}</span>
            </div>
            <div class="flex justify-between">
              <span class="font-medium text-gray-700 dark:text-gray-400">{{ t('access_control.col_port') }}:</span>
              <span class="text-gray-900 dark:text-gray-300">
                {{ itemToDelete.port === '0' || itemToDelete.port === 0 ? t('access_control.all_ports') : itemToDelete.port }}
              </span>
            </div>
            <div class="flex justify-between">
              <span class="font-medium text-gray-700 dark:text-gray-400">{{ t('access_control.list_type') }}</span>
              <span class="text-gray-900 dark:text-gray-300">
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
          <button @click="handleDeleteCancel" class="px-4 py-2 rounded-lg transition-colors text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600">
            {{ t('access_control.cancel') }}
          </button>
          <button @click="handleDeleteConfirm" :disabled="isSubmitting" :class="['px-4 py-2 rounded-lg transition-colors', isSubmitting ? 'bg-gray-300 text-gray-500 cursor-not-allowed' : 'bg-red-600 text-white hover:bg-red-700']">
            {{ t('access_control.delete') }}
          </button>
        </div>
      </div>
    </Dialog>
  </div>
</template>
