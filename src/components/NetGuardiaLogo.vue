<script setup lang="ts">
withDefaults(defineProps<{
  variant?: 'icon' | 'full' | 'wordmark'
  size?: 'sm' | 'md' | 'lg'
}>(), {
  variant: 'full',
  size: 'md',
})

const iconSizes = { sm: 24, md: 32, lg: 40 }
const textClasses = { sm: 'text-sm', md: 'text-lg', lg: 'text-xl' }
</script>

<template>
  <div class="flex items-center gap-2.5" :class="variant === 'icon' ? 'justify-center' : ''">
    <!-- Icon: extracted from original netguardia.svg, background removed -->
    <svg
      v-if="variant !== 'wordmark'"
      :width="iconSizes[size]"
      :height="iconSizes[size]"
      viewBox="25 20 110 110"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      class="flex-shrink-0"
    >
      <!-- Hexagon -->
      <path d="M109.589 28.7502L126.367 57.8102L109.589 86.8709L76.0324 86.8708L59.2546 57.8107L76.0326 28.75L109.589 28.7502Z" stroke="#3B82F6" stroke-width="2.5"/>
      <!-- Center dot -->
      <circle cx="80" cy="80" r="7" fill="#3B82F6"/>
      <!-- Orbit ring -->
      <circle cx="80" cy="80" r="16.5" stroke="#60A5FA" stroke-opacity="0.5"/>
      <!-- Radiating lines -->
      <line x1="79" y1="44" x2="79" y2="28" stroke="#3B82F6" stroke-opacity="0.4" stroke-width="2" stroke-linecap="round"/>
      <line x1="110.677" y1="61.134" x2="124.533" y2="53.134" stroke="#3B82F6" stroke-opacity="0.4" stroke-width="2" stroke-linecap="round"/>
      <line x1="111.677" y1="97.134" x2="125.533" y2="105.134" stroke="#3B82F6" stroke-opacity="0.4" stroke-width="2" stroke-linecap="round"/>
      <line x1="81" y1="116" x2="81" y2="132" stroke="#3B82F6" stroke-opacity="0.4" stroke-width="2" stroke-linecap="round"/>
      <line x1="49.3231" y1="98.866" x2="35.4667" y2="106.866" stroke="#3B82F6" stroke-opacity="0.4" stroke-width="2" stroke-linecap="round"/>
      <line x1="48.3231" y1="62.866" x2="34.4667" y2="54.866" stroke="#3B82F6" stroke-opacity="0.4" stroke-width="2" stroke-linecap="round"/>
    </svg>

    <!-- Text -->
    <span
      v-if="variant !== 'icon'"
      :class="[textClasses[size], 'font-bold tracking-tight text-blue-500 whitespace-nowrap']"
    >
      NetGuardia
    </span>
  </div>
</template>
