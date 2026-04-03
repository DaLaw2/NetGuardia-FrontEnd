<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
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

const domains = ref<string[]>([])
const isLoading = ref(true)
const newDomain = ref('')
const search = ref('')
const error = ref('')
const isDialogOpen = ref(false)

async function loadDomains() {
  isLoading.value = true
  try {
    const data = await get<{ domains: string[] }>(urls.filter.dns.blacklist)
    domains.value = data.domains || []
  } catch (err) {
    console.error('Failed to load DNS blacklist:', err)
    toastStore.error(t('dns_filter.load_failed'))
  } finally {
    isLoading.value = false
  }
}

onMounted(() => { loadDomains() })

async function handleAdd() {
  const newDomains = newDomain.value.split('\n').map(d => d.trim()).filter(d => d.length > 0)
  if (newDomains.length === 0) {
    error.value = t('dns_filter.empty_input')
    return
  }
  error.value = ''
  try {
    const data = await put<{ added?: number }>(urls.filter.dns.blacklist, { domains: newDomains })
    toastStore.success(t('dns_filter.added_success', { count: data?.added || newDomains.length }))
    newDomain.value = ''
    error.value = ''
    isDialogOpen.value = false
    loadDomains()
  } catch (err: any) {
    error.value = err.message
    toastStore.error(err.message)
  }
}

async function handleRemove(domain: string) {
  try {
    await del(urls.filter.dns.blacklist, { domains: [domain] })
    toastStore.success(t('dns_filter.removed_success', { domain }))
    loadDomains()
  } catch (err: any) {
    error.value = err.message
    toastStore.error(err.message)
  }
}

const filtered = computed(() => {
  if (!search.value) return domains.value
  return domains.value.filter(d => d.toLowerCase().includes(search.value.toLowerCase()))
})
</script>

<template>
  <div class="space-y-4">
    <!-- Header: Title + count badge + Add button -->
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-3">
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('dns_filter.title') }}</h1>
        <span
          v-if="!isLoading && domains.length > 0"
          class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300"
        >
          {{ domains.length }}
        </span>
      </div>
      <button
        v-if="authStore.hasPermission('dns_filter', 'write')"
        @click="isDialogOpen = true; newDomain = ''; error = ''"
        class="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2"
      >
        <font-awesome-icon icon="fa-solid fa-plus" class="text-xs" />
        {{ t('dns_filter.add_domain_btn') }}
      </button>
    </div>
    <p class="text-sm text-slate-500 dark:text-slate-400">{{ t('dns_filter.subtitle') }}</p>

    <!-- Search bar -->
    <div>
      <input
        v-model="search"
        type="text"
        :placeholder="t('dns_filter.search_placeholder')"
        class="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
    </div>

    <!-- Domain list -->
    <Skeleton v-if="isLoading" type="table" :columns="2" :rows="5" />
    <div v-else-if="domains.length === 0" class="ng-card p-12 text-center">
      <div class="text-slate-700 dark:text-slate-300 text-lg font-medium mb-2">{{ t('dns_filter.no_domains') }}</div>
      <p class="text-slate-500 dark:text-slate-400 text-sm">{{ t('dns_filter.no_domains_desc') }}</p>
    </div>
    <div v-else class="ng-card overflow-hidden">
      <div class="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800/50">
        {{ t('dns_filter.total_domains', { total: domains.length }) }}
        <template v-if="search">{{ t('dns_filter.filtered_count', { count: filtered.length }) }}</template>
      </div>
      <div class="max-h-[600px] overflow-y-auto divide-y divide-slate-200/50 dark:divide-slate-700/50">
        <div
          v-for="domain in filtered"
          :key="domain"
          class="flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors"
        >
          <span class="font-mono text-sm text-slate-700 dark:text-slate-300">{{ domain }}</span>
          <button
            v-if="authStore.hasPermission('dns_filter', 'write')"
            @click="handleRemove(domain)"
            class="text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-900/20"
            :title="t('dns_filter.remove')"
          >
            <font-awesome-icon icon="fa-solid fa-trash" class="text-xs" />
          </button>
        </div>
      </div>
    </div>

    <!-- Add Domains Dialog -->
    <Dialog
      :is-open="isDialogOpen"
      :title="t('dns_filter.add_domain_label')"
      @close="isDialogOpen = false; error = ''"
    >
      <div class="space-y-4">
        <div>
          <textarea
            v-model="newDomain"
            :placeholder="t('dns_filter.placeholder')"
            class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-lg text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono resize-y"
            rows="5"
          />
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1.5">{{ t('dns_filter.one_per_line') }}</p>
        </div>
        <p v-if="error" class="text-sm text-red-600 dark:text-red-400">{{ error }}</p>
        <div class="flex justify-end">
          <button
            @click="handleAdd"
            class="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded-lg transition-colors"
          >
            {{ t('dns_filter.add_domain_btn') }}
          </button>
        </div>
      </div>
    </Dialog>
  </div>
</template>
