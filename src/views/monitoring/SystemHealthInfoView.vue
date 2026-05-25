<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import SystemHealthView from './SystemHealthView.vue'
import SystemInfoView from '@/views/system/SystemInfoView.vue'

const { t } = useI18n()
</script>

<template>
  <div class="space-y-4">
    <div>
      <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('nav.system_health') }}</h1>
      <p class="ng-page-subtitle text-slate-500">{{ t('system_health_info.subtitle') }}</p>
    </div>

    <SystemHealthView :embedded="true" />
    <SystemInfoView :embedded="true" />
  </div>
</template>
