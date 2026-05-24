<script setup lang="ts">
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useThemeStore } from '@/stores/theme'
import UsersView from './UsersView.vue'
import GroupsView from './GroupsView.vue'

const { t } = useI18n()
const themeStore = useThemeStore()
const isDark = computed(() => themeStore.isDark)

const activeTab = ref<'users' | 'groups'>('users')
const usersRef = ref<InstanceType<typeof UsersView> | null>(null)
const groupsRef = ref<InstanceType<typeof GroupsView> | null>(null)

const subtitle = computed(() => {
  switch (activeTab.value) {
    case 'users': return t('users.subtitle')
    case 'groups': return t('groups.subtitle')
  }
})

function handleAdd() {
  if (activeTab.value === 'users') usersRef.value?.openAddDialog()
  else groupsRef.value?.openCreateDialog()
}
</script>

<template>
  <div class="space-y-4">
    <!-- Header -->
    <div>
      <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('nav.accounts') }}</h1>
      <p class="ng-page-subtitle">{{ subtitle }}</p>
    </div>

    <!-- Tabs + Action -->
    <div class="flex items-center justify-between">
      <div :class="['flex gap-1 p-1 rounded-lg w-fit', isDark ? 'bg-slate-800/60' : 'bg-slate-100']">
        <button
          v-for="tab in [
            { id: 'users', icon: 'fa-solid fa-users', label: t('users.title') },
            { id: 'groups', icon: 'fa-solid fa-layer-group', label: t('groups.title') },
          ]" :key="tab.id"
          @click="activeTab = tab.id as typeof activeTab"
          :class="[
            'px-4 py-1.5 text-sm font-medium rounded-md transition-all',
            activeTab === tab.id
              ? isDark ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' : 'bg-white text-blue-600 shadow-sm'
              : isDark ? 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200' : 'text-slate-600 hover:text-slate-800',
          ]"
        >
          <font-awesome-icon :icon="tab.icon" class="mr-1.5 text-xs" />
          {{ tab.label }}
        </button>
      </div>
      <button
        @click="handleAdd"
        class="ng-btn ng-btn-sm ng-btn-primary flex items-center gap-1.5"
      >
        <font-awesome-icon icon="fa-solid fa-plus" class="text-[10px]" />
        {{ activeTab === 'users' ? t('users.add_user') : t('groups.add_group') }}
      </button>
    </div>

    <!-- Content -->
    <KeepAlive>
      <UsersView v-if="activeTab === 'users'" ref="usersRef" :embedded="true" />
      <GroupsView v-else ref="groupsRef" :embedded="true" />
    </KeepAlive>
  </div>
</template>
