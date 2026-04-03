<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import Dialog from '@/components/Dialog.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import Skeleton from '@/components/Skeleton.vue'

interface UserRecord {
  id: number
  username: string
  created_at: string
  groups?: { id: number; name: string }[]
}

interface GroupRecord {
  id: number
  name: string
  description: string
  permissions: string[]
  members: { id: number; username: string }[]
}

withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })

const { t } = useI18n()
const authStore = useAuthStore()
const toast = useToastStore()
const router = useRouter()
const { get, post, put, del } = useApi()

const users = ref<UserRecord[]>([])
const groups = ref<GroupRecord[]>([])
const isLoading = ref(true)
const userGroups = ref<Record<number, number[]>>({})

const groupDropdownUserId = ref<number | null>(null)
const dropdownRef = ref<HTMLDivElement | null>(null)

// Add user dialog
const addDialogOpen = ref(false)
const newUsername = ref('')
const newPassword = ref('')
const newGroupIds = ref<number[]>([])
const formError = ref('')
const adding = ref(false)

// Reset password dialog
const resetTarget = ref<UserRecord | null>(null)
const resetPassword = ref('')
const resetError = ref('')
const resetting = ref(false)

// Delete confirm
const deleteTarget = ref<UserRecord | null>(null)

const canAdmin = computed(() => authStore.hasPermission('users', 'admin'))

function handleOutsideClick(e: MouseEvent) {
  if (groupDropdownUserId.value === null) return
  if (dropdownRef.value && !dropdownRef.value.contains(e.target as Node)) {
    groupDropdownUserId.value = null
  }
}

onMounted(() => {
  if (!canAdmin.value) {
    router.replace('/')
    return
  }
  loadData()
  document.addEventListener('mousedown', handleOutsideClick)
})

onUnmounted(() => {
  document.removeEventListener('mousedown', handleOutsideClick)
})

async function loadData() {
  isLoading.value = true
  try {
    const [usersData, groupsData] = await Promise.all([
      get<UserRecord[]>(urls.auth.users),
      get<GroupRecord[]>(urls.auth.groups).catch(() => [] as GroupRecord[]),
    ])
    const usersList = Array.isArray(usersData) ? usersData : []
    const groupsList = Array.isArray(groupsData) ? groupsData : []
    users.value = usersList
    groups.value = groupsList

    const mapping: Record<number, number[]> = {}
    for (const u of usersList) {
      if (u.groups && Array.isArray(u.groups)) {
        mapping[u.id] = u.groups.map((g: any) => typeof g === 'number' ? g : g.id)
      } else {
        mapping[u.id] = []
      }
    }
    userGroups.value = mapping
  } catch (err) {
    console.error('Failed to load data:', err)
  } finally {
    isLoading.value = false
  }
}

function validateForm(): boolean {
  if (!newUsername.value.trim()) {
    formError.value = t('users.username_required')
    return false
  }
  if (!/^[a-zA-Z0-9_]{1,32}$/.test(newUsername.value.trim())) {
    formError.value = t('users.username_invalid')
    return false
  }
  if (newPassword.value.length < 8) {
    formError.value = t('users.password_min')
    return false
  }
  formError.value = ''
  return true
}

function openAddDialog() {
  newUsername.value = ''
  newPassword.value = ''
  newGroupIds.value = []
  formError.value = ''
  addDialogOpen.value = true
}

function closeAddDialog() {
  addDialogOpen.value = false
  newUsername.value = ''
  newPassword.value = ''
  newGroupIds.value = []
  formError.value = ''
}

async function handleAddUser() {
  if (!validateForm()) return
  adding.value = true
  const isAdmin = newGroupIds.value.some(gid => {
    const g = groups.value.find(gr => gr.id === gid)
    return g?.name === 'Administrator'
  })
  try {
    await post(urls.auth.register, {
      username: newUsername.value.trim(),
      password: newPassword.value,
      role: isAdmin ? 'admin' : 'viewer',
    })
    toast.success(t('users.added', { username: newUsername.value.trim() }))
    closeAddDialog()
    loadData()
  } catch (err: any) {
    formError.value = err.message
    toast.error(err.message)
  } finally {
    adding.value = false
  }
}

function openResetDialog(target: UserRecord) {
  resetTarget.value = target
  resetPassword.value = ''
  resetError.value = ''
}

function closeResetDialog() {
  resetTarget.value = null
  resetPassword.value = ''
  resetError.value = ''
}

async function handleResetPassword() {
  if (!resetTarget.value) return
  if (resetPassword.value.length < 8) {
    resetError.value = t('users.password_min')
    return
  }
  resetting.value = true
  try {
    await post(urls.auth.userResetPassword(resetTarget.value.id), {
      new_password: resetPassword.value,
    })
    toast.success(t('users.password_reset', { username: resetTarget.value.username }))
    closeResetDialog()
  } catch (err: any) {
    resetError.value = err.message
    toast.error(err.message)
  } finally {
    resetting.value = false
  }
}

async function handleDelete() {
  if (!deleteTarget.value) return
  try {
    await del(urls.auth.userById(deleteTarget.value.id))
    toast.success(t('users.deleted', { username: deleteTarget.value.username }))
    deleteTarget.value = null
    loadData()
  } catch (err: any) {
    toast.error(err.message)
    deleteTarget.value = null
  }
}

async function handleToggleGroup(userId: number, groupId: number) {
  const current = userGroups.value[userId] || []
  const updatedGroupIds = current.includes(groupId)
    ? current.filter(id => id !== groupId)
    : [...current, groupId]

  const targetUser = users.value.find(u => u.id === userId)
  try {
    await put(urls.auth.userGroups(userId), { group_ids: updatedGroupIds })
    userGroups.value = { ...userGroups.value, [userId]: updatedGroupIds }
    if (targetUser) {
      toast.success(t('users.groups_updated', { username: targetUser.username }))
    }
  } catch (err: any) {
    toast.error(err.message)
  }
}

function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleString('zh-TW')
  } catch {
    return dateStr
  }
}

function getGroupNames(userId: number): string[] {
  const gIds = userGroups.value[userId] || []
  return gIds.map(id => groups.value.find(g => g.id === id)?.name).filter(Boolean) as string[]
}

function toggleNewGroupId(gid: number) {
  if (newGroupIds.value.includes(gid)) {
    newGroupIds.value = newGroupIds.value.filter(id => id !== gid)
  } else {
    newGroupIds.value = [...newGroupIds.value, gid]
  }
}

function handleResetPasswordKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter') handleResetPassword()
}
</script>

<template>
  <div v-if="canAdmin" class="space-y-4">
    <div class="flex items-center justify-between">
      <div v-if="!embedded">
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('users.title') }}</h1>
        <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('users.subtitle') }}</p>
      </div>
      <button
        @click="openAddDialog"
        class="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded transition-colors"
      >{{ t('users.add_user') }}</button>
    </div>

    <!-- User list -->
    <Skeleton v-if="isLoading" type="table" :columns="4" :rows="3" />

    <div v-else-if="users.length === 0" class="ng-card p-12 text-center">
      <div class="text-slate-700 dark:text-slate-300 text-lg font-medium mb-2">{{ t('users.no_users') }}</div>
    </div>

    <div v-else class="ng-card overflow-hidden">
      <div class="px-3 py-2 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800/50">
        {{ t('users.total_users', { count: users.length }) }}
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-slate-200 dark:border-slate-800/50">
              <th class="text-left px-3 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('users.username') }}</th>
              <th class="text-left px-3 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('users.groups') }}</th>
              <th class="text-left px-3 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('users.created_at') }}</th>
              <th class="text-right px-3 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('users.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="u in users" :key="u.id" class="border-b border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-50 dark:hover:bg-blue-500/[0.03]">
              <td class="px-3 py-2 text-slate-800 dark:text-slate-200 font-medium">
                {{ u.username }}
                <span v-if="u.id === authStore.user?.id" class="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-600 dark:text-blue-400">
                  {{ t('users.you') }}
                </span>
              </td>
              <td class="px-3 py-2">
                <div class="relative">
                  <!-- Built-in admin -->
                  <div v-if="u.username === 'admin'" class="flex flex-wrap gap-1 items-center">
                    <span v-for="name in getGroupNames(u.id)" :key="name" class="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[10px]">
                      {{ name }}
                    </span>
                    <span class="text-[10px] text-slate-400 dark:text-slate-500 ml-1">built-in</span>
                  </div>
                  <!-- Normal user with dropdown -->
                  <template v-else>
                    <button
                      @click="groupDropdownUserId = groupDropdownUserId === u.id ? null : u.id"
                      class="flex flex-wrap gap-1 items-center min-w-[80px] px-2 py-1 rounded bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-600 transition-colors"
                    >
                      <template v-if="getGroupNames(u.id).length > 0">
                        <span v-for="name in getGroupNames(u.id)" :key="name" class="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[10px]">
                          {{ name }}
                        </span>
                      </template>
                      <span v-else class="text-slate-400 dark:text-slate-500">-</span>
                    </button>
                    <div
                      v-if="groupDropdownUserId === u.id && groups.length > 0"
                      ref="dropdownRef"
                      class="absolute z-20 bottom-full mb-1 left-0 w-48 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md shadow-lg py-1 max-h-48 overflow-y-auto"
                    >
                      <label
                        v-for="g in groups"
                        :key="g.id"
                        class="flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          :checked="(userGroups[u.id] || []).includes(g.id)"
                          @change="handleToggleGroup(u.id, g.id)"
                          class="rounded border-slate-300 dark:border-slate-600 text-blue-500 focus:ring-blue-500"
                        />
                        <span class="text-xs text-slate-700 dark:text-slate-300">{{ g.name }}</span>
                      </label>
                    </div>
                  </template>
                </div>
              </td>
              <td class="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">{{ formatDate(u.created_at) }}</td>
              <td class="px-3 py-2 text-right">
                <div class="flex items-center justify-end gap-2">
                  <button
                    @click="openResetDialog(u)"
                    class="text-xs px-2 py-1 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 transition-colors"
                  >{{ t('users.reset_password') }}</button>
                  <button
                    v-if="u.id !== authStore.user?.id && u.username !== 'admin'"
                    @click="deleteTarget = u"
                    class="text-xs px-2 py-1 rounded bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 transition-colors"
                  >{{ t('users.delete') }}</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Add User Dialog -->
    <Dialog :is-open="addDialogOpen" :title="t('users.add_user')" size="md" @close="closeAddDialog">
      <div class="space-y-4">
        <div>
          <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1">{{ t('users.username') }}</label>
          <input
            type="text"
            v-model="newUsername"
            placeholder="username"
            maxlength="32"
            class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1">{{ t('users.password') }}</label>
          <input
            type="password"
            v-model="newPassword"
            :placeholder="t('users.password_min')"
            class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1">{{ t('users.groups') }}</label>
          <div class="flex flex-wrap gap-2 p-3 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded">
            <label v-for="g in groups" :key="g.id" class="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                :checked="newGroupIds.includes(g.id)"
                @change="toggleNewGroupId(g.id)"
                class="rounded border-slate-300 dark:border-slate-600 text-blue-500 focus:ring-blue-500"
              />
              <span class="text-xs text-slate-700 dark:text-slate-300">{{ g.name }}</span>
            </label>
          </div>
        </div>
        <p v-if="formError" class="text-sm text-red-600 dark:text-red-400">{{ formError }}</p>
        <div class="flex justify-end gap-3 pt-2">
          <button @click="closeAddDialog" class="px-4 py-2 text-sm rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors">
            {{ t('common.cancel') }}
          </button>
          <button @click="handleAddUser" :disabled="adding" class="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded transition-colors disabled:opacity-50">
            {{ adding ? t('users.adding') : t('users.add') }}
          </button>
        </div>
      </div>
    </Dialog>

    <!-- Reset Password Dialog -->
    <Dialog :is-open="resetTarget !== null" :title="t('users.reset_password')" size="sm" @close="closeResetDialog">
      <div class="space-y-4">
        <p class="text-sm text-slate-500 dark:text-slate-400">
          {{ resetTarget ? t('users.prompt_reset', { username: resetTarget.username }) : '' }}
        </p>
        <div>
          <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1">{{ t('login.new_password') }}</label>
          <input
            type="password"
            v-model="resetPassword"
            :placeholder="t('users.password_min')"
            class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            @keydown="handleResetPasswordKeydown"
          />
        </div>
        <p v-if="resetError" class="text-sm text-red-600 dark:text-red-400">{{ resetError }}</p>
        <div class="flex justify-end gap-3 pt-2">
          <button @click="closeResetDialog" class="px-4 py-2 text-sm rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors">
            {{ t('common.cancel') }}
          </button>
          <button @click="handleResetPassword" :disabled="resetting" class="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white text-sm font-medium rounded transition-colors disabled:opacity-50">
            {{ resetting ? '...' : t('users.reset_password') }}
          </button>
        </div>
      </div>
    </Dialog>

    <!-- Delete Confirm Dialog -->
    <ConfirmDialog
      :is-open="deleteTarget !== null"
      :title="t('users.delete')"
      :message="deleteTarget ? t('users.confirm_delete', { username: deleteTarget.username }) : ''"
      variant="danger"
      @close="deleteTarget = null"
      @confirm="handleDelete"
    />
  </div>
</template>
