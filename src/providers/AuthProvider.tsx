import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/router'
import { urls } from '../config'

interface User {
  id: number
  username: string
  role?: string
  permissions: string[]
  groups?: string[]
}

interface AuthContextType {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (username: string, password: string) => Promise<LoginResult>
  logout: () => void
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ success: boolean; error?: string }>
  isAdmin: boolean
  permissions: string[]
  hasPermission: (resource: string, action: string) => boolean
}

interface LoginResult {
  success: boolean
  error?: string
  forcePasswordChange?: boolean
  retryAfterSecs?: number
}

const AuthContext = createContext<AuthContextType | null>(null)

const TOKEN_KEY = 'netguardia_token'
const USER_KEY = 'netguardia_user'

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

function isTokenExpiringSoon(token: string, thresholdMinutes: number = 10): boolean {
  const payload = parseJwt(token)
  if (!payload) return true
  const now = Math.floor(Date.now() / 1000)
  return payload.exp - now < thresholdMinutes * 60
}

function isTokenExpired(token: string): boolean {
  const payload = parseJwt(token)
  if (!payload) return true
  const now = Math.floor(Date.now() / 1000)
  return payload.exp <= now
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const router = useRouter()
  const expiryCheckRef = useRef<NodeJS.Timeout | null>(null)

  // Load stored auth on mount
  useEffect(() => {
    const storedToken = localStorage.getItem(TOKEN_KEY)
    const storedUser = localStorage.getItem(USER_KEY)

    if (storedToken && storedUser && !isTokenExpired(storedToken)) {
      setToken(storedToken)
      try {
        setUser(JSON.parse(storedUser))
      } catch {
        clearAuth()
      }
    } else {
      clearAuth()
    }
    setIsLoading(false)
  }, [])

  // Periodically check token expiry
  useEffect(() => {
    if (!token) return

    const checkExpiry = () => {
      if (isTokenExpired(token)) {
        clearAuth()
        router.push('/login')
      }
    }

    expiryCheckRef.current = setInterval(checkExpiry, 60 * 1000) // Check every minute
    return () => {
      if (expiryCheckRef.current) clearInterval(expiryCheckRef.current)
    }
  }, [token, router])

  const clearAuth = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    setToken(null)
    setUser(null)
  }, [])

  const login = useCallback(async (username: string, password: string): Promise<LoginResult> => {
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

      const { token: newToken, role, force_password_change } = data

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
        setUser(newUser)
      } else {
        // Fallback: use data from login response
        const payload = parseJwt(newToken)
        if (payload) {
          const newUser: User = {
            id: payload.sub,
            username: payload.username,
            permissions: [],
            groups: [],
          }
          localStorage.setItem(USER_KEY, JSON.stringify(newUser))
          setUser(newUser)
        }
      }

      setToken(newToken)

      return {
        success: true,
        forcePasswordChange: force_password_change,
      }
    } catch (error) {
      return { success: false, error: '無法連接伺服器' }
    }
  }, [])

  const logout = useCallback(() => {
    clearAuth()
    router.push('/login')
  }, [clearAuth, router])

  const changePassword = useCallback(async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!token) return { success: false, error: '未登入' }

    try {
      const response = await fetch(urls.auth.changePassword, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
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
  }, [token])

  const hasPermission = useCallback((resource: string, action: string): boolean => {
    if (!user?.permissions) return false
    return user.permissions.includes(`${resource}:${action}`)
  }, [user])

  const value: AuthContextType = {
    user,
    token,
    isAuthenticated: !!token && !!user,
    isLoading,
    login,
    logout,
    changePassword,
    isAdmin: user?.permissions?.includes('users:admin') ?? false,
    permissions: user?.permissions || [],
    hasPermission,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null
  const token = localStorage.getItem(TOKEN_KEY)
  if (token && !isTokenExpired(token)) return token
  return null
}
