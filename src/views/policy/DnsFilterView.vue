<script setup lang="ts">
import { errorMessage } from '@/utils/formatters'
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
  } catch (err) {
    error.value = errorMessage(err)
    toastStore.error(errorMessage(err))
  }
}

async function handleRemove(domain: string) {
  try {
    await del(urls.filter.dns.blacklist, { domains: [domain] })
    toastStore.success(t('dns_filter.removed_success', { domain }))
    loadDomains()
  } catch (err) {
    error.value = errorMessage(err)
    toastStore.error(errorMessage(err))
  }
}

const filtered = computed(() => {
  if (!search.value) return domains.value
  return domains.value.filter(d => d.toLowerCase().includes(search.value.toLowerCase()))
})
</script>

<template>
  <div class="space-y-4">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('dns_filter.title') }}</h1>
        <p class="ng-page-subtitle">{{ t('dns_filter.subtitle') }}</p>
      </div>
      <button
        v-if="authStore.hasPermission('dns_filter', 'write')"
        @click="isDialogOpen = true; newDomain = ''; error = ''"
        class="ng-btn ng-btn-sm ng-btn-primary"
      >
        <font-awesome-icon icon="fa-solid fa-plus" class="text-[10px]" />
        {{ t('dns_filter.add_domain_btn') }}
      </button>
    </div>

    <!-- Domain list -->
    <Skeleton v-if="isLoading" type="table" :columns="2" :rows="5" />
    <div v-else-if="domains.length === 0" class="ng-card">
      <div class="ng-empty">
        <font-awesome-icon icon="fa-solid fa-filter" class="ng-empty-icon text-slate-600" />
        <p class="ng-empty-text">{{ t('dns_filter.no_domains') }}</p>
        <p class="text-xs text-slate-500 mt-1">{{ t('dns_filter.no_domains_desc') }}</p>
      </div>
    </div>
    <div v-else class="ng-card overflow-hidden">
      <div class="ng-card-header">
        <div class="relative flex-1">
          <font-awesome-icon icon="fa-solid fa-magnifying-glass" class="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-300" />
          <input v-model="search" type="text" autocomplete="off" :placeholder="t('dns_filter.search_placeholder')" class="w-full pl-9 pr-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/50 text-slate-900 dark:text-slate-200 placeholder-slate-500 focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 focus:ring-0" />
        </div>
        <span class="text-xs text-slate-500 whitespace-nowrap">
          {{ t('dns_filter.total_domains', { total: domains.length }) }}
          <template v-if="search"> · {{ t('dns_filter.filtered_count', { count: filtered.length }) }}</template>
        </span>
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
            autocomplete="off"
            :placeholder="t('dns_filter.placeholder')"
            class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-lg text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 focus:ring-0 font-mono resize-y"
            rows="5"
          />
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1.5">{{ t('dns_filter.one_per_line') }}</p>
        </div>
        <p v-if="error" class="text-sm text-red-600 dark:text-red-400">{{ error }}</p>
        <div class="flex justify-end">
          <button
            @click="handleAdd"
            class="ng-btn ng-btn-primary"
          >
            {{ t('dns_filter.add_domain_btn') }}
          </button>
        </div>
      </div>
    </Dialog>
  </div>
</template>
