import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { urls } from '@/config'
import { CSRF_HEADER, clearCsrfToken, getOrCreateCsrfToken, setCsrfToken } from '@/composables/csrf'
import { i18n } from '@/main'
import router from '@/router'

function t(key: string): string {
  return (i18n.global as unknown as { t: (k: string) => string }).t(key)
}

export interface User {
  id: number
  username: string
  role?: string
  permissions: string[]
  groups?: string[]
}

export interface LoginResult {
  success: boolean
  error?: string
  forcePasswordChange?: boolean
  retryAfterSecs?: number
}

const USER_KEY = 'netguardia_user'
const IDLE_TIMEOUT_MS = 30 * 60 * 1000
const IDLE_EVENTS = ['mousedown', 'keydown', 'touchstart', 'scroll'] as const

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const isLoading = ref(true)
  let idleTimer: ReturnType<typeof setTimeout> | null = null

  const isAuthenticated = computed(() => !!user.value)
  const isAdmin = computed(() => user.value?.permissions?.includes('users:admin') ?? false)
  const permissions = computed(() => user.value?.permissions || [])

  function clearAuth() {
    localStorage.removeItem(USER_KEY)
    clearCsrfToken()
    user.value = null
  }

  function hasPermission(resource: string, action: string): boolean {
    if (!user.value?.permissions) return false
    return user.value.permissions.includes(`${resource}:${action}`)
  }

  async function login(username: string, password: string): Promise<LoginResult> {
    try {
      const response = await fetch(urls.auth.login, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ username, password }),
      })

      const data = await response.json()

      if (response.status === 429) {
        return {
          success: false,
          error: data.error || t('login.lockout_msg'),
          retryAfterSecs: data.retry_after_secs,
        }
      }

      if (!response.ok) {
        return { success: false, error: data.error || t('login.login_failed') }
      }

      const { force_password_change, csrf_token } = data
      if (typeof csrf_token === 'string' && csrf_token.length > 0) {
        setCsrfToken(csrf_token)
      }

      const meResponse = await fetch(urls.auth.me, {
        credentials: 'same-origin',
      })

      if (meResponse.ok) {
        const meData = await meResponse.json()
        if (typeof meData.csrf_token === 'string' && meData.csrf_token.length > 0) {
          setCsrfToken(meData.csrf_token)
        }
        const newUser: User = {
          id: meData.id,
          username: meData.username,
          role: meData.role,
          permissions: meData.permissions || [],
          groups: meData.groups || [],
        }
        localStorage.setItem(USER_KEY, JSON.stringify(newUser))
        user.value = newUser
      } else {
        clearAuth()
        return { success: false, error: t('login.login_failed') }
      }

      startIdleDetection()

      return { success: true, forcePasswordChange: force_password_change }
    } catch {
      return { success: false, error: t('common.connection_error') }
    }
  }

  async function logout() {
    try {
      await fetch(urls.auth.logout, {
        method: 'POST',
        headers: { [CSRF_HEADER]: getOrCreateCsrfToken() },
        credentials: 'same-origin',
      })
    } catch {
    }
    clearAuth()
    stopIdleDetection()
    router.push('/login')
  }

  async function changePassword(
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!user.value) return { success: false, error: t('common.not_logged_in') }

    try {
      const response = await fetch(urls.auth.changePassword, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          [CSRF_HEADER]: getOrCreateCsrfToken(),
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        return { success: false, error: data.error || t('login.change_failed') }
      }

      clearAuth()
      stopIdleDetection()
      router.push('/login')

      return { success: true }
    } catch {
      return { success: false, error: t('common.connection_error') }
    }
  }

  function resetIdleTimer() {
    if (idleTimer) clearTimeout(idleTimer)
    idleTimer = setTimeout(() => {
      if (user.value) logout()
    }, IDLE_TIMEOUT_MS)
  }

  function startIdleDetection() {
    stopIdleDetection()
    for (const event of IDLE_EVENTS) {
      window.addEventListener(event, resetIdleTimer, { passive: true })
    }
    resetIdleTimer()
  }

  function stopIdleDetection() {
    if (idleTimer) {
      clearTimeout(idleTimer)
      idleTimer = null
    }
    for (const event of IDLE_EVENTS) {
      window.removeEventListener(event, resetIdleTimer)
    }
  }

  async function init() {
    try {
      const response = await fetch(urls.auth.me, {
        credentials: 'same-origin',
      })
      if (!response.ok) {
        clearAuth()
        return
      }
      const meData = await response.json()
      if (typeof meData.csrf_token === 'string' && meData.csrf_token.length > 0) {
        setCsrfToken(meData.csrf_token)
      }
      const newUser: User = {
        id: meData.id,
        username: meData.username,
        role: meData.role,
        permissions: meData.permissions || [],
        groups: meData.groups || [],
      }
      localStorage.setItem(USER_KEY, JSON.stringify(newUser))
      user.value = newUser
      startIdleDetection()
    } catch {
      clearAuth()
    } finally {
      isLoading.value = false
    }
  }

  function cleanup() {
    stopIdleDetection()
  }

  return {
    user, isLoading,
    isAuthenticated, isAdmin, permissions,
    hasPermission, login, logout, changePassword,
    init, cleanup,
  }
})
