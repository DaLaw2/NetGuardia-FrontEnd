import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

vi.mock('@/stores/auth', () => ({
  getStoredToken: () => 'fake-token',
}))

vi.mock('@/config', () => ({
  websocketUrl: {
    health: (t: string) => `ws://test/health?token=${t}`,
    alerts: (t: string) => `ws://test/alerts?token=${t}`,
    fusion: (t: string) => `ws://test/fusion?token=${t}`,
    flows: (t: string) => `ws://test/flows?token=${t}`,
    drops: (t: string) => `ws://test/drops?token=${t}`,
  },
  urls: {
    system: {
      bootTime: '/api/system/boot-time',
    },
  },
}))

class MockWebSocket {
  static instances: MockWebSocket[] = []
  static CONNECTING = 0
  static OPEN = 1
  static CLOSING = 2
  static CLOSED = 3

  onopen: ((ev?: any) => void) | null = null
  onmessage: ((ev: any) => void) | null = null
  onclose: ((ev?: any) => void) | null = null
  onerror: ((ev?: any) => void) | null = null
  readyState = MockWebSocket.CONNECTING
  url: string

  constructor(url: string) {
    this.url = url
    MockWebSocket.instances.push(this)
  }

  send = vi.fn()
  close = vi.fn(() => {
    this.readyState = MockWebSocket.CLOSED
  })

  // Test helpers
  simulateOpen() {
    this.readyState = MockWebSocket.OPEN
    this.onopen?.()
  }

  simulateMessage(data: any) {
    this.onmessage?.({ data: JSON.stringify(data) })
  }

  simulateClose() {
    this.readyState = MockWebSocket.CLOSED
    this.onclose?.()
  }
}

// Also set static constants matching native WebSocket
Object.defineProperty(MockWebSocket, 'CONNECTING', { value: 0 })
Object.defineProperty(MockWebSocket, 'OPEN', { value: 1 })
Object.defineProperty(MockWebSocket, 'CLOSING', { value: 2 })
Object.defineProperty(MockWebSocket, 'CLOSED', { value: 3 })

vi.stubGlobal('WebSocket', MockWebSocket)

// We need to import the store AFTER mocks are set up
import { useWebSocketStore } from '@/stores/websocket'

describe('websocket store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    MockWebSocket.instances = []
    vi.useFakeTimers()
    // Stub fetch for init() boot time call
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ boot_time: 1234567890 }),
    }))
    // Ensure document.visibilityState is 'visible' by default
    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      writable: true,
      configurable: true,
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('connectChannel', () => {
    it('creates WebSocket with correct URL', async () => {
      const store = useWebSocketStore()
      await store.init()

      // init connects all 5 channels
      expect(MockWebSocket.instances.length).toBe(5)
      const urls = MockWebSocket.instances.map(ws => ws.url)
      expect(urls).toContain('ws://test/health?token=fake-token')
      expect(urls).toContain('ws://test/alerts?token=fake-token')
      expect(urls).toContain('ws://test/fusion?token=fake-token')
      expect(urls).toContain('ws://test/flows?token=fake-token')
      expect(urls).toContain('ws://test/drops?token=fake-token')
    })
  })

  describe('concurrent connect guard', () => {
    it('does not create duplicate WebSocket for same channel', async () => {
      const store = useWebSocketStore()
      await store.init()
      const countAfterInit = MockWebSocket.instances.length

      // Calling init again should not create new connections since
      // existing ones are still CONNECTING (readyState 0)
      await store.init()
      expect(MockWebSocket.instances.length).toBe(countAfterInit)
    })
  })

  describe('reconnect with exponential backoff', () => {
    it('retries with increasing delays after close', async () => {
      const store = useWebSocketStore()
      await store.init()

      // Use a helper to count only health instances
      const healthInstances = () => MockWebSocket.instances.filter(ws => ws.url.includes('health'))

      const healthWs = healthInstances()[0]
      healthWs.simulateOpen()

      // First close — should retry after 1000ms (initial retryDelay)
      healthWs.simulateClose()
      expect(healthInstances().length).toBe(1) // still just the original

      vi.advanceTimersByTime(999)
      expect(healthInstances().length).toBe(1) // not yet
      vi.advanceTimersByTime(1)
      expect(healthInstances().length).toBe(2) // reconnected

      // Second close WITHOUT opening first — retryDelay was doubled to 2000
      // (onopen resets retryDelay, so we skip open to test backoff growth)
      const healthWs2 = healthInstances()[1]
      healthWs2.simulateClose()

      vi.advanceTimersByTime(1999)
      expect(healthInstances().length).toBe(2) // not yet — delay is 2000ms
      vi.advanceTimersByTime(1)
      expect(healthInstances().length).toBe(3) // reconnected with doubled delay
    })
  })

  describe('closeAll', () => {
    it('closes all connected WebSockets', async () => {
      const store = useWebSocketStore()
      await store.init()

      MockWebSocket.instances.forEach(ws => ws.simulateOpen())

      store.closeAll()

      MockWebSocket.instances.forEach(ws => {
        expect(ws.close).toHaveBeenCalled()
      })
    })
  })

  describe('updateFlowSubscription', () => {
    it('sends message on open flows channel', async () => {
      const store = useWebSocketStore()
      await store.init()

      const flowsWs = MockWebSocket.instances.find(ws => ws.url.includes('flows'))!
      flowsWs.simulateOpen()

      const sub = { direction: 'ingress' as const, top_n: 10 }
      store.updateFlowSubscription(sub)

      expect(flowsWs.send).toHaveBeenCalledWith(JSON.stringify(sub))
    })
  })

  describe('data updates on message', () => {
    it('updates shallowRef when message received', async () => {
      const store = useWebSocketStore()
      await store.init()

      const healthWs = MockWebSocket.instances.find(ws => ws.url.includes('health'))!
      healthWs.simulateOpen()

      const testData = { cpu: 42, memory: 80 }
      healthWs.simulateMessage(testData)

      expect(store.healthData).toEqual(testData)
    })

    it('ignores error messages', async () => {
      const store = useWebSocketStore()
      await store.init()

      const alertsWs = MockWebSocket.instances.find(ws => ws.url.includes('alerts'))!
      alertsWs.simulateOpen()

      alertsWs.simulateMessage({ error: 'something went wrong' })

      expect(store.alertData).toBeNull()
    })
  })

  describe('auth expired closes all', () => {
    it('closeAll closes all channels', async () => {
      const store = useWebSocketStore()
      await store.init()

      MockWebSocket.instances.forEach(ws => ws.simulateOpen())

      store.closeAll()

      // All ws.close() should have been called
      const allClosed = MockWebSocket.instances.every(ws => ws.close.mock.calls.length > 0)
      expect(allClosed).toBe(true)
    })
  })
})
