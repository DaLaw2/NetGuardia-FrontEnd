import { useAuthStore, getStoredToken } from '@/stores/auth'

const CSRF_STORAGE_KEY = 'netguardia_csrf'
const CSRF_HEADER = 'X-CSRF-Token'

function getOrCreateCsrfToken(): string {
  let token = sessionStorage.getItem(CSRF_STORAGE_KEY)
  if (!token) {
    token =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)
    sessionStorage.setItem(CSRF_STORAGE_KEY, token)
  }
  return token
}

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

type HeaderOptions = {
  includeContentType?: boolean
  includeCsrf?: boolean
}

function getHeaders(opts: HeaderOptions = {}): Record<string, string> {
  const { includeContentType = true, includeCsrf = false } = opts
  const headers: Record<string, string> = {}
  const token = getStoredToken()
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  if (includeContentType) {
    headers['Content-Type'] = 'application/json'
  }
  if (includeCsrf) {
    headers[CSRF_HEADER] = getOrCreateCsrfToken()
  }
  return headers
}

export function useApi() {
  async function get<T = any>(url: string): Promise<T> {
    const res = await fetch(url, { headers: getHeaders({ includeContentType: false }) })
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
      headers: getHeaders({ includeCsrf: true }),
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
      headers: getHeaders({ includeCsrf: true }),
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
      headers: getHeaders({ includeCsrf: true }),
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

  /**
   * Multipart upload — caller hands us a FormData. Token + CSRF go on headers,
   * Content-Type is omitted so the browser writes its own boundary.
   * onProgress fires with (loaded, total) when the platform reports it.
   */
  async function postFormData<T = any>(
    url: string,
    formData: FormData,
    onProgress?: (loaded: number, total: number) => void,
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', url)
      const headers = getHeaders({ includeContentType: false, includeCsrf: true })
      for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v)
      if (onProgress) {
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) onProgress(ev.loaded, ev.total)
        }
      }
      xhr.onload = () => {
        if (xhr.status === 401) {
          const authStore = useAuthStore()
          authStore.logout()
          reject(new Error('Unauthorized'))
          return
        }
        const ct = xhr.getResponseHeader('Content-Type') || ''
        const body = ct.includes('application/json')
          ? (() => { try { return JSON.parse(xhr.responseText) } catch { return {} } })()
          : xhr.responseText
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(body as T)
        } else {
          const message = (body && typeof body === 'object' && (body as any).error) || `HTTP ${xhr.status}`
          const err = new Error(message) as Error & { status?: number; body?: unknown }
          err.status = xhr.status
          err.body = body
          reject(err)
        }
      }
      xhr.onerror = () => reject(new Error('Network error'))
      xhr.send(formData)
    })
  }

  return { get, post, put, del, postFormData }
}
