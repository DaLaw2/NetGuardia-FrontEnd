<script setup lang="ts">
import { useToastStore, type ToastType } from '@/stores/toast'

const toastStore = useToastStore()

const typeConfig: Record<ToastType, { icon: string; color: string; border: string }> = {
  success: { icon: 'fa-solid fa-circle-check', color: 'text-emerald-400', border: 'border-emerald-500/30' },
  error: { icon: 'fa-solid fa-circle-xmark', color: 'text-red-400', border: 'border-red-500/30' },
  warning: { icon: 'fa-solid fa-triangle-exclamation', color: 'text-amber-400', border: 'border-amber-500/30' },
  info: { icon: 'fa-solid fa-circle-info', color: 'text-blue-400', border: 'border-blue-500/30' },
}
</script>

<template>
  <div class="fixed top-4 right-4 z-[9999] flex flex-col gap-2 pointer-events-none">
    <TransitionGroup
      enter-active-class="transition-all duration-200 ease-out"
      enter-from-class="opacity-0 translate-x-10"
      enter-to-class="opacity-100 translate-x-0"
      leave-active-class="transition-all duration-200 ease-in"
      leave-from-class="opacity-100 translate-x-0"
      leave-to-class="opacity-0 translate-x-10"
    >
      <div
        v-for="t in toastStore.toasts"
        :key="t.id"
        :class="[
          'pointer-events-auto flex items-center gap-2 px-4 py-2.5 rounded-md border shadow-lg backdrop-blur-sm bg-slate-800 max-w-sm',
          typeConfig[t.type].border,
        ]"
      >
        <font-awesome-icon :icon="typeConfig[t.type].icon" :class="[typeConfig[t.type].color, 'text-sm flex-shrink-0']" />
        <span class="text-sm text-slate-200 flex-1">{{ t.message }}</span>
        <button
          @click="toastStore.remove(t.id)"
          class="text-slate-500 hover:text-slate-300 transition-colors flex-shrink-0"
        >
          <font-awesome-icon icon="fa-solid fa-xmark" class="text-xs" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
