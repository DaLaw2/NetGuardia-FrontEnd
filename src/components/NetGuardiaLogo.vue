<script setup lang="ts">
withDefaults(defineProps<{
  variant?: 'icon' | 'full'
  size?: 'sm' | 'md' | 'lg'
}>(), {
  variant: 'full',
  size: 'md',
})

const iconSizes = { sm: 28, md: 34, lg: 42 }
</script>

<template>
  <div class="flex items-center" :class="variant === 'icon' ? 'justify-center' : ''">
    <!-- Full: icon + text side by side, text as HTML for crisp rendering -->
    <template v-if="variant === 'full'">
      <img
        src="/logo-icon.svg"
        alt=""
        class="block flex-shrink-0"
        style="width: 30px; height: 30px;"
      />
      <div class="ml-2.5 min-w-0">
        <div class="text-[16px] font-bold tracking-tight leading-tight">
          <span class="text-blue-500">Net</span><span class="text-slate-300 dark:text-slate-200">Guardia</span>
        </div>
        <div class="text-[9px] font-medium tracking-[0.14em] uppercase text-slate-400 dark:text-slate-500 leading-tight mt-0.5">
          Network Security
        </div>
      </div>
    </template>

    <!-- Icon only -->
    <img
      v-else
      src="/logo-icon.svg"
      alt="NetGuardia"
      :style="{ width: iconSizes[size] + 'px', height: iconSizes[size] + 'px' }"
      class="block"
    />
  </div>
</template>
