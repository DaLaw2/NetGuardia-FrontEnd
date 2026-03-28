import { useAuthStore, getStoredToken } from '@/stores/auth'

async function handleResponse(res: Response): Promise<void> {
  if (res.status === 401) {
    const authStore = useAuthStore()
    authStore.logout()
    throw new Error('Unauthorized')
  }
  if (res.status === 503) {
    try {
      const data = await res.clone().json()
      if (data.setup_required && window.location.pathname !== '/setup') {
        window.location.href = '/setup'
      }
    } catch { /* not JSON */ }
    throw new Error('Setup required')
  }
}

function getHeaders(includeContentType = true): Record<string, string> {
  const headers: Record<string, string> = {}
  const token = getStoredToken()
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  if (includeContentType) {
    headers['Content-Type'] = 'application/json'
  }
  return headers
}

export function useApi() {
  async function get<T = any>(url: string): Promise<T> {
    const res = await fetch(url, { headers: getHeaders(false) })
    await handleResponse(res)
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}))
      throw new Error(errorData.error || `HTTP ${res.status}`)
    }
    return res.json()
  }

  async function post<T = any>(url: string, data?: unknown): Promise<T> {
    const res = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: data !== undefined ? JSON.stringify(data) : undefined,
    })
    await handleResponse(res)
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}))
      throw new Error(errorData.error || `HTTP ${res.status}`)
    }
    const contentType = res.headers.get('Content-Type')
    if (contentType?.includes('application/json')) {
      return res.json()
    }
    return null as T
  }

  async function put<T = any>(url: string, data?: unknown): Promise<T> {
    const res = await fetch(url, {
      method: 'PUT',
      headers: getHeaders(),
      body: data !== undefined ? JSON.stringify(data) : undefined,
    })
    await handleResponse(res)
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}))
      throw new Error(errorData.error || `HTTP ${res.status}`)
    }
    const contentType = res.headers.get('Content-Type')
    if (contentType?.includes('application/json')) {
      return res.json()
    }
    return null as T
  }

  async function del<T = any>(url: string, data?: unknown): Promise<T> {
    const res = await fetch(url, {
      method: 'DELETE',
      headers: getHeaders(),
      body: data !== undefined ? JSON.stringify(data) : undefined,
    })
    await handleResponse(res)
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}))
      throw new Error(errorData.error || `HTTP ${res.status}`)
    }
    const text = await res.text()
    try {
      return JSON.parse(text)
    } catch {
      return text as T
    }
  }

  return { get, post, put, del }
}
