<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import MlSourcePanel from '@/components/MlSourcePanel.vue'

interface SystemConfig {
  [key: string]: Record<string, string>
}

const props = defineProps<{
  sysConfig: SystemConfig | null
  editConfig: Record<string, string>
  canWrite: boolean
}>()

const emit = defineEmits<{
  setEditValue: [key: string, value: string]
}>()

const { t } = useI18n()

const inferenceSettings = computed(() => [
  { section: 'inference', key: 'ml_inference_workers', label: t('settings.cfg_ml_inference_workers') },
  { section: 'inference', key: 'flow_cleanup_interval_secs', label: t('settings.cfg_flow_cleanup_interval_secs') },
  { section: 'inference', key: 'inference_batch_size', label: t('settings.cfg_batch_size') },
])

const inferenceBooleans = computed(() => [
  { section: 'inference', key: 'traffic_logging_mode', label: t('settings.cfg_traffic_logging') },
])

const minPacketsSettings = computed(() => [
  { section: 'inference', key: 'min_packets_for_inference', label: t('settings.cfg_min_packets', 'Min Packets for Inference') },
  { section: 'inference', key: 'ml_min_packets_floor', label: t('settings.cfg_min_packets_floor', 'ML Min Packets Floor') },
])

function getConfigValue(section: string, key: string): string {
  return (props.sysConfig as any)?.[section]?.[key] || ''
}

function getBoolValue(section: string, key: string): boolean {
  const editKey = `${section}.${key}`
  const editVal = props.editConfig[editKey]
  if (editVal !== undefined) return editVal === 'true'
  return getConfigValue(section, key) === 'true'
}

function toggleBoolValue(section: string, key: string) {
  const current = getBoolValue(section, key)
  emit('setEditValue', `${section}.${key}`, current ? 'false' : 'true')
}
</script>

<template>
  <MlSourcePanel />

  <!-- Inference -->
  <div v-if="sysConfig" class="ng-card">
    <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
      <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.inference_section') }}</h2>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
      <div v-for="s in inferenceSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
        <div class="px-4 py-2.5 flex items-center justify-between gap-4">
          <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
          <input
            v-if="canWrite"
            type="text"
            :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
            @input="emit('setEditValue', `${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
            class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <span v-else class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ getConfigValue(s.section, s.key) || '—' }}</span>
        </div>
      </div>
      <div v-for="s in inferenceBooleans" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
        <div class="px-4 py-2.5 flex items-center justify-between gap-4">
          <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
          <button
            v-if="canWrite"
            @click="toggleBoolValue(s.section, s.key)"
            :class="['relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-slate-800',
              getBoolValue(s.section, s.key) ? 'bg-blue-500' : 'bg-slate-300 dark:bg-slate-600']"
          >
            <span
              :class="['inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-sm',
                getBoolValue(s.section, s.key) ? 'translate-x-6' : 'translate-x-1']"
            />
          </button>
          <span v-else class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ getBoolValue(s.section, s.key) ? 'On' : 'Off' }}</span>
        </div>
      </div>
    </div>
  </div>

  <!-- Min Packets -->
  <div v-if="sysConfig" class="ng-card">
    <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
      <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.min_packets_section', 'Min Packets') }}</h2>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
      <div v-for="s in minPacketsSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
        <div class="px-4 py-2.5 flex items-center justify-between gap-4">
          <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
          <input
            v-if="canWrite"
            type="text"
            :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
            @input="emit('setEditValue', `${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
            class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <span v-else class="font-mono text-sm text-slate-800 dark:text-slate-200">{{ getConfigValue(s.section, s.key) || '—' }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
