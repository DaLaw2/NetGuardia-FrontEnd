import { useAuthStore } from '@/stores/auth'

export function usePermission(resource: string, action: string): boolean {
  const authStore = useAuthStore()
  return authStore.hasPermission(resource, action)
}
