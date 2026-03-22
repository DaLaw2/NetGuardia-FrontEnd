import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import Layout from '../components/Layout'
import { TableSkeleton } from '../components/Skeleton'
import { useAuth } from '../providers/AuthProvider'
import { useToast } from '../providers/ToastProvider'
import { fetchJson, postData, putData, deleteData } from '../utils/connectionUtils'
import { urls } from '../config'
import { useTranslation } from 'react-i18next'

interface GroupRecord {
  id: number
  name: string
  description: string
  permissions: string[]
  members: number[]
  created_at: string
}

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

export default function GroupsPage() {
  const { user, hasPermission } = useAuth()
  const { success: toastSuccess, error: toastError } = useToast()
  const router = useRouter()
  const { t } = useTranslation()

  const [groups, setGroups] = useState<GroupRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)

  // Form state
  const [formName, setFormName] = useState('')
  const [formDescription, setFormDescription] = useState('')
  const [formPermissions, setFormPermissions] = useState<string[]>([])
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  // Edit state
  const [editingId, setEditingId] = useState<number | null>(null)

  const canAdmin = hasPermission('users', 'admin')

  useEffect(() => {
    if (!canAdmin) {
      router.replace('/')
      return
    }
    loadGroups()
  }, [canAdmin])

  const loadGroups = async () => {
    setIsLoading(true)
    try {
      const data = await fetchJson<GroupRecord[]>(urls.auth.groups)
      setGroups(Array.isArray(data) ? data : [])
    } catch (err) {
      console.error('Failed to load groups:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const resetForm = () => {
    setFormName('')
    setFormDescription('')
    setFormPermissions([])
    setFormError('')
    setEditingId(null)
  }

  const togglePermission = (perm: string) => {
    setFormPermissions(prev =>
      prev.includes(perm) ? prev.filter(p => p !== perm) : [...prev, perm]
    )
  }

  const handleSave = async () => {
    if (!formName.trim()) {
      setFormError(t('groups.name_required'))
      return
    }
    setSaving(true)
    const payload = {
      name: formName.trim(),
      description: formDescription.trim(),
      permissions: formPermissions,
    }

    if (editingId !== null) {
      putData(
        urls.auth.groupById(editingId),
        payload,
        () => {
          toastSuccess(t('groups.updated', { name: formName.trim() }))
          resetForm()
          loadGroups()
          setSaving(false)
        },
        (err) => {
          setFormError(err.message)
          toastError(err.message)
          setSaving(false)
        }
      )
    } else {
      postData(
        urls.auth.groups,
        payload,
        () => {
          toastSuccess(t('groups.created', { name: formName.trim() }))
          resetForm()
          loadGroups()
          setSaving(false)
        },
        (err) => {
          setFormError(err.message)
          toastError(err.message)
          setSaving(false)
        }
      )
    }
  }

  const handleEdit = (group: GroupRecord) => {
    setEditingId(group.id)
    setFormName(group.name)
    setFormDescription(group.description || '')
    setFormPermissions(group.permissions || [])
    setFormError('')
  }

  const handleCancelEdit = () => {
    resetForm()
  }

  const handleDelete = (group: GroupRecord) => {
    if (!window.confirm(t('groups.confirm_delete', { name: group.name }))) return
    deleteData(
      urls.auth.groupById(group.id),
      {},
      () => {
        toastSuccess(t('groups.deleted', { name: group.name }))
        if (editingId === group.id) resetForm()
        loadGroups()
      },
      (err) => toastError(err.message)
    )
  }

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleString('zh-TW')
    } catch {
      return dateStr
    }
  }

  if (!canAdmin) return null

  return (
    <Layout>
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('groups.title')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t('groups.subtitle')}</p>
        </div>

        {/* Add / Edit group form */}
        <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-4">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200 mb-3">
            {editingId !== null ? t('groups.edit') : t('groups.add_group')}
          </h2>
          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[200px]">
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{t('groups.name')}</label>
                <input
                  type="text"
                  value={formName}
                  onChange={e => setFormName(e.target.value)}
                  placeholder={t('groups.name')}
                  maxLength={64}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex-1 min-w-[200px]">
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{t('groups.description')}</label>
                <input
                  type="text"
                  value={formDescription}
                  onChange={e => setFormDescription(e.target.value)}
                  placeholder={t('groups.description')}
                  maxLength={256}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Permissions checkboxes */}
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-2">{t('groups.select_permissions')}</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                {PERMISSION_RESOURCES.map(({ resource, actions }) => (
                  <div key={resource} className="bg-slate-50 dark:bg-slate-700/50 rounded p-2">
                    <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{resource}</div>
                    <div className="flex flex-wrap gap-2">
                      {actions.map(action => {
                        const perm = `${resource}:${action}`
                        return (
                          <label key={perm} className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={formPermissions.includes(perm)}
                              onChange={() => togglePermission(perm)}
                              className="rounded border-slate-300 dark:border-slate-600 text-blue-500 focus:ring-blue-500"
                            />
                            <span className="text-xs text-slate-600 dark:text-slate-400">{action}</span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded transition-colors disabled:opacity-50"
              >
                {saving ? t('groups.saving') : t('groups.save')}
              </button>
              {editingId !== null && (
                <button
                  onClick={handleCancelEdit}
                  className="px-4 py-2 bg-slate-200 dark:bg-slate-600 hover:bg-slate-300 dark:hover:bg-slate-500 text-slate-700 dark:text-slate-200 text-sm font-medium rounded transition-colors"
                >
                  {t('groups.cancel')}
                </button>
              )}
            </div>
          </div>
          {formError && <p className="text-sm text-red-600 dark:text-red-400 mt-2">{formError}</p>}
        </div>

        {/* Group list */}
        {isLoading ? (
          <TableSkeleton columns={5} rows={3} />
        ) : groups.length === 0 ? (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-12 text-center">
            <div className="text-slate-700 dark:text-slate-300 text-lg font-medium mb-2">{t('groups.no_groups')}</div>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
              {t('groups.total_groups', { count: groups.length })}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <th className="text-left px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">{t('groups.name')}</th>
                    <th className="text-left px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">{t('groups.description')}</th>
                    <th className="text-left px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">{t('groups.permissions')}</th>
                    <th className="text-left px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">{t('groups.members')}</th>
                    <th className="text-left px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">{t('groups.created_at')}</th>
                    <th className="text-right px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">{t('groups.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map(g => (
                    <tr key={g.id} className="border-b border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-100 dark:hover:bg-slate-700/30">
                      <td className="px-3 py-2 text-slate-800 dark:text-slate-200 font-medium">{g.name}</td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-400 text-xs max-w-[200px] truncate">{g.description || '-'}</td>
                      <td className="px-3 py-2">
                        {(g.permissions || []).length > 0 ? (
                          <span className="text-xs text-slate-600 dark:text-slate-400">
                            {g.permissions.length} {t('groups.permissions').toLowerCase()}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                        {(g.members || []).length === 0
                          ? t('groups.no_members')
                          : t('groups.member_count', { count: g.members.length })}
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                        {formatDate(g.created_at)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {g.name === 'Administrator' || g.name === 'Viewer' ? (
                          <span className="text-[10px] text-slate-400 dark:text-slate-500">built-in</span>
                        ) : (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => handleEdit(g)}
                              className="text-xs px-2 py-1 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 transition-colors"
                            >
                              {t('groups.edit')}
                            </button>
                            <button
                              onClick={() => handleDelete(g)}
                              className="text-xs px-2 py-1 rounded bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 transition-colors"
                            >
                              {t('groups.delete')}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Layout>
  )
}
