<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import Skeleton from '@/components/Skeleton.vue'
import FormattedTimestamp from '@/components/FormattedTimestamp.vue'

interface XdpMode {
  ingress_mode: string
  egress_mode: string
}

withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })

const { t } = useI18n()
const { get } = useApi()

const xdpMode = ref<XdpMode | null>(null)
const bootTime = ref<number | string | null>(null)
const isLoading = ref(true)

onMounted(async () => {
  isLoading.value = true
  try {
    const [xdp, bt] = await Promise.all([
      get<XdpMode>(urls.system.xdpMode),
      get<number | string | null>(urls.system.bootTime).catch(() => null),
    ])
    xdpMode.value = xdp
    bootTime.value = bt
  } catch (err) {
    console.error('Failed to load system info:', err)
  } finally {
    isLoading.value = false
  }
})
</script>

<template>
  <div class="space-y-4">
    <div v-if="!embedded">
      <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('system_info.title') }}</h1>
      <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('system_info.subtitle') }}</p>
    </div>

    <Skeleton v-if="isLoading" type="table" :columns="2" :rows="3" />

    <div v-else class="space-y-4">
      <!-- Engine Mode -->
      <div class="ng-card">
        <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50 flex items-center gap-2">
          <font-awesome-icon icon="fa-solid fa-microchip" class="text-xs text-blue-500" />
          <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('system_info.xdp_mode') }}</h2>
        </div>
        <div class="divide-y divide-slate-200 dark:divide-slate-700">
          <div class="px-4 py-3 flex items-center justify-between">
            <span class="text-sm text-slate-500 dark:text-slate-400">Ingress</span>
            <span :class="['font-mono text-sm px-2 py-0.5 rounded', xdpMode?.ingress_mode === 'drv' ? 'bg-emerald-500/10 text-emerald-500/60' : 'bg-amber-500/10 text-amber-600 dark:text-amber-600 dark:text-amber-400']">
              {{ xdpMode?.ingress_mode === 'drv' ? 'Native' : xdpMode?.ingress_mode === 'skb' ? 'Compatible' : xdpMode?.ingress_mode || '\u2014' }}
            </span>
          </div>
          <div class="px-4 py-3 flex items-center justify-between">
            <span class="text-sm text-slate-500 dark:text-slate-400">Egress</span>
            <span :class="['font-mono text-sm px-2 py-0.5 rounded', xdpMode?.egress_mode === 'drv' ? 'bg-emerald-500/10 text-emerald-500/60' : 'bg-amber-500/10 text-amber-600 dark:text-amber-600 dark:text-amber-400']">
              {{ xdpMode?.egress_mode === 'drv' ? 'Native' : xdpMode?.egress_mode === 'skb' ? 'Compatible' : xdpMode?.egress_mode || '\u2014' }}
            </span>
          </div>
        </div>
      </div>

      <!-- Boot Time -->
      <div v-if="bootTime" class="ng-card">
        <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50 flex items-center gap-2">
          <font-awesome-icon icon="fa-solid fa-clock" class="text-xs text-blue-500" />
          <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('system_info.boot_time') }}</h2>
        </div>
        <div class="px-4 py-3">
          <FormattedTimestamp
            :value="bootTime"
            format="both"
            class="text-sm text-slate-700 dark:text-slate-300"
          />
        </div>
      </div>

    </div>
  </div>
</template>
