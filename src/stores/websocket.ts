import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import { websocketUrl, urls } from '@/config'
import { getStoredToken } from './auth'

// --- Types ---

export interface FlowSubscription {
  direction?: 'ingress' | 'egress'
  window_secs?: number
  top_n?: number
  interval_secs?: number
}

type Channel = 'health' | 'alerts' | 'fusion' | 'flows' | 'drops'
type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error'

interface ChannelState {
  ws: WebSocket | null
  status: ConnectionStatus
  retryDelay: number
  retryTimer: ReturnType<typeof setTimeout> | null
}

export const useWebSocketStore = defineStore('websocket', () => {
  // --- Reactive data (replaces BehaviorSubject/Subject) ---
  const healthData = shallowRef<any>(null)
  const alertData = shallowRef<any>(null)
  /// Post-fusion ThreatDetectedEvent stream — IP-level, multi-source.
  /// Distinct from `alertData` (per-flow ML inference). Drives the
  /// Overview "Recent Threats" card and any consumer that needs the
  /// `sources` / `active_source_count` / `fused_confidence` fields.
  const fusionData = shallowRef<any>(null)
  const flowData = shallowRef<any>(null)
  const dropData = shallowRef<any>(null)
  const bootTime = ref<number | null>(null)

  // --- Internal state (non-reactive, not exposed to components) ---
  const channels: Record<Channel, ChannelState> = {
    health: { ws: null, status: 'disconnected', retryDelay: 1000, retryTimer: null },
    alerts: { ws: null, status: 'disconnected', retryDelay: 1000, retryTimer: null },
    fusion: { ws: null, status: 'disconnected', retryDelay: 1000, retryTimer: null },
    flows: { ws: null, status: 'disconnected', retryDelay: 1000, retryTimer: null },
    drops: { ws: null, status: 'disconnected', retryDelay: 1000, retryTimer: null },
  }

  const pendingFlowSub = ref<FlowSubscription | null>(null)

  // Map channel names to their shallowRef
  const dataRefs: Record<Channel, typeof healthData> = {
    health: healthData,
    alerts: alertData,
    fusion: fusionData,
    flows: flowData,
    drops: dropData,
  }

  // --- Connection management ---

  function getWsUrl(channel: Channel): string | null {
    const token = getStoredToken()
    if (!token) return null
    return websocketUrl[channel](token)
  }

  function connectChannel(channel: Channel, initialMessage?: string) {
    const state = channels[channel]

    // Guard: already connected or connecting
    if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
      // If just sending a message on existing connection
      if (initialMessage && state.ws.readyState === WebSocket.OPEN) {
        state.ws.send(initialMessage)
      }
      return
    }

    // Close existing broken connection
    if (state.ws) {
      state.ws.onclose = null
      state.ws.close()
      state.ws = null
    }

    const url = getWsUrl(channel)
    if (!url) return

    state.status = 'connecting'
    const ws = new WebSocket(url)

    ws.onopen = () => {
      state.status = 'connected'
      state.retryDelay = 1000

      // Send pending flow subscription
      if (channel === 'flows' && pendingFlowSub.value) {
        ws.send(JSON.stringify(pendingFlowSub.value))
      }

      if (initialMessage) {
        ws.send(initialMessage)
      }
    }

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        if (data.error) return
        // Trigger reactivity by assigning new value to shallowRef
        dataRefs[channel].value = data
      } catch {
        // Ignore parse errors
      }
    }

    ws.onerror = () => {
      state.status = 'error'
    }

    ws.onclose = () => {
      state.ws = null
      state.status = 'disconnected'

      // Exponential backoff retry
      const delay = state.retryDelay
      state.retryDelay = Math.min(delay * 2, 30000)

      // Only retry if we still have a token and tab is visible
      if (getStoredToken() && document.visibilityState !== 'hidden') {
        state.retryTimer = setTimeout(() => {
          state.retryTimer = null
          connectChannel(channel)
        }, delay)
      }
    }

    state.ws = ws
  }

  function closeChannel(channel: Channel) {
    const state = channels[channel]
    if (state.retryTimer) {
      clearTimeout(state.retryTimer)
      state.retryTimer = null
    }
    if (state.ws) {
      state.ws.onclose = null
      state.ws.close()
      state.ws = null
    }
    state.status = 'disconnected'
    state.retryDelay = 1000
  }

  function closeAll() {
    const channelNames: Channel[] = ['health', 'alerts', 'fusion', 'flows', 'drops']
    channelNames.forEach(closeChannel)
  }

  // --- Public API ---

  function updateFlowSubscription(sub: FlowSubscription) {
    pendingFlowSub.value = sub
    const ws = channels.flows.ws
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(sub))
    }
  }

  // --- Visibility change handling ---
  function handleVisibilityChange() {
    if (document.visibilityState === 'visible') {
      // Tab became visible — reconnect any disconnected channels
      const channelNames: Channel[] = ['health', 'alerts', 'fusion', 'flows', 'drops']
      channelNames.forEach(ch => {
        if (channels[ch].status === 'disconnected' && getStoredToken()) {
          connectChannel(ch)
        }
      })
    } else {
      // Tab hidden — cancel pending retries to save resources
      const channelNames: Channel[] = ['health', 'alerts', 'fusion', 'flows', 'drops']
      channelNames.forEach(ch => {
        if (channels[ch].retryTimer) {
          clearTimeout(channels[ch].retryTimer!)
          channels[ch].retryTimer = null
        }
      })
    }
  }

  // --- Lifecycle ---

  async function init() {
    // Fetch boot time
    try {
      const token = getStoredToken()
      if (token) {
        const resp = await fetch(urls.system.bootTime, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (resp.ok) {
          const data = await resp.json()
          if (typeof data === 'number') bootTime.value = data
          else if (typeof data === 'string') bootTime.value = Number(data)
          else if (data?.boot_time) bootTime.value = data.boot_time
        }
      }
    } catch {
      // Non-critical
    }

    // Connect all channels
    const channelNames: Channel[] = ['health', 'alerts', 'fusion', 'flows', 'drops']
    channelNames.forEach(ch => connectChannel(ch))

    // Listen for visibility changes
    document.addEventListener('visibilitychange', handleVisibilityChange)
  }

  function cleanup() {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    closeAll()
  }

  return {
    // Reactive data — components watch these
    healthData,
    alertData,
    fusionData,
    flowData,
    dropData,
    bootTime,
    // Methods
    updateFlowSubscription,
    closeAll,
    init,
    cleanup,
  }
})
