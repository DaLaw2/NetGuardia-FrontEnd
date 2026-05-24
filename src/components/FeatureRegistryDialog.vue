<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import Dialog from '@/components/Dialog.vue'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'

interface FeatureEntry {
  name: string
  value_type?: string
  unit?: string | null
  description?: string | null
  stability?: string
}

interface FeatureRegistry {
  count: number
  entries: FeatureEntry[]
}

const props = defineProps<{ isOpen: boolean }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const { get } = useApi()

const data = ref<FeatureRegistry | null>(null)
const isLoading = ref(false)
const lastError = ref<string | null>(null)
const filter = ref('')

watch(() => props.isOpen, async (open) => {
  if (!open || data.value) return
  isLoading.value = true
  lastError.value = null
  try {
    data.value = await get<FeatureRegistry>(urls.byo.featureRegistry)
  } catch (err) {
    lastError.value = err instanceof Error ? err.message : String(err)
  } finally {
    isLoading.value = false
  }
})

const filtered = computed(() => {
  if (!data.value) return []
  const q = filter.value.trim().toLowerCase()
  const entries = registryEntries.value
  if (!q) return entries
  return entries.filter((entry) => {
    const haystack = [
      entry.name,
      entry.value_type ?? '',
      entry.unit ?? '',
      entry.description ?? '',
      entry.stability ?? '',
    ].join(' ').toLowerCase()
    return haystack.includes(q)
  })
})

const registryEntries = computed<FeatureEntry[]>(() => {
  if (!data.value) return []
  return data.value.entries
})

async function copyAll() {
  if (!data.value) return
  await navigator.clipboard.writeText(registryEntries.value.map((entry) => entry.name).join('\n'))
}
</script>

<template>
  <Dialog :is-open="isOpen" :title="t('feature_registry.title')" size="md" @close="emit('close')">
    <div class="space-y-3 overflow-hidden flex flex-col">
      <p class="text-xs text-slate-500 dark:text-slate-400">
        {{ t('feature_registry.intro') }}
      </p>

      <div class="flex items-center gap-2">
        <div class="flex-1 flex items-center gap-2 px-3 py-1.5 bg-slate-50 dark:bg-slate-800/60 rounded border border-slate-200 dark:border-slate-700">
          <font-awesome-icon icon="fa-solid fa-magnifying-glass" class="text-slate-400 text-[10px]" />
          <input
            v-model="filter"
            :placeholder="t('feature_registry.search_placeholder')"
            class="flex-1 bg-transparent text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none"
          />
          <span class="text-xs text-slate-400 font-mono">{{ filtered.length }}/{{ data?.count ?? 0 }}</span>
        </div>
        <button
          @click="copyAll"
          :disabled="!data || isLoading"
          class="px-3 py-1.5 text-xs font-medium rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 transition-colors disabled:opacity-50 flex items-center gap-1.5"
        >
          <font-awesome-icon icon="fa-regular fa-copy" class="text-[10px]" />
          {{ t('feature_registry.copy_all') }}
        </button>
      </div>

      <div v-if="isLoading" class="space-y-1">
        <div v-for="i in 8" :key="i" class="ng-skeleton h-4 w-full" />
      </div>

      <div v-else-if="lastError" class="text-xs text-red-500 font-mono">{{ lastError }}</div>

      <div v-else-if="data" class="overflow-y-auto max-h-[50vh] rounded border border-slate-200 dark:border-slate-700">
        <ul class="divide-y divide-slate-100 dark:divide-slate-800/60">
          <li
            v-for="feature in filtered"
            :key="feature.name"
            class="px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 hover:bg-blue-500/5"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="font-mono truncate">{{ feature.name }}</span>
              <span v-if="feature.stability" class="text-[10px] uppercase tracking-wider text-slate-400">
                {{ t(`feature_registry.stability.${feature.stability}`, feature.stability) }}
              </span>
            </div>
            <div v-if="feature.description || feature.unit || feature.value_type" class="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
              <span v-if="feature.value_type" class="font-mono">{{ feature.value_type }}</span>
              <span v-if="feature.unit" class="font-mono">{{ feature.unit }}</span>
              <span v-if="feature.description" class="truncate">{{ feature.description }}</span>
            </div>
          </li>
          <li v-if="filtered.length === 0" class="px-3 py-6 text-center text-xs text-slate-400">
            {{ t('feature_registry.no_match') }}
          </li>
        </ul>
      </div>
    </div>
  </Dialog>
</template>
