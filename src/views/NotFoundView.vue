<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const navigationCards = [
  {
    href: '/dashboard',
    icon: 'fa-solid fa-gauge-high',
    titleKey: 'not_found.dashboard_title',
    descKey: 'not_found.dashboard_desc',
    color: 'blue',
  },
  {
    href: '/statistics',
    icon: 'fa-solid fa-chart-bar',
    titleKey: 'not_found.statistics_title',
    descKey: 'not_found.statistics_desc',
    color: 'green',
  },
  {
    href: '/access-control',
    icon: 'fa-solid fa-shield-halved',
    titleKey: 'not_found.access_control_title',
    descKey: 'not_found.access_control_desc',
    color: 'red',
  },
]

const colorClasses: Record<string, { bg: string; hover: string; border: string; hoverBorder: string; hoverBg: string }> = {
  blue: {
    bg: 'bg-blue-500',
    hover: 'hover:bg-blue-600',
    border: 'border-blue-200 dark:border-blue-800',
    hoverBorder: 'hover:border-blue-300 dark:hover:border-blue-700',
    hoverBg: 'hover:bg-blue-50 dark:hover:bg-blue-900/20',
  },
  green: {
    bg: 'bg-green-500',
    hover: 'hover:bg-green-600',
    border: 'border-green-200 dark:border-green-800',
    hoverBorder: 'hover:border-green-300 dark:hover:border-green-700',
    hoverBg: 'hover:bg-green-50 dark:hover:bg-green-900/20',
  },
  red: {
    bg: 'bg-red-500',
    hover: 'hover:bg-red-600',
    border: 'border-red-200 dark:border-red-800',
    hoverBorder: 'hover:border-red-300 dark:hover:border-red-700',
    hoverBg: 'hover:bg-red-50 dark:hover:bg-red-900/20',
  },
}

function goBack() {
  window.history.back()
}
</script>

<template>
  <div class="min-h-screen bg-gradient-to-b from-gray-50 to-gray-100 dark:from-slate-900 dark:to-slate-800">
    <div class="container mx-auto px-4 py-16">
      <div class="max-w-4xl mx-auto">

        <!-- Hero -->
        <div class="text-center mb-12">
          <h1 class="text-7xl font-bold bg-gradient-to-r from-gray-700 to-gray-900 dark:from-gray-300 dark:to-gray-100 bg-clip-text text-transparent mb-4">
            404
          </h1>
          <h2 class="text-3xl font-semibold text-gray-800 dark:text-gray-200 mb-4">
            {{ t('not_found.title') }}
          </h2>
          <p class="text-lg text-gray-600 dark:text-gray-400 max-w-lg mx-auto leading-relaxed">
            {{ t('not_found.description') }}
          </p>
        </div>

        <!-- Navigation cards -->
        <div class="mb-12">
          <h3 class="text-xl font-semibold text-gray-800 dark:text-gray-200 mb-6 text-center">
            {{ t('not_found.quick_nav') }}
          </h3>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <RouterLink
              v-for="card in navigationCards"
              :key="card.href"
              :to="card.href"
              class="block"
            >
              <div
                :class="[
                  'bg-white dark:bg-slate-800 rounded-xl p-6 shadow-md border-2 transition-all duration-300 hover:shadow-lg hover:-translate-y-1 group h-full',
                  colorClasses[card.color].border,
                  colorClasses[card.color].hoverBorder,
                  colorClasses[card.color].hoverBg,
                ]"
              >
                <div class="flex items-start space-x-4">
                  <div
                    :class="[
                      'w-14 h-14 rounded-xl flex items-center justify-center transition-colors shadow-sm',
                      colorClasses[card.color].bg,
                      colorClasses[card.color].hover,
                    ]"
                  >
                    <font-awesome-icon :icon="card.icon" class="text-white text-xl" />
                  </div>
                  <div class="flex-1">
                    <h4 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2 group-hover:text-gray-700 dark:group-hover:text-gray-300 transition-colors">
                      {{ t(card.titleKey) }}
                    </h4>
                    <p class="text-gray-600 dark:text-gray-400 leading-relaxed">
                      {{ t(card.descKey) }}
                    </p>
                  </div>
                </div>
              </div>
            </RouterLink>
          </div>
        </div>

        <!-- Action buttons -->
        <div class="flex flex-col sm:flex-row gap-4 justify-center mb-12">
          <RouterLink to="/">
            <button class="w-full sm:w-auto bg-gradient-to-r from-blue-600 to-blue-700 text-white px-8 py-4 rounded-lg font-semibold hover:from-blue-700 hover:to-blue-800 transition-all duration-300 flex items-center justify-center gap-3 shadow-lg">
              <font-awesome-icon icon="fa-solid fa-house" />
              {{ t('not_found.back_home') }}
            </button>
          </RouterLink>

          <button
            @click="goBack"
            class="w-full sm:w-auto bg-gray-600 text-white px-8 py-4 rounded-lg font-semibold hover:bg-gray-700 transition-all duration-300 flex items-center justify-center gap-3 shadow-lg"
          >
            <font-awesome-icon icon="fa-solid fa-arrow-left" />
            {{ t('not_found.back_previous') }}
          </button>
        </div>

        <!-- Help section -->
        <div class="text-center">
          <div class="bg-white dark:bg-slate-800 rounded-lg p-6 shadow-sm border border-gray-200 dark:border-slate-700">
            <p class="text-gray-600 dark:text-gray-400 mb-2">
              <strong>{{ t('not_found.need_help') }}</strong>
            </p>
            <p class="text-sm text-gray-500 dark:text-gray-500">
              {{ t('not_found.help_desc') }}
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
