<script setup lang="ts">
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useThemeStore } from '@/stores/theme'
import UsersView from '@/views/UsersView.vue'
import GroupsView from '@/views/GroupsView.vue'

const { t } = useI18n()
const themeStore = useThemeStore()
const isDark = computed(() => themeStore.isDark)

const activeTab = ref<'users' | 'groups'>('users')
</script>

<template>
  <div class="space-y-4">
    <!-- Header -->
    <div>
      <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('nav.accounts') }}</h1>
      <p class="ng-page-subtitle text-slate-500">{{ activeTab === 'users' ? t('users.subtitle') : t('groups.subtitle') }}</p>
    </div>

    <!-- Tabs -->
    <div :class="['flex gap-1 p-1 rounded-lg w-fit', isDark ? 'bg-slate-800/60' : 'bg-slate-100']">
      <button
        @click="activeTab = 'users'"
        :class="[
          'px-4 py-1.5 text-sm font-medium rounded-md transition-all',
          activeTab === 'users'
            ? isDark ? 'bg-blue-500/15 text-blue-400' : 'bg-white text-blue-600 shadow-sm'
            : isDark ? 'text-slate-400 hover:text-slate-300' : 'text-slate-600 hover:text-slate-800',
        ]"
      >
        <font-awesome-icon icon="fa-solid fa-users" class="mr-1.5 text-xs" />
        {{ t('users.title') }}
      </button>
      <button
        @click="activeTab = 'groups'"
        :class="[
          'px-4 py-1.5 text-sm font-medium rounded-md transition-all',
          activeTab === 'groups'
            ? isDark ? 'bg-blue-500/15 text-blue-400' : 'bg-white text-blue-600 shadow-sm'
            : isDark ? 'text-slate-400 hover:text-slate-300' : 'text-slate-600 hover:text-slate-800',
        ]"
      >
        <font-awesome-icon icon="fa-solid fa-layer-group" class="mr-1.5 text-xs" />
        {{ t('groups.title') }}
      </button>
    </div>

    <!-- Content -->
    <KeepAlive>
      <UsersView v-if="activeTab === 'users'" :embedded="true" />
      <GroupsView v-else :embedded="true" />
    </KeepAlive>
  </div>
</template>
