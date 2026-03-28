<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{
  error: Error | null
}>()

const emit = defineEmits<{
  reset: []
}>()

const { t } = useI18n()

function goHome() {
  window.location.href = '/'
}
</script>

<template>
  <div class="fixed inset-0 flex items-center justify-center bg-slate-900 z-[9999]">
    <div class="bg-slate-800 border border-slate-700 rounded-md p-6 max-w-md w-full mx-4">
      <div class="flex items-center gap-3 mb-4">
        <font-awesome-icon icon="fa-solid fa-triangle-exclamation" class="text-red-400 text-2xl" />
        <h2 class="text-xl font-semibold text-slate-100">{{ t('error.title') }}</h2>
      </div>
      <div class="mb-6">
        <p class="text-slate-400 text-sm mb-3">{{ t('error.description') }}</p>
        <div class="bg-red-500/10 border border-red-500/30 rounded-md p-3">
          <code class="text-red-400 text-sm break-all">
            {{ error ? error.toString() : t('error.fallback') }}
          </code>
        </div>
      </div>
      <div class="flex justify-end gap-3">
        <button
          @click="goHome"
          class="px-4 py-2 text-sm rounded bg-slate-700 text-slate-300 hover:bg-slate-600 transition-colors"
        >
          {{ t('error.go_home') }}
        </button>
        <button
          @click="emit('reset')"
          class="px-4 py-2 text-sm font-medium rounded bg-blue-500 hover:bg-blue-600 text-white transition-colors"
        >
          {{ t('error.try_again') }}
        </button>
      </div>
    </div>
  </div>
</template>
