import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

const mockLogout = vi.fn()

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    token: 'test-token',
    logout: mockLogout,
  }),
  getStoredToken: () => 'test-token',
}))

import { useApi } from '@/composables/useApi'

function mockFetchResponse(options: {
  status?: number
  ok?: boolean
  json?: unknown
  contentType?: string
  text?: string
}) {
  const {
    status = 200,
    ok = status >= 200 && status < 300,
    json,
    contentType = 'application/json',
    text,
  } = options

  const headers = new Headers()
  if (contentType) {
    headers.set('Content-Type', contentType)
  }

  return vi.fn().mockResolvedValue({
    status,
    ok,
    headers,
    json: vi.fn().mockResolvedValue(json),
    text: vi.fn().mockResolvedValue(text ?? JSON.stringify(json)),
    clone: function (this: { json: () => Promise<unknown> }) {
      return { json: this.json }
    },
  } as unknown as Response)
}

describe('useApi', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    sessionStorage.clear()
    vi.restoreAllMocks()
    mockLogout.mockClear()
  })

  it('GET request returns JSON data', async () => {
    const payload = { id: 1, name: 'test' }
    vi.stubGlobal('fetch', mockFetchResponse({ json: payload }))

    const { get } = useApi()
    const result = await get('/api/test')

    expect(result).toEqual(payload)
    expect(fetch).toHaveBeenCalledWith('/api/test', {
      headers: expect.objectContaining({ Authorization: 'Bearer test-token' }),
    })
  })

  it('POST request sends body as JSON', async () => {
    const body = { name: 'new-item' }
    const response = { id: 2, name: 'new-item' }
    vi.stubGlobal('fetch', mockFetchResponse({ json: response }))

    const { post } = useApi()
    const result = await post('/api/items', body)

    expect(result).toEqual(response)
    expect(fetch).toHaveBeenCalledWith('/api/items', {
      method: 'POST',
      headers: expect.objectContaining({
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
        'X-CSRF-Token': expect.any(String),
      }),
      body: JSON.stringify(body),
    })
  })

  it('PUT request sends body as JSON', async () => {
    const body = { name: 'updated' }
    const response = { id: 1, name: 'updated' }
    vi.stubGlobal('fetch', mockFetchResponse({ json: response }))

    const { put } = useApi()
    const result = await put('/api/items/1', body)

    expect(result).toEqual(response)
    expect(fetch).toHaveBeenCalledWith('/api/items/1', {
      method: 'PUT',
      headers: expect.objectContaining({
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
        'X-CSRF-Token': expect.any(String),
      }),
      body: JSON.stringify(body),
    })
  })

  it('DELETE request uses DELETE method', async () => {
    vi.stubGlobal('fetch', mockFetchResponse({ json: { success: true } }))

    const { del } = useApi()
    const result = await del('/api/items/1')

    expect(result).toEqual({ success: true })
    expect(fetch).toHaveBeenCalledWith('/api/items/1', {
      method: 'DELETE',
      headers: expect.objectContaining({
        Authorization: 'Bearer test-token',
        'X-CSRF-Token': expect.any(String),
      }),
      body: undefined,
    })
  })

  it('401 response triggers logout and throws', async () => {
    vi.stubGlobal('fetch', mockFetchResponse({ status: 401 }))

    const { get } = useApi()

    await expect(get('/api/protected')).rejects.toThrow('Unauthorized')
    expect(mockLogout).toHaveBeenCalled()
  })

  it('503 with setup_required redirects to /setup', async () => {
    const originalHref = window.location.href
    const hrefSetter = vi.fn()
    Object.defineProperty(window, 'location', {
      value: {
        ...window.location,
        pathname: '/dashboard',
        get href() {
          return originalHref
        },
        set href(v: string) {
          hrefSetter(v)
        },
      },
      writable: true,
      configurable: true,
    })

    vi.stubGlobal(
      'fetch',
      mockFetchResponse({ status: 503, json: { setup_required: true } }),
    )

    const { get } = useApi()

    await expect(get('/api/test')).rejects.toThrow('Setup required')
    expect(hrefSetter).toHaveBeenCalledWith('/setup')
  })

  it('Authorization header is included when token exists', async () => {
    vi.stubGlobal('fetch', mockFetchResponse({ json: {} }))

    const { get } = useApi()
    await get('/api/test')

    const callArgs = vi.mocked(fetch).mock.calls[0]
    const headers = callArgs[1]?.headers as Record<string, string>
    expect(headers['Authorization']).toBe('Bearer test-token')
  })

  it('non-JSON response returns null for post()', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetchResponse({
        json: undefined,
        contentType: 'text/plain',
        text: 'OK',
      }),
    )

    const { post } = useApi()
    const result = await post('/api/action')

    expect(result).toBeNull()
  })
})
