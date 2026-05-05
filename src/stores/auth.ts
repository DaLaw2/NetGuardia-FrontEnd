import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { urls } from '@/config'
import { CSRF_HEADER, getOrCreateCsrfToken } from '@/composables/csrf'
import router from '@/router'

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

const TOKEN_KEY = 'netguardia_token'
const USER_KEY = 'netguardia_user'
const IDLE_TIMEOUT_MS = 30 * 60 * 1000 // 30 minutes of inactivity → auto-logout
const IDLE_EVENTS = ['mousedown', 'keydown', 'touchstart', 'scroll'] as const

function parseJwt(token: string): { exp: number; sub: number; username: string; role: string } | null {
  try {
    const base64Url = token.split('.')[1]
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    )
    return JSON.parse(jsonPayload)
  } catch {
    return null
  }
}

function isTokenExpired(token: string): boolean {
  const payload = parseJwt(token)
  if (!payload) return true
  return payload.exp <= Math.floor(Date.now() / 1000)
}

export function getStoredToken(): string | null {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token && !isTokenExpired(token)) return token
  return null
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const token = ref<string | null>(null)
  const isLoading = ref(true)
  let expiryTimer: ReturnType<typeof setInterval> | null = null
  let idleTimer: ReturnType<typeof setTimeout> | null = null

  const isAuthenticated = computed(() => !!token.value && !!user.value)
  const isAdmin = computed(() => user.value?.permissions?.includes('users:admin') ?? false)
  const permissions = computed(() => user.value?.permissions || [])

  function clearAuth() {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    token.value = null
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
        body: JSON.stringify({ username, password }),
      })

      const data = await response.json()

      if (response.status === 429) {
        return {
          success: false,
          error: data.error || '帳號已被暫時鎖定',
          retryAfterSecs: data.retry_after_secs,
        }
      }

      if (!response.ok) {
        return { success: false, error: data.error || '登入失敗' }
      }

      const { token: newToken, force_password_change } = data

      localStorage.setItem(TOKEN_KEY, newToken)

      // Fetch user info
      const meResponse = await fetch(urls.auth.me, {
        headers: { Authorization: `Bearer ${newToken}` },
      })

      if (meResponse.ok) {
        const meData = await meResponse.json()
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
        const payload = parseJwt(newToken)
        if (payload) {
          const newUser: User = {
            id: payload.sub,
            username: payload.username,
            permissions: [],
            groups: [],
          }
          localStorage.setItem(USER_KEY, JSON.stringify(newUser))
          user.value = newUser
        }
      }

      token.value = newToken
      startExpiryCheck()
      startIdleDetection()

      return { success: true, forcePasswordChange: force_password_change }
    } catch {
      return { success: false, error: '無法連接伺服器' }
    }
  }

  function logout() {
    clearAuth()
    stopExpiryCheck()
    stopIdleDetection()
    router.push('/login')
  }

  async function changePassword(
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!token.value) return { success: false, error: '未登入' }

    try {
      const response = await fetch(urls.auth.changePassword, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token.value}`,
          [CSRF_HEADER]: getOrCreateCsrfToken(),
        },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        return { success: false, error: data.error || '密碼變更失敗' }
      }

      return { success: true }
    } catch {
      return { success: false, error: '無法連接伺服器' }
    }
  }

  function startExpiryCheck() {
    stopExpiryCheck()
    expiryTimer = setInterval(() => {
      if (token.value && isTokenExpired(token.value)) {
        logout()
      }
    }, 60 * 1000)
  }

  function stopExpiryCheck() {
    if (expiryTimer) {
      clearInterval(expiryTimer)
      expiryTimer = null
    }
  }

  function resetIdleTimer() {
    if (idleTimer) clearTimeout(idleTimer)
    idleTimer = setTimeout(() => {
      if (token.value) logout()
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

  function init() {
    const storedToken = localStorage.getItem(TOKEN_KEY)
    const storedUser = localStorage.getItem(USER_KEY)

    if (storedToken && storedUser && !isTokenExpired(storedToken)) {
      token.value = storedToken
      try {
        user.value = JSON.parse(storedUser)
      } catch {
        clearAuth()
      }
      startExpiryCheck()
      startIdleDetection()
    } else {
      clearAuth()
    }
    isLoading.value = false
  }

  function cleanup() {
    stopExpiryCheck()
    stopIdleDetection()
  }

  return {
    user, token, isLoading,
    isAuthenticated, isAdmin, permissions,
    hasPermission, login, logout, changePassword,
    init, cleanup,
  }
})
