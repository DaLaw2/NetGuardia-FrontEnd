import { useAuth } from '../providers/AuthProvider'

export function usePermission(resource: string, action: string = 'read'): boolean {
  const { user } = useAuth()
  if (!user?.permissions) return false
  return user.permissions.includes(`${resource}:${action}`)
}
