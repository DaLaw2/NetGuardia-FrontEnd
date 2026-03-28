import { ref, watch, onMounted } from 'vue'
import { useWebSocketStore } from '@/stores/websocket'

export interface FlowEntry {
  src_ip: string
  dst_ip: string
  src_port: number
  dst_port: number
  protocol: number
  bytes: number
  packets: number
  geo?: {
    country_code?: string
    city?: string
    regions?: string
    latitude?: number
    longitude?: number
  }
}

export interface FlowSummary {
  ingress_bps_v4: number
  egress_bps_v4: number
  ingress_bps_v6: number
  egress_bps_v6: number
  total_flows: number
  window_secs: number
  timestamp_ms: number
}

export interface FlowDataOptions {
  direction?: 'ingress' | 'egress'
  windowSecs?: number
  intervalSecs?: number
  topN?: number
}

export function useFlowData(opts: FlowDataOptions = {}) {
  const wsStore = useWebSocketStore()

  const flows = ref<FlowEntry[]>([])
  const summary = ref<FlowSummary | null>(null)
  const isPaused = ref(false)
  const isConnected = ref(false)
  const intervalSecs = ref(opts.intervalSecs ?? 2)

  // Send subscription update when params change
  function sendSubscription() {
    wsStore.updateFlowSubscription({
      direction: opts.direction,
      window_secs: opts.windowSecs,
      top_n: opts.topN,
      interval_secs: intervalSecs.value,
    })
  }

  // Watch for parameter changes
  watch(
    () => [opts.direction, opts.windowSecs, opts.topN, intervalSecs.value],
    () => sendSubscription(),
  )

  // Watch for new flow data from WebSocket store
  watch(
    () => wsStore.flowData,
    (data) => {
      if (!data || isPaused.value) return
      if (data.summary && data.flows) {
        flows.value = data.flows
        summary.value = data.summary
      }
      isConnected.value = true
    },
  )

  onMounted(() => {
    sendSubscription()
  })

  function setIsPaused(paused: boolean) {
    isPaused.value = paused
  }

  function setIntervalSecs(secs: number) {
    intervalSecs.value = secs
  }

  return {
    flows,
    summary,
    isPaused,
    isConnected,
    setIsPaused,
    setIntervalSecs,
  }
}
