<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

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

const networkSettings = computed(() => [
  { section: 'network', key: 'ingress_interface', label: t('settings.cfg_ingress') },
  { section: 'network', key: 'egress_interface', label: t('settings.cfg_egress') },
  { section: 'network', key: 'refresh_interval', label: t('settings.cfg_refresh_interval') },
])

function getConfigValue(section: string, key: string): string {
  return (props.sysConfig as any)?.[section]?.[key] || ''
}
</script>

<template>
  <div v-if="sysConfig" class="ng-card">
    <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
      <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.configuration') }}</h2>
      <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{{ t('settings.config_desc') }}</p>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
      <div v-for="s in networkSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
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
