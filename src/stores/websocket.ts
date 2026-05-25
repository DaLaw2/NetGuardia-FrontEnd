import { defineStore } from 'pinia'
import { ref, shallowRef, type ShallowRef } from 'vue'
import { websocketUrl, urls } from '@/config'
import type { AlertLog } from '@/types/AIDetectionTypes'
import type { SystemHealthData } from '@/types/HomeTypes'
import type { FlowEntry, FlowSummary } from '@/composables/useFlowData'

export interface FlowSubscription {
  direction?: 'ingress' | 'egress'
  window_secs?: number
  top_n?: number
  interval_secs?: number
}

type Channel = 'health' | 'alerts' | 'fusion' | 'flows' | 'drops'
type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error'
type JsonRecord = Record<string, unknown>

export interface HealthPayload extends SystemHealthData {
  cpu_usage?: number
}

export interface AlertPayload extends Omit<Partial<AlertLog>, 'timestamp'>, JsonRecord {
  timestamp?: number | string
  source_ip?: string
  type?: string
  severity?: number | string
  severity_label?: string
}

export interface FusionPayload extends JsonRecord {
  ts?: number
  attack_type?: string
  source_ip?: string
  src_ip?: string
  fused_confidence?: number
  confidence?: number
  sources?: string[]
  active_source_count?: number
  geoip_country?: string | null
  is_repeat_offender?: boolean
  protocol?: number
}

export interface FlowPayload extends JsonRecord {
  flows?: FlowEntry[]
  summary?: FlowSummary
}

export interface DropEventPayload extends JsonRecord {
  timestamp?: number
  timestamp_ns?: number
  src_ip: string
  dst_ip: string
  src_port: number
  dst_port: number
  protocol: number
  reason: string
  ip_version?: number
}

type ChannelPayloadMap = {
  health: HealthPayload
  alerts: AlertPayload
  fusion: FusionPayload
  flows: FlowPayload
  drops: DropEventPayload | DropEventPayload[]
}

interface ChannelState {
  ws: WebSocket | null
  status: ConnectionStatus
  retryDelay: number
  retryTimer: ReturnType<typeof setTimeout> | null
}

type ChannelDataRefs = {
  [K in Channel]: ShallowRef<ChannelPayloadMap[K] | null>
}

function isErrorPayload(data: unknown): data is { error: unknown } {
  return !!data && typeof data === 'object' && 'error' in data && Boolean(data.error)
}

function parseChannelMessage<K extends Channel>(payload: string): ChannelPayloadMap[K] | null {
  let data: unknown
  try { data = JSON.parse(payload) } catch { return null }
  if (!data || (typeof data !== 'object' && !Array.isArray(data))) return null
  if (isErrorPayload(data)) return null
  return data as ChannelPayloadMap[K]
}

export const useWebSocketStore = defineStore('websocket', () => {
  const healthData = shallowRef<ChannelPayloadMap['health'] | null>(null)
  const alertData = shallowRef<ChannelPayloadMap['alerts'] | null>(null)
  const fusionData = shallowRef<ChannelPayloadMap['fusion'] | null>(null)
  const flowData = shallowRef<ChannelPayloadMap['flows'] | null>(null)
  const dropData = shallowRef<ChannelPayloadMap['drops'] | null>(null)
  const bootTime = ref<number | null>(null)

  const channels: Record<Channel, ChannelState> = {
    health: { ws: null, status: 'disconnected', retryDelay: 1000, retryTimer: null },
    alerts: { ws: null, status: 'disconnected', retryDelay: 1000, retryTimer: null },
    fusion: { ws: null, status: 'disconnected', retryDelay: 1000, retryTimer: null },
    flows: { ws: null, status: 'disconnected', retryDelay: 1000, retryTimer: null },
    drops: { ws: null, status: 'disconnected', retryDelay: 1000, retryTimer: null },
  }

  const pendingFlowSub = ref<FlowSubscription | null>(null)

  const dataRefs: ChannelDataRefs = {
    health: healthData,
    alerts: alertData,
    fusion: fusionData,
    flows: flowData,
    drops: dropData,
  }

  function setChannelData<K extends Channel>(channel: K, data: ChannelPayloadMap[K]) {
    dataRefs[channel].value = data
  }

  function getWsUrl(channel: Channel): string | null {
    return websocketUrl[channel]
  }

  function connectChannel(channel: Channel, initialMessage?: string) {
    const state = channels[channel]

    if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
      if (initialMessage && state.ws.readyState === WebSocket.OPEN) {
        state.ws.send(initialMessage)
      }
      return
    }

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

      if (channel === 'flows' && pendingFlowSub.value) {
        ws.send(JSON.stringify(pendingFlowSub.value))
      }

      if (initialMessage) {
        ws.send(initialMessage)
      }
    }

    ws.onmessage = (event) => {
      try {
        const data = parseChannelMessage<typeof channel>(event.data)
        if (!data) return
        setChannelData(channel, data)
      } catch {
      }
    }

    ws.onerror = () => {
      state.status = 'error'
    }

    ws.onclose = () => {
      state.ws = null
      state.status = 'disconnected'

      const delay = state.retryDelay
      state.retryDelay = Math.min(delay * 2, 30000)

      if (document.visibilityState !== 'hidden') {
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

  function updateFlowSubscription(sub: FlowSubscription) {
    pendingFlowSub.value = sub
    const ws = channels.flows.ws
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(sub))
    }
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'visible') {
      const channelNames: Channel[] = ['health', 'alerts', 'fusion', 'flows', 'drops']
      channelNames.forEach(ch => {
        if (channels[ch].status === 'disconnected') {
          connectChannel(ch)
        }
      })
    } else {
      const channelNames: Channel[] = ['health', 'alerts', 'fusion', 'flows', 'drops']
      channelNames.forEach(ch => {
        if (channels[ch].retryTimer) {
          clearTimeout(channels[ch].retryTimer!)
          channels[ch].retryTimer = null
        }
      })
    }
  }

  async function init() {
    try {
      const resp = await fetch(urls.system.bootTime, {
        credentials: 'same-origin',
      })
      if (resp.ok) {
        const data = await resp.json()
        if (typeof data === 'number') bootTime.value = data
        else if (typeof data === 'string') bootTime.value = Number(data)
        else if (data?.boot_time) bootTime.value = data.boot_time
      }
    } catch {
    }

    const channelNames: Channel[] = ['health', 'alerts', 'fusion', 'flows', 'drops']
    channelNames.forEach(ch => connectChannel(ch))

    document.addEventListener('visibilitychange', handleVisibilityChange)
  }

  function cleanup() {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    closeAll()
  }

  return {
    healthData,
    alertData,
    fusionData,
    flowData,
    dropData,
    bootTime,
    updateFlowSubscription,
    closeAll,
    init,
    cleanup,
  }
})
