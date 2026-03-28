<script setup lang="ts">
withDefaults(defineProps<{
  type?: 'card' | 'table' | 'chart' | 'stat-row'
  columns?: number
  rows?: number
  height?: string
  count?: number
}>(), {
  type: 'card',
  columns: 5,
  rows: 5,
  height: 'h-64',
  count: 4,
})
</script>

<template>
  <!-- Card skeleton -->
  <div v-if="type === 'card'" class="ng-card p-3">
    <div class="ng-skeleton h-3 w-16 mb-3" />
    <div class="ng-skeleton h-8 w-24 mb-2" />
    <div class="ng-skeleton h-3 w-20" />
  </div>

  <!-- Table skeleton -->
  <div v-else-if="type === 'table'" class="ng-card overflow-hidden">
    <table class="w-full text-sm">
      <thead>
        <tr class="border-b border-slate-200 dark:border-slate-800/50">
          <th v-for="i in columns" :key="i" class="text-left px-3 py-2">
            <div class="ng-skeleton h-3 w-12" />
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in rows" :key="r" class="border-b border-slate-200 dark:border-slate-800/30">
          <td v-for="c in columns" :key="c" class="px-3 py-2">
            <div :class="['ng-skeleton h-3', c === 1 ? 'w-16' : 'w-20']" />
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- Chart skeleton -->
  <div v-else-if="type === 'chart'" class="ng-card p-3">
    <div class="ng-skeleton h-4 w-32 mb-4" />
    <div :class="['ng-skeleton w-full', height]" />
  </div>

  <!-- Stat row skeleton -->
  <div v-else-if="type === 'stat-row'" class="grid grid-cols-2 lg:grid-cols-4 gap-4">
    <div v-for="i in count" :key="i" class="ng-card p-3">
      <div class="ng-skeleton h-3 w-16 mb-3" />
      <div class="ng-skeleton h-8 w-24 mb-2" />
      <div class="ng-skeleton h-3 w-20" />
    </div>
  </div>
</template>
