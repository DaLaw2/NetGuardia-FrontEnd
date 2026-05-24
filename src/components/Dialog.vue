<script setup lang="ts">
defineProps<{
  isOpen: boolean
  title: string
  size?: 'sm' | 'md' | 'lg'
}>()

const emit = defineEmits<{
  close: []
}>()

const sizeClasses: Record<string, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
}
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition-opacity duration-300"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition-opacity duration-200"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div v-if="isOpen" class="fixed inset-0 z-[70]">
        <!-- Overlay -->
        <div class="fixed inset-0 bg-black/50 backdrop-blur-sm" @click="emit('close')" />

        <!-- Panel -->
        <div class="fixed inset-0 flex items-center justify-center p-4">
          <Transition
            enter-active-class="transition-all duration-300"
            enter-from-class="opacity-0 scale-95"
            enter-to-class="opacity-100 scale-100"
            leave-active-class="transition-all duration-200"
            leave-from-class="opacity-100 scale-100"
            leave-to-class="opacity-0 scale-95"
          >
            <div
              v-if="isOpen"
              :class="[sizeClasses[size || 'md'], 'w-full bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800/60 rounded-lg shadow-xl p-6']"
              @click.stop
            >
              <!-- Header -->
              <div class="flex items-center justify-between mb-4">
                <h3 class="text-lg font-semibold text-slate-900 dark:text-slate-100">{{ title }}</h3>
                <button
                  @click="emit('close')"
                  class="text-slate-400 hover:text-slate-300 transition-colors p-1 rounded"
                  aria-label="Close"
                >
                  <font-awesome-icon icon="fa-solid fa-xmark" class="text-sm" />
                </button>
              </div>

              <!-- Content -->
              <div class="max-h-[calc(85vh-5rem)] overflow-hidden flex flex-col">
                <slot />
              </div>
            </div>
          </Transition>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
