<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import { getCountryName } from '@/data/countries'
import Skeleton from '@/components/Skeleton.vue'
import CountryPicker from '@/components/CountryPicker.vue'

const { t, locale } = useI18n()
const authStore = useAuthStore()
const toastStore = useToastStore()
const { get, put, del } = useApi()

const blockedCountries = ref<string[]>([])
const isLoading = ref(true)
const error = ref('')
const pickerOpen = ref(false)

async function loadBlocked() {
  isLoading.value = true
  try {
    const data = await get<{ blocked_countries: string[] }>(urls.acl.geo.blocked)
    blockedCountries.value = data.blocked_countries || []
  } catch (err) {
    console.error('Failed to load geo blocks:', err)
    toastStore.error(t('geo_block.load_failed'))
  } finally {
    isLoading.value = false
  }
}

onMounted(() => { loadBlocked() })

async function handleAddCountries(codes: string[]) {
  const newCodes = codes.filter(c => !blockedCountries.value.includes(c))
  if (newCodes.length === 0) return

  error.value = ''
  try {
    await put(urls.acl.geo.block, { country_codes: newCodes })
    toastStore.success(t('geo_block.blocked_success', { codes: newCodes.join(', ') }))
    loadBlocked()
  } catch (err: any) {
    error.value = err.message
    toastStore.error(err.message)
  }
}

async function handleUnblock(code: string) {
  try {
    await del(urls.acl.geo.unblock, { country_codes: [code] })
    toastStore.success(t('geo_block.unblocked_success', { code }))
    loadBlocked()
  } catch (err: any) {
    error.value = err.message
    toastStore.error(err.message)
  }
}
</script>

<template>
  <div class="space-y-4">
    <div>
      <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('geo_block.title') }}</h1>
      <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('geo_block.subtitle') }}</p>
    </div>

    <!-- Add new block - admin only -->
    <div v-if="authStore.hasPermission('geo_block', 'write')" class="ng-card p-4">
      <div class="flex items-center gap-2">
        <button
          @click="pickerOpen = true"
          class="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded transition-colors inline-flex items-center gap-2"
        >
          <font-awesome-icon icon="fa-solid fa-plus" class="text-xs" />
          {{ t('geo_block.add_countries', 'Add Countries') }}
        </button>
      </div>
      <p v-if="error" class="text-sm text-red-600 dark:text-red-400 mt-2">{{ error }}</p>
    </div>

    <!-- Country Picker Dialog -->
    <CountryPicker
      :is-open="pickerOpen"
      :selected-codes="blockedCountries"
      multi-select
      :title="t('geo_block.select_countries', 'Select Countries to Block')"
      @close="pickerOpen = false"
      @select="handleAddCountries"
    />

    <!-- Blocked list -->
    <Skeleton v-if="isLoading" type="table" :columns="2" :rows="3" />
    <div v-else-if="blockedCountries.length === 0" class="ng-card p-12 text-center">
      <div class="text-slate-700 dark:text-slate-300 text-lg font-medium mb-2">{{ t('geo_block.no_blocks') }}</div>
      <p class="text-slate-500 dark:text-slate-400 text-sm">{{ t('geo_block.no_blocks_desc') }}</p>
    </div>
    <div v-else class="ng-card p-4">
      <div class="text-xs text-slate-500 dark:text-slate-400 mb-3">{{ t('geo_block.blocked_count', { count: blockedCountries.length }) }}</div>
      <div class="flex flex-wrap gap-2">
        <span
          v-for="code in [...blockedCountries].sort()"
          :key="code"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 dark:bg-slate-700 rounded text-sm text-slate-800 dark:text-slate-200"
        >
          <span :class="`fi fi-${code.toLowerCase()}`" />
          <span class="text-xs text-slate-600 dark:text-slate-300">{{ getCountryName(code, locale) }}</span>
          <span class="font-mono text-xs text-slate-400 dark:text-slate-500">{{ code }}</span>
          <button
            v-if="authStore.hasPermission('geo_block', 'write')"
            @click="handleUnblock(code)"
            class="text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors ml-1"
            :title="t('geo_block.unblock_title', { code })"
          >
            &times;
          </button>
        </span>
      </div>
    </div>
  </div>
</template>
