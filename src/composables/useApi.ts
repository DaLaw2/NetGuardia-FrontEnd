import { useAuthStore } from '@/stores/auth'
import { CSRF_HEADER, getOrCreateCsrfToken } from '@/composables/csrf'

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
    } catch {}
    throw new Error('Setup required')
  }
}

type HeaderOptions = {
  includeContentType?: boolean
  includeCsrf?: boolean
}

type ResponseMode = 'json' | 'jsonOrNull' | 'jsonOrText'

function getHeaders(opts: HeaderOptions = {}): Record<string, string> {
  const { includeContentType = true, includeCsrf = false } = opts
  const headers: Record<string, string> = {}
  if (includeContentType) {
    headers['Content-Type'] = 'application/json'
  }
  if (includeCsrf) {
    headers[CSRF_HEADER] = getOrCreateCsrfToken()
  }
  return headers
}

function errorMessageFromBody(body: unknown, fallback: string): string {
  if (body && typeof body === 'object' && 'message' in body) {
    const message = (body as { message?: unknown }).message
    if (typeof message === 'string' && message.length > 0) {
      return message
    }
  }
  if (body && typeof body === 'object' && 'error' in body) {
    const error = (body as { error?: unknown }).error
    if (typeof error === 'string' && error.length > 0) {
      return error
    }
  }
  return fallback
}

async function throwIfNotOk(res: Response): Promise<void> {
  if (res.ok) {
    return
  }
  const errorData = await res.json().catch(() => ({}))
  throw new Error(errorMessageFromBody(errorData, `HTTP ${res.status}`))
}

async function parseSuccessBody<T>(res: Response, mode: ResponseMode): Promise<T> {
  if (mode === 'json') {
    return res.json()
  }

  const contentType = res.headers.get('Content-Type')
  if (mode === 'jsonOrNull') {
    if (contentType?.includes('application/json')) {
      return res.json()
    }
    return null as T
  }

  const text = await res.text()
  try {
    return JSON.parse(text)
  } catch {
    return text as T
  }
}

export function useApi() {
  async function request<T = unknown>(url: string, init: RequestInit, mode: ResponseMode): Promise<T> {
    const res = await fetch(url, { credentials: 'same-origin', ...init })
    await handleResponse(res)
    await throwIfNotOk(res)
    return parseSuccessBody<T>(res, mode)
  }

  async function get<T = unknown>(url: string): Promise<T> {
    return request<T>(url, { headers: getHeaders({ includeContentType: false }) }, 'json')
  }

  async function post<T = unknown>(url: string, data?: unknown): Promise<T> {
    return request<T>(url, {
      method: 'POST',
      headers: getHeaders({ includeCsrf: true }),
      body: data !== undefined ? JSON.stringify(data) : undefined,
    }, 'jsonOrNull')
  }

  async function put<T = unknown>(url: string, data?: unknown): Promise<T> {
    return request<T>(url, {
      method: 'PUT',
      headers: getHeaders({ includeCsrf: true }),
      body: data !== undefined ? JSON.stringify(data) : undefined,
    }, 'jsonOrNull')
  }

  async function del<T = unknown>(url: string, data?: unknown): Promise<T> {
    return request<T>(url, {
      method: 'DELETE',
      headers: getHeaders({ includeCsrf: true }),
      body: data !== undefined ? JSON.stringify(data) : undefined,
    }, 'jsonOrText')
  }

  async function postFormData<T = unknown>(
    url: string,
    formData: FormData,
    onProgress?: (loaded: number, total: number) => void,
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', url)
      xhr.withCredentials = true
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
          const message = errorMessageFromBody(body, `HTTP ${xhr.status}`)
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
