<script setup lang="ts">
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useThemeStore } from '@/stores/theme'
import TrafficMapView from './TrafficMapView.vue'
import AttackMapView from './AttackMapView.vue'

const { t } = useI18n()
const themeStore = useThemeStore()
const isDark = computed(() => themeStore.isDark)

const activeTab = ref<'traffic' | 'attack'>('traffic')
</script>

<template>
  <div class="space-y-4">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('nav.map') }}</h1>
        <p class="ng-page-subtitle text-slate-500">{{ activeTab === 'traffic' ? t('traffic_map.subtitle') : t('attack_map.subtitle') }}</p>
      </div>
    </div>

    <!-- Tabs -->
    <div :class="['flex gap-1 p-1 rounded-lg w-fit', isDark ? 'bg-slate-800/60' : 'bg-slate-100']">
      <button
        @click="activeTab = 'traffic'"
        :class="[
          'px-4 py-1.5 text-sm font-medium rounded-md transition-all',
          activeTab === 'traffic'
            ? isDark ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' : 'bg-white text-blue-600 shadow-sm'
            : isDark ? 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200' : 'text-slate-600 hover:text-slate-800',
        ]"
      >
        <font-awesome-icon icon="fa-solid fa-map-marked-alt" class="mr-1.5 text-xs" />
        {{ t('traffic_map.title') }}
      </button>
      <button
        @click="activeTab = 'attack'"
        :class="[
          'px-4 py-1.5 text-sm font-medium rounded-md transition-all',
          activeTab === 'attack'
            ? isDark ? 'bg-red-500/15 text-red-600 dark:text-red-400' : 'bg-white text-red-600 shadow-sm'
            : isDark ? 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200' : 'text-slate-600 hover:text-slate-800',
        ]"
      >
        <font-awesome-icon icon="fa-solid fa-earth-americas" class="mr-1.5 text-xs" />
        {{ t('attack_map.title') }}
      </button>
    </div>

    <!-- Content -->
    <KeepAlive>
      <TrafficMapView v-if="activeTab === 'traffic'" :embedded="true" />
      <AttackMapView v-else :embedded="true" />
    </KeepAlive>
  </div>
</template>
