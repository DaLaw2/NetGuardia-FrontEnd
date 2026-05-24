import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

vi.mock('@/config', () => ({
  websocketUrl: {
    health: 'ws://test/health',
    alerts: 'ws://test/alerts',
    fusion: 'ws://test/fusion',
    flows: 'ws://test/flows',
    drops: 'ws://test/drops',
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

Object.defineProperty(MockWebSocket, 'CONNECTING', { value: 0 })
Object.defineProperty(MockWebSocket, 'OPEN', { value: 1 })
Object.defineProperty(MockWebSocket, 'CLOSING', { value: 2 })
Object.defineProperty(MockWebSocket, 'CLOSED', { value: 3 })

vi.stubGlobal('WebSocket', MockWebSocket)

import { useWebSocketStore } from '@/stores/websocket'

describe('websocket store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    MockWebSocket.instances = []
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ boot_time: 1234567890 }),
    }))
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

      expect(MockWebSocket.instances.length).toBe(5)
      const urls = MockWebSocket.instances.map(ws => ws.url)
      expect(urls).toContain('ws://test/health')
      expect(urls).toContain('ws://test/alerts')
      expect(urls).toContain('ws://test/fusion')
      expect(urls).toContain('ws://test/flows')
      expect(urls).toContain('ws://test/drops')
    })
  })

  describe('concurrent connect guard', () => {
    it('does not create duplicate WebSocket for same channel', async () => {
      const store = useWebSocketStore()
      await store.init()
      const countAfterInit = MockWebSocket.instances.length

      await store.init()
      expect(MockWebSocket.instances.length).toBe(countAfterInit)
    })
  })

  describe('reconnect with exponential backoff', () => {
    it('retries with increasing delays after close', async () => {
      const store = useWebSocketStore()
      await store.init()

      const healthInstances = () => MockWebSocket.instances.filter(ws => ws.url.includes('health'))

      const healthWs = healthInstances()[0]
      healthWs.simulateOpen()

      healthWs.simulateClose()
      expect(healthInstances().length).toBe(1)

      vi.advanceTimersByTime(999)
      expect(healthInstances().length).toBe(1)
      vi.advanceTimersByTime(1)
      expect(healthInstances().length).toBe(2)

      const healthWs2 = healthInstances()[1]
      healthWs2.simulateClose()

      vi.advanceTimersByTime(1999)
      expect(healthInstances().length).toBe(2)
      vi.advanceTimersByTime(1)
      expect(healthInstances().length).toBe(3)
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

      const allClosed = MockWebSocket.instances.every(ws => ws.close.mock.calls.length > 0)
      expect(allClosed).toBe(true)
    })
  })
})
