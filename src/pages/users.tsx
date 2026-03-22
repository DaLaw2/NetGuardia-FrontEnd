import { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/router'
import Layout from '../components/Layout'
import { TableSkeleton } from '../components/Skeleton'
import { useAuth } from '../providers/AuthProvider'
import { useToast } from '../providers/ToastProvider'
import { fetchJson, postData, putData, deleteData } from '../utils/connectionUtils'
import { urls } from '../config'
import { useTranslation } from 'react-i18next'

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
  members: number[]
}

export default function UsersPage() {
  const { user, hasPermission } = useAuth()
  const { success: toastSuccess, error: toastError } = useToast()
  const router = useRouter()
  const { t } = useTranslation()
  const [users, setUsers] = useState<UserRecord[]>([])
  const [groups, setGroups] = useState<GroupRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [userGroups, setUserGroups] = useState<Record<number, number[]>>({})

  // Track which user's group dropdown is open
  const [groupDropdownUserId, setGroupDropdownUserId] = useState<number | null>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Add user form
  const [newUsername, setNewUsername] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newGroupIds, setNewGroupIds] = useState<number[]>([])
  const [formError, setFormError] = useState('')
  const [adding, setAdding] = useState(false)

  const canAdmin = hasPermission('users', 'admin')

  useEffect(() => {
    if (!canAdmin) {
      router.replace('/')
      return
    }
    loadData()
  }, [canAdmin])

  // Close dropdown on outside click
  useEffect(() => {
    if (groupDropdownUserId === null) return
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setGroupDropdownUserId(null)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [groupDropdownUserId])

  const loadData = async () => {
    setIsLoading(true)
    try {
      const [usersData, groupsData] = await Promise.all([
        fetchJson<UserRecord[]>(urls.auth.users),
        fetchJson<GroupRecord[]>(urls.auth.groups).catch(() => [] as GroupRecord[]),
      ])
      const usersList = Array.isArray(usersData) ? usersData : []
      const groupsList = Array.isArray(groupsData) ? groupsData : []
      setUsers(usersList)
      setGroups(groupsList)

      // Build user->groups mapping from user records (backend now returns groups as {id,name})
      const mapping: Record<number, number[]> = {}
      for (const u of usersList) {
        if (u.groups && Array.isArray(u.groups)) {
          mapping[u.id] = u.groups.map((g: any) => typeof g === 'number' ? g : g.id)
        } else {
          mapping[u.id] = []
        }
      }
      setUserGroups(mapping)
    } catch (err) {
      console.error('Failed to load data:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const loadUsers = async () => {
    loadData()
  }

  const validateForm = (): boolean => {
    if (!newUsername.trim()) {
      setFormError(t('users.username_required'))
      return false
    }
    if (!/^[a-zA-Z0-9_]{1,32}$/.test(newUsername.trim())) {
      setFormError(t('users.username_invalid'))
      return false
    }
    if (newPassword.length < 8) {
      setFormError(t('users.password_min'))
      return false
    }
    setFormError('')
    return true
  }

  const handleAddUser = async () => {
    if (!validateForm()) return
    setAdding(true)
    // Determine role from selected groups for backwards compat
    const isAdmin = newGroupIds.some(gid => {
      const g = groups.find(gr => gr.id === gid)
      return g?.name === 'Administrator'
    })
    postData(
      urls.auth.register,
      { username: newUsername.trim(), password: newPassword, role: isAdmin ? 'admin' : 'viewer' },
      () => {
        toastSuccess(t('users.added', { username: newUsername.trim() }))
        setNewUsername('')
        setNewPassword('')
        setNewGroupIds([])
        setFormError('')
        loadUsers()
        setAdding(false)
      },
      (err) => {
        setFormError(err.message)
        toastError(err.message)
        setAdding(false)
      }
    )
  }

  const handleResetPassword = (target: UserRecord) => {
    const tempPassword = window.prompt(t('users.prompt_reset', { username: target.username }))
    if (!tempPassword) return
    if (tempPassword.length < 8) {
      toastError(t('users.password_min'))
      return
    }
    postData(
      urls.auth.userResetPassword(target.id),
      { new_password: tempPassword },
      () => toastSuccess(t('users.password_reset', { username: target.username })),
      (err) => toastError(err.message)
    )
  }

  const handleDelete = (target: UserRecord) => {
    if (target.id === user?.id) return
    if (!window.confirm(t('users.confirm_delete', { username: target.username }))) return
    deleteData(
      urls.auth.userById(target.id),
      {},
      () => {
        toastSuccess(t('users.deleted', { username: target.username }))
        loadUsers()
      },
      (err) => toastError(err.message)
    )
  }

  const handleToggleGroup = (userId: number, groupId: number) => {
    const current = userGroups[userId] || []
    const newGroupIds = current.includes(groupId)
      ? current.filter(id => id !== groupId)
      : [...current, groupId]

    const targetUser = users.find(u => u.id === userId)
    putData(
      urls.auth.userGroups(userId),
      { group_ids: newGroupIds },
      () => {
        setUserGroups(prev => ({ ...prev, [userId]: newGroupIds }))
        if (targetUser) {
          toastSuccess(t('users.groups_updated', { username: targetUser.username }))
        }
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

  const getGroupNames = (userId: number): string[] => {
    const gIds = userGroups[userId] || []
    return gIds.map(id => groups.find(g => g.id === id)?.name).filter(Boolean) as string[]
  }

  if (!canAdmin) return null

  return (
    <Layout>
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('users.title')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t('users.subtitle')}</p>
        </div>

        {/* Add user form */}
        <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-4">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200 mb-3">{t('users.add_user')}</h2>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[160px]">
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{t('users.username')}</label>
              <input
                type="text"
                value={newUsername}
                onChange={e => setNewUsername(e.target.value)}
                placeholder="username"
                maxLength={32}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex-1 min-w-[160px]">
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{t('users.password')}</label>
              <input
                type="password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder={t('users.password_min')}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="min-w-[160px]">
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{t('users.groups')}</label>
              <div className="flex flex-wrap gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded min-h-[38px]">
                {groups.map(g => (
                  <label key={g.id} className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newGroupIds.includes(g.id)}
                      onChange={() => setNewGroupIds(prev =>
                        prev.includes(g.id) ? prev.filter(id => id !== g.id) : [...prev, g.id]
                      )}
                      className="rounded border-slate-300 dark:border-slate-600 text-blue-500 focus:ring-blue-500"
                    />
                    <span className="text-xs text-slate-700 dark:text-slate-300">{g.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <button
              onClick={handleAddUser}
              disabled={adding}
              className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded transition-colors disabled:opacity-50"
            >
              {adding ? t('users.adding') : t('users.add')}
            </button>
          </div>
          {formError && <p className="text-sm text-red-600 dark:text-red-400 mt-2">{formError}</p>}
        </div>

        {/* User list */}
        {isLoading ? (
          <TableSkeleton columns={4} rows={3} />
        ) : users.length === 0 ? (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-12 text-center">
            <div className="text-slate-700 dark:text-slate-300 text-lg font-medium mb-2">{t('users.no_users')}</div>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
              {t('users.total_users', { count: users.length })}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <th className="text-left px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">{t('users.username')}</th>
                    <th className="text-left px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">{t('users.groups')}</th>
                    <th className="text-left px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">{t('users.created_at')}</th>
                    <th className="text-right px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">{t('users.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map(u => (
                    <tr key={u.id} className="border-b border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-100 dark:hover:bg-slate-700/30">
                      <td className="px-3 py-2 text-slate-800 dark:text-slate-200 font-medium">
                        {u.username}
                        {u.id === user?.id && (
                          <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-600 dark:text-blue-400">
                            {t('users.you')}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="relative">
                          {u.username === 'admin' ? (
                            <div className="flex flex-wrap gap-1 items-center">
                              {getGroupNames(u.id).map(name => (
                                <span key={name} className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[10px]">
                                  {name}
                                </span>
                              ))}
                              <span className="text-[10px] text-slate-400 dark:text-slate-500 ml-1">built-in</span>
                            </div>
                          ) : (
                            <>
                              <button
                                onClick={() => setGroupDropdownUserId(groupDropdownUserId === u.id ? null : u.id)}
                                className="flex flex-wrap gap-1 items-center min-w-[80px] px-2 py-1 rounded bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-600 transition-colors"
                              >
                                {getGroupNames(u.id).length > 0 ? (
                                  getGroupNames(u.id).map(name => (
                                    <span key={name} className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[10px]">
                                      {name}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-slate-400 dark:text-slate-500">-</span>
                                )}
                              </button>
                              {groupDropdownUserId === u.id && groups.length > 0 && (
                                <div
                                  ref={dropdownRef}
                                  className="absolute z-20 bottom-full mb-1 left-0 w-48 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md shadow-lg py-1 max-h-48 overflow-y-auto"
                                >
                                  {groups.map(g => {
                                    const isChecked = (userGroups[u.id] || []).includes(g.id)
                                    return (
                                      <label
                                        key={g.id}
                                        className="flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={isChecked}
                                          onChange={() => handleToggleGroup(u.id, g.id)}
                                          className="rounded border-slate-300 dark:border-slate-600 text-blue-500 focus:ring-blue-500"
                                        />
                                        <span className="text-xs text-slate-700 dark:text-slate-300">{g.name}</span>
                                      </label>
                                    )
                                  })}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                        {formatDate(u.created_at)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleResetPassword(u)}
                            className="text-xs px-2 py-1 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 transition-colors"
                          >
                            {t('users.reset_password')}
                          </button>
                          {u.id !== user?.id && (
                            <button
                              onClick={() => handleDelete(u)}
                              className="text-xs px-2 py-1 rounded bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 transition-colors"
                            >
                              {t('users.delete')}
                            </button>
                          )}
                        </div>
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
