import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))

const TOKEN_KEY = 'netguardia_token'
const USER_KEY = 'netguardia_user'

function makeJwt(payload: Record<string, any>): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = btoa(JSON.stringify(payload))
  return `${header}.${body}.fake-signature`
}

function futureExp(seconds = 3600): number {
  return Math.floor(Date.now() / 1000) + seconds
}

function pastExp(): number {
  return Math.floor(Date.now() / 1000) - 60
}

const mockUser = {
  id: 1,
  username: 'admin',
  role: 'admin',
  permissions: ['users:admin', 'acl:read', 'acl:write'],
  groups: ['admins'],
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
    it('loads token and user from localStorage', () => {
      const token = makeJwt({ exp: futureExp(), sub: 1, username: 'admin', role: 'admin' })
      localStorage.setItem(TOKEN_KEY, token)
      localStorage.setItem(USER_KEY, JSON.stringify(mockUser))

      const store = useAuthStore()
      store.init()

      expect(store.token).toBe(token)
      expect(store.user).toEqual(mockUser)
      expect(store.isAuthenticated).toBe(true)
    })

    it('clears expired token', () => {
      const token = makeJwt({ exp: pastExp(), sub: 1, username: 'admin', role: 'admin' })
      localStorage.setItem(TOKEN_KEY, token)
      localStorage.setItem(USER_KEY, JSON.stringify(mockUser))

      const store = useAuthStore()
      store.init()

      expect(store.token).toBeNull()
      expect(store.user).toBeNull()
      expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
    })
  })

  describe('login', () => {
    it('success — sets token and user', async () => {
      const token = makeJwt({ exp: futureExp(), sub: 1, username: 'admin', role: 'admin' })

      vi.stubGlobal('fetch', vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({ token, force_password_change: false }),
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
      expect(store.token).toBe(token)
      expect(store.user).toEqual(mockUser)
      expect(localStorage.getItem(TOKEN_KEY)).toBe(token)
    })

    it('429 rate limiting — returns retryAfterSecs', async () => {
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
    it('clears state and localStorage', () => {
      const store = useAuthStore()
      const token = makeJwt({ exp: futureExp(), sub: 1, username: 'admin', role: 'admin' })
      localStorage.setItem(TOKEN_KEY, token)
      localStorage.setItem(USER_KEY, JSON.stringify(mockUser))
      store.init()

      store.logout()

      expect(store.token).toBeNull()
      expect(store.user).toBeNull()
      expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
      expect(localStorage.getItem(USER_KEY)).toBeNull()
    })
  })

  describe('changePassword', () => {
    it('sends CSRF header with password change request', async () => {
      const token = makeJwt({ exp: futureExp(), sub: 1, username: 'admin', role: 'admin' })
      localStorage.setItem(TOKEN_KEY, token)
      localStorage.setItem(USER_KEY, JSON.stringify(mockUser))
      sessionStorage.setItem('netguardia_csrf', 'csrf-test-token')
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true }),
      }))

      const store = useAuthStore()
      store.init()
      const result = await store.changePassword('old', 'new')

      expect(result.success).toBe(true)
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/api/auth/change-password'), {
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'X-CSRF-Token': 'csrf-test-token',
        }),
        body: JSON.stringify({
          current_password: 'old',
          new_password: 'new',
        }),
      })
    })
  })

  describe('hasPermission', () => {
    it('returns true for existing permission', () => {
      const store = useAuthStore()
      const token = makeJwt({ exp: futureExp(), sub: 1, username: 'admin', role: 'admin' })
      localStorage.setItem(TOKEN_KEY, token)
      localStorage.setItem(USER_KEY, JSON.stringify(mockUser))
      store.init()

      expect(store.hasPermission('users', 'admin')).toBe(true)
      expect(store.hasPermission('acl', 'read')).toBe(true)
    })

    it('returns false for missing permission', () => {
      const store = useAuthStore()
      const token = makeJwt({ exp: futureExp(), sub: 1, username: 'admin', role: 'admin' })
      localStorage.setItem(TOKEN_KEY, token)
      localStorage.setItem(USER_KEY, JSON.stringify(mockUser))
      store.init()

      expect(store.hasPermission('ml', 'write')).toBe(false)
    })

    it('returns false when no user', () => {
      const store = useAuthStore()
      expect(store.hasPermission('users', 'admin')).toBe(false)
    })
  })

  describe('token expiry check', () => {
    it('auto-logouts when token expires', () => {
      const store = useAuthStore()
      // Token expires in 30 seconds
      const token = makeJwt({ exp: Math.floor(Date.now() / 1000) + 30, sub: 1, username: 'admin', role: 'admin' })
      localStorage.setItem(TOKEN_KEY, token)
      localStorage.setItem(USER_KEY, JSON.stringify(mockUser))
      store.init()

      expect(store.token).toBe(token)

      // Advance time past expiry + interval check (60s interval)
      vi.advanceTimersByTime(31 * 1000) // token now expired
      vi.advanceTimersByTime(60 * 1000) // trigger interval check

      expect(store.token).toBeNull()
      expect(store.user).toBeNull()
    })
  })
})
