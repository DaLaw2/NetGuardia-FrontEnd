import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))

const USER_KEY = 'netguardia_user'
const CSRF_KEY = 'netguardia_csrf'

const mockUser = {
  id: 1,
  username: 'admin',
  role: 'admin',
  permissions: ['users:admin', 'acl:read', 'acl:write'],
  groups: ['admins'],
  csrf_token: 'signed-csrf-token',
}

describe('auth store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    sessionStorage.clear()
    vi.useFakeTimers()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('init', () => {
    it('loads the current user from the session cookie', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => mockUser,
      }))

      const store = useAuthStore()
      await store.init()

      expect(store.user).toEqual({
        id: 1,
        username: 'admin',
        role: 'admin',
        permissions: ['users:admin', 'acl:read', 'acl:write'],
        groups: ['admins'],
      })
      expect(store.isAuthenticated).toBe(true)
      expect(localStorage.getItem(CSRF_KEY)).toBe('signed-csrf-token')
    })

    it('clears auth state when the session is not valid', async () => {
      localStorage.setItem(USER_KEY, JSON.stringify(mockUser))
      localStorage.setItem(CSRF_KEY, 'signed-csrf-token')
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ error: 'Unauthorized' }),
      }))

      const store = useAuthStore()
      await store.init()

      expect(store.user).toBeNull()
      expect(localStorage.getItem(USER_KEY)).toBeNull()
      expect(localStorage.getItem(CSRF_KEY)).toBeNull()
    })
  })

  describe('login', () => {
    it('success sets the user and csrf token', async () => {
      vi.stubGlobal('fetch', vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({ force_password_change: false, csrf_token: 'login-csrf-token' }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockUser,
        })
      )

      const store = useAuthStore()
      const result = await store.login('admin', 'password')

      expect(result.success).toBe(true)
      expect(result.forcePasswordChange).toBe(false)
      expect(store.user?.username).toBe('admin')
      expect(localStorage.getItem(CSRF_KEY)).toBe('signed-csrf-token')
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/api/auth/login'), expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
      }))
    })

    it('429 rate limiting returns retryAfterSecs', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({ error: 'Too many attempts', retry_after_secs: 30 }),
      }))

      const store = useAuthStore()
      const result = await store.login('admin', 'wrong')

      expect(result.success).toBe(false)
      expect(result.retryAfterSecs).toBe(30)
      expect(result.error).toBe('Too many attempts')
    })
  })

  describe('logout', () => {
    it('clears state and localStorage', async () => {
      vi.stubGlobal('fetch', vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockUser,
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ message: 'Logged out' }),
        })
      )

      const store = useAuthStore()
      await store.init()
      await store.logout()

      expect(store.user).toBeNull()
      expect(localStorage.getItem(USER_KEY)).toBeNull()
      expect(localStorage.getItem(CSRF_KEY)).toBeNull()
      expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining('/api/auth/logout'), expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
      }))
    })
  })

  describe('changePassword', () => {
    it('sends CSRF header with password change request', async () => {
      localStorage.setItem(CSRF_KEY, 'signed-csrf-token')
      vi.stubGlobal('fetch', vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockUser,
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({ success: true }),
        })
      )

      const store = useAuthStore()
      await store.init()
      const result = await store.changePassword('old', 'new')

      expect(result.success).toBe(true)
      expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining('/api/auth/change-password'), {
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'X-CSRF-Token': 'signed-csrf-token',
        }),
        credentials: 'same-origin',
        body: JSON.stringify({
          current_password: 'old',
          new_password: 'new',
        }),
      })
    })
  })

  describe('hasPermission', () => {
    it('returns true for existing permission', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => mockUser,
      }))
      const store = useAuthStore()
      await store.init()

      expect(store.hasPermission('users', 'admin')).toBe(true)
      expect(store.hasPermission('acl', 'read')).toBe(true)
    })

    it('returns false for missing permission', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => mockUser,
      }))
      const store = useAuthStore()
      await store.init()

      expect(store.hasPermission('ml', 'write')).toBe(false)
    })

    it('returns false when no user', () => {
      const store = useAuthStore()
      expect(store.hasPermission('users', 'admin')).toBe(false)
    })
  })
})
