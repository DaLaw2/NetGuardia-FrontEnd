<script setup lang="ts">
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useThemeStore } from '@/stores/theme'
import SystemHealthView from '@/views/monitoring/SystemHealthView.vue'
import SystemInfoView from './SystemInfoView.vue'

const { t } = useI18n()
const themeStore = useThemeStore()
const isDark = computed(() => themeStore.isDark)

const activeTab = ref<'health' | 'info'>('health')
</script>

<template>
  <div class="space-y-4">
    <!-- Header -->
    <div>
      <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('nav.system_status') }}</h1>
      <p class="ng-page-subtitle text-slate-500">{{ activeTab === 'health' ? t('home.subtitle_health', 'System health monitoring and resource usage') : t('system_info.subtitle') }}</p>
    </div>

    <!-- Tabs -->
    <div :class="['flex gap-1 p-1 rounded-lg w-fit', isDark ? 'bg-slate-800/60' : 'bg-slate-100']">
      <button
        @click="activeTab = 'health'"
        :class="[
          'px-4 py-1.5 text-sm font-medium rounded-md transition-all',
          activeTab === 'health'
            ? isDark ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' : 'bg-white text-blue-600 shadow-sm'
            : isDark ? 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200' : 'text-slate-600 hover:text-slate-800',
        ]"
      >
        <font-awesome-icon icon="fa-solid fa-desktop" class="mr-1.5 text-xs" />
        {{ t('nav.system_health') }}
      </button>
      <button
        @click="activeTab = 'info'"
        :class="[
          'px-4 py-1.5 text-sm font-medium rounded-md transition-all',
          activeTab === 'info'
            ? isDark ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' : 'bg-white text-blue-600 shadow-sm'
            : isDark ? 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200' : 'text-slate-600 hover:text-slate-800',
        ]"
      >
        <font-awesome-icon icon="fa-solid fa-circle-info" class="mr-1.5 text-xs" />
        {{ t('nav.system_info') }}
      </button>
    </div>

    <!-- Content -->
    <KeepAlive>
      <SystemHealthView v-if="activeTab === 'health'" :embedded="true" />
      <SystemInfoView v-else :embedded="true" />
    </KeepAlive>
  </div>
</template>
