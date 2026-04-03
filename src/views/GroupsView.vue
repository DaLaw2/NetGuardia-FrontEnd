<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import Dialog from '@/components/Dialog.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import Skeleton from '@/components/Skeleton.vue'

interface GroupMember {
  id: number
  username: string
}

interface GroupRecord {
  id: number
  name: string
  description: string
  permissions: string[]
  members: GroupMember[]
  created_at: string
}

withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })

const PERMISSION_RESOURCES = [
  { resource: 'dashboard', actions: ['read'] },
  { resource: 'statistics', actions: ['read'] },
  { resource: 'traffic_map', actions: ['read'] },
  { resource: 'drops', actions: ['read'] },
  { resource: 'ai_detection', actions: ['read', 'write'] },
  { resource: 'access_control', actions: ['read', 'write'] },
  { resource: 'geo_block', actions: ['read', 'write'] },
  { resource: 'dns_filter', actions: ['read', 'write'] },
  { resource: 'rate_limit', actions: ['read', 'write'] },
  { resource: 'protocol_filter', actions: ['read', 'write'] },
  { resource: 'system', actions: ['read', 'write'] },
  { resource: 'users', actions: ['read', 'write', 'admin'] },
]

const { t } = useI18n()
const authStore = useAuthStore()
const toast = useToastStore()
const router = useRouter()
const { get, post, put, del } = useApi()

const groups = ref<GroupRecord[]>([])
const isLoading = ref(true)

// Dialog state
const dialogOpen = ref(false)
const formName = ref('')
const formDescription = ref('')
const formPermissions = ref<string[]>([])
const formError = ref('')
const saving = ref(false)
const editingId = ref<number | null>(null)

// Confirm delete
const deleteTarget = ref<GroupRecord | null>(null)

// Expanded permissions for built-in groups
const expandedGroupId = ref<number | null>(null)

const canAdmin = computed(() => authStore.hasPermission('users', 'admin'))

onMounted(() => {
  if (!canAdmin.value) {
    router.replace('/')
    return
  }
  loadGroups()
})

async function loadGroups() {
  isLoading.value = true
  try {
    const data = await get<GroupRecord[]>(urls.auth.groups)
    groups.value = Array.isArray(data) ? data : []
  } catch (err) {
    console.error('Failed to load groups:', err)
  } finally {
    isLoading.value = false
  }
}

function resetForm() {
  formName.value = ''
  formDescription.value = ''
  formPermissions.value = []
  formError.value = ''
  editingId.value = null
}

function openCreateDialog() {
  resetForm()
  dialogOpen.value = true
}

function openEditDialog(group: GroupRecord) {
  editingId.value = group.id
  formName.value = group.name
  formDescription.value = group.description || ''
  formPermissions.value = group.permissions || []
  formError.value = ''
  dialogOpen.value = true
}

function closeDialog() {
  dialogOpen.value = false
  resetForm()
}

function togglePermission(perm: string) {
  if (formPermissions.value.includes(perm)) {
    formPermissions.value = formPermissions.value.filter(p => p !== perm)
  } else {
    formPermissions.value = [...formPermissions.value, perm]
  }
}

async function handleSave() {
  if (!formName.value.trim()) {
    formError.value = t('groups.name_required')
    return
  }
  saving.value = true
  const payload = {
    name: formName.value.trim(),
    description: formDescription.value.trim(),
    permissions: formPermissions.value,
  }

  try {
    if (editingId.value !== null) {
      await put(urls.auth.groupById(editingId.value), payload)
      toast.success(t('groups.updated', { name: formName.value.trim() }))
    } else {
      await post(urls.auth.groups, payload)
      toast.success(t('groups.created', { name: formName.value.trim() }))
    }
    closeDialog()
    loadGroups()
  } catch (err: any) {
    formError.value = err.message
    toast.error(err.message)
  } finally {
    saving.value = false
  }
}

async function handleDelete() {
  if (!deleteTarget.value) return
  try {
    await del(urls.auth.groupById(deleteTarget.value.id))
    toast.success(t('groups.deleted', { name: deleteTarget.value.name }))
    deleteTarget.value = null
    loadGroups()
  } catch (err: any) {
    toast.error(err.message)
    deleteTarget.value = null
  }
}

function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleString('zh-TW')
  } catch {
    return dateStr
  }
}

function isBuiltIn(name: string): boolean {
  return name === 'Administrator' || name === 'Viewer'
}
</script>

<template>
  <div v-if="canAdmin" class="space-y-4">
    <div class="flex items-center justify-between">
      <div v-if="!embedded">
        <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('groups.title') }}</h1>
        <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('groups.subtitle') }}</p>
      </div>
      <button
        @click="openCreateDialog"
        class="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded transition-colors"
      >{{ t('groups.add_group') }}</button>
    </div>

    <!-- Group list -->
    <Skeleton v-if="isLoading" type="table" :columns="5" :rows="3" />

    <div v-else-if="groups.length === 0" class="ng-card p-12 text-center">
      <div class="text-slate-700 dark:text-slate-300 text-lg font-medium mb-2">{{ t('groups.no_groups') }}</div>
    </div>

    <div v-else class="ng-card overflow-hidden">
      <div class="px-3 py-2 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800/50">
        {{ t('groups.total_groups', { count: groups.length }) }}
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-slate-200 dark:border-slate-800/50">
              <th class="text-left px-3 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('groups.name') }}</th>
              <th class="text-left px-3 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('groups.description') }}</th>
              <th class="text-left px-3 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('groups.permissions') }}</th>
              <th class="text-left px-3 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('groups.members') }}</th>
              <th class="text-left px-3 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('groups.created_at') }}</th>
              <th class="text-right px-3 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('groups.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="g in groups" :key="g.id" class="border-b border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-50 dark:hover:bg-blue-500/[0.03]">
              <td class="px-3 py-2 text-slate-800 dark:text-slate-200 font-medium">
                {{ g.name }}
                <span v-if="isBuiltIn(g.name)" class="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-600 text-slate-500 dark:text-slate-400">
                  built-in
                </span>
              </td>
              <td class="px-3 py-2 text-slate-600 dark:text-slate-400 text-xs max-w-[200px] truncate">{{ g.description || '-' }}</td>
              <td class="px-3 py-2">
                <template v-if="(g.permissions || []).length > 0">
                  <div v-if="isBuiltIn(g.name)">
                    <button
                      @click="expandedGroupId = expandedGroupId === g.id ? null : g.id"
                      class="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {{ g.permissions.length }} {{ t('groups.permissions').toLowerCase() }}
                      <span class="ml-1">{{ expandedGroupId === g.id ? '\u25B4' : '\u25BE' }}</span>
                    </button>
                    <div v-if="expandedGroupId === g.id" class="mt-2 flex flex-wrap gap-1 max-w-[300px]">
                      <span v-for="p in g.permissions" :key="p" class="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-400 text-[10px]">
                        {{ p }}
                      </span>
                    </div>
                  </div>
                  <span v-else class="text-xs text-slate-600 dark:text-slate-400">
                    {{ g.permissions.length }} {{ t('groups.permissions').toLowerCase() }}
                  </span>
                </template>
                <span v-else class="text-xs text-slate-400">-</span>
              </td>
              <td class="px-3 py-2">
                <span v-if="(g.members || []).length === 0" class="text-xs text-slate-400">{{ t('groups.no_members') }}</span>
                <div v-else class="flex flex-wrap gap-1">
                  <span v-for="m in g.members" :key="m.id" class="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[10px]">
                    {{ m.username }}
                  </span>
                </div>
              </td>
              <td class="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">{{ formatDate(g.created_at) }}</td>
              <td class="px-3 py-2 text-right">
                <span v-if="isBuiltIn(g.name)" class="text-[10px] text-slate-400 dark:text-slate-500">-</span>
                <div v-else class="flex items-center justify-end gap-2">
                  <button @click="openEditDialog(g)" class="text-xs px-2 py-1 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 transition-colors">
                    {{ t('groups.edit') }}
                  </button>
                  <button @click="deleteTarget = g" class="text-xs px-2 py-1 rounded bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 transition-colors">
                    {{ t('groups.delete') }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Create / Edit Dialog -->
    <Dialog :is-open="dialogOpen" :title="editingId !== null ? t('groups.edit') : t('groups.add_group')" size="lg" @close="closeDialog">
      <div class="space-y-4">
        <div>
          <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1">{{ t('groups.name') }}</label>
          <input
            type="text"
            v-model="formName"
            :placeholder="t('groups.name')"
            maxlength="64"
            class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-1">{{ t('groups.description') }}</label>
          <input
            type="text"
            v-model="formDescription"
            :placeholder="t('groups.description')"
            maxlength="256"
            class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <!-- Permissions checkboxes -->
        <div>
          <label class="block text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider mb-2">{{ t('groups.select_permissions') }}</label>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div v-for="{ resource, actions } in PERMISSION_RESOURCES" :key="resource" class="bg-slate-50 dark:bg-slate-700/50 rounded p-2">
              <div class="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{{ resource }}</div>
              <div class="flex flex-wrap gap-2">
                <label v-for="action in actions" :key="`${resource}:${action}`" class="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    :checked="formPermissions.includes(`${resource}:${action}`)"
                    @change="togglePermission(`${resource}:${action}`)"
                    class="rounded border-slate-300 dark:border-slate-600 text-blue-500 focus:ring-blue-500"
                  />
                  <span class="text-xs text-slate-600 dark:text-slate-400">{{ action }}</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        <p v-if="formError" class="text-sm text-red-600 dark:text-red-400">{{ formError }}</p>

        <div class="flex justify-end gap-3 pt-2">
          <button @click="closeDialog" class="px-4 py-2 text-sm rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors">
            {{ t('groups.cancel') }}
          </button>
          <button @click="handleSave" :disabled="saving" class="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded transition-colors disabled:opacity-50">
            {{ saving ? t('groups.saving') : t('groups.save') }}
          </button>
        </div>
      </div>
    </Dialog>

    <!-- Delete Confirm Dialog -->
    <ConfirmDialog
      :is-open="deleteTarget !== null"
      :title="t('groups.delete')"
      :message="deleteTarget ? t('groups.confirm_delete', { name: deleteTarget.name }) : ''"
      variant="danger"
      @close="deleteTarget = null"
      @confirm="handleDelete"
    />
  </div>
</template>
