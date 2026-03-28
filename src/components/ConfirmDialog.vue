<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import Dialog from './Dialog.vue'

const { variant, loading } = withDefaults(defineProps<{
  isOpen: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'danger' | 'warning'
  loading?: boolean
}>(), {
  variant: 'danger',
  loading: false,
})

const emit = defineEmits<{
  close: []
  confirm: []
}>()

const { t } = useI18n()

const confirmClasses: Record<string, string> = {
  danger: 'bg-red-500 hover:bg-red-600 focus:ring-red-500 text-white disabled:opacity-50',
  warning: 'bg-amber-500 hover:bg-amber-600 focus:ring-amber-500 text-white disabled:opacity-50',
}
</script>

<template>
  <Dialog :is-open="isOpen" :title="title" size="sm" @close="emit('close')">
    <p class="text-sm text-slate-500 dark:text-slate-500 mb-6">{{ message }}</p>
    <div class="flex justify-end gap-3">
      <button
        @click="emit('close')"
        :disabled="loading"
        class="px-4 py-2 text-sm rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors"
      >
        {{ cancelLabel ?? t('common.cancel') }}
      </button>
      <button
        @click="emit('confirm')"
        :disabled="loading"
        :class="['px-4 py-2 text-sm font-medium rounded transition-colors flex items-center gap-2', confirmClasses[variant]]"
      >
        <svg v-if="loading" class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
        {{ confirmLabel ?? t('common.confirm') }}
      </button>
    </div>
  </Dialog>
</template>
