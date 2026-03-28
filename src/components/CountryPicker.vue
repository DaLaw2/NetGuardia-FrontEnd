<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Dialog from './Dialog.vue'
import { countries, getCountryName } from '@/data/countries'

const props = withDefaults(defineProps<{
  isOpen: boolean
  selectedCodes?: string[]
  multiSelect?: boolean
  title?: string
}>(), {
  selectedCodes: () => [],
  multiSelect: false,
})

const emit = defineEmits<{
  close: []
  select: [codes: string[]]
}>()

const { t, locale } = useI18n()
const search = ref('')
const pendingCodes = ref<string[]>([])

// Reset on open
watch(() => props.isOpen, (open) => {
  if (open) {
    search.value = ''
    pendingCodes.value = [...props.selectedCodes]
  }
})

const filtered = computed(() => {
  if (!search.value.trim()) return countries
  const q = search.value.trim().toLowerCase()
  return countries.filter((c) => {
    const name = getCountryName(c.code, locale.value).toLowerCase()
    return name.includes(q) || c.code.toLowerCase().includes(q) || c.name_en.toLowerCase().includes(q)
  })
})

function handleItemClick(code: string) {
  if (props.multiSelect) {
    const idx = pendingCodes.value.indexOf(code)
    if (idx >= 0) pendingCodes.value.splice(idx, 1)
    else pendingCodes.value.push(code)
  } else {
    emit('select', [code])
    emit('close')
  }
}

function handleConfirm() {
  emit('select', pendingCodes.value)
  emit('close')
}

function isSelected(code: string): boolean {
  return props.multiSelect ? pendingCodes.value.includes(code) : props.selectedCodes.includes(code)
}
</script>

<template>
  <Dialog :is-open="isOpen" :title="title || t('country_picker.title')" size="lg" @close="emit('close')">
    <div class="flex flex-col" style="height: calc(85vh - 12rem);">
      <!-- Search (fixed top) -->
      <div class="flex-shrink-0 pb-3">
        <div class="relative">
          <font-awesome-icon icon="fa-solid fa-magnifying-glass" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm" />
          <input
            v-model="search"
            type="text"
            :placeholder="t('country_picker.search_placeholder')"
            class="ng-input !pl-9 !pr-8 !rounded-lg"
          />
          <button v-if="search" @click="search = ''" class="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-300">
            <font-awesome-icon icon="fa-solid fa-xmark" class="text-sm" />
          </button>
        </div>
        <div v-if="multiSelect" class="text-xs text-slate-500 dark:text-slate-400 mt-2">
          {{ t('country_picker.selected_count', { count: pendingCodes.length }) }}
        </div>
      </div>

      <!-- Grid (scrollable middle) -->
      <div class="flex-1 overflow-y-auto -mx-1 px-1 min-h-0">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          <button
            v-for="country in filtered"
            :key="country.code"
            @click="handleItemClick(country.code)"
            :class="[
              'flex items-center gap-2.5 px-3 py-2 rounded-lg border text-left transition-colors',
              isSelected(country.code)
                ? 'bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30'
                : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-700/50',
            ]"
          >
            <div
              v-if="multiSelect"
              :class="[
                'flex-shrink-0 w-4 h-4 rounded border flex items-center justify-center',
                isSelected(country.code) ? 'bg-blue-500 border-blue-500 text-white' : 'border-slate-300 dark:border-slate-600',
              ]"
            >
              <font-awesome-icon v-if="isSelected(country.code)" icon="fa-solid fa-check" class="text-[10px]" />
            </div>
            <span :class="`fi fi-${country.code.toLowerCase()} flex-shrink-0 text-lg`" />
            <div class="flex flex-col min-w-0">
              <span class="text-sm text-slate-900 dark:text-slate-100">{{ getCountryName(country.code, locale) }}</span>
              <span class="font-mono text-xs text-slate-400 dark:text-slate-500">{{ country.code }}</span>
            </div>
          </button>
        </div>

        <div v-if="filtered.length === 0" class="py-8 text-center text-sm text-slate-400">
          {{ t('country_picker.no_results') }}
        </div>
      </div>

      <!-- Confirm (fixed bottom) -->
      <div v-if="multiSelect" class="flex-shrink-0 flex justify-end pt-3 border-t border-slate-200 dark:border-slate-700 mt-3">
        <button @click="handleConfirm" class="ng-btn ng-btn-primary">
          {{ t('country_picker.add_selected') }}
          <template v-if="pendingCodes.length > 0"> ({{ pendingCodes.length }})</template>
        </button>
      </div>
    </div>
  </Dialog>
</template>
