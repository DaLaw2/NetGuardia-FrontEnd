import React, { createContext, useEffect, useRef, useCallback, useState } from 'react'
import { websocketUrl } from '../config'
import { fetchJson } from '../utils/connectionUtils'
import { urls } from '../config'
import { getStoredToken } from './AuthProvider'
import { BehaviorSubject, Observable } from 'rxjs'
import { share } from 'rxjs/operators'

// --- Types ---

interface FlowSubscription {
  direction?: 'ingress' | 'egress'
  window_secs?: number
  top_n?: number
  interval_secs?: number
}

interface WebSocketContextType {
  bootTime: number | null
  getAlertStream: () => Observable<any>
  getFlowStream: () => Observable<any>
  getSystemHealthStream: () => Observable<any>
  getDropStream: () => Observable<any>
  updateFlowSubscription: (sub: FlowSubscription) => void
  getLatestFlowData: () => any
  getLatestSystemHealth: () => any
}

export const WebsocketContext = createContext<WebSocketContextType>({
  bootTime: null,
  getAlertStream: () => new Observable(),
  getFlowStream: () => new Observable(),
  getSystemHealthStream: () => new Observable(),
  getDropStream: () => new Observable(),
  updateFlowSubscription: () => {},
  getLatestFlowData: () => null,
  getLatestSystemHealth: () => null,
})

// --- Channel names ---
type Channel = 'health' | 'alerts' | 'flows' | 'drops'

export const WebSocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const wsRefs = useRef<Record<Channel, WebSocket | null>>({
    health: null,
    alerts: null,
    flows: null,
    drops: null,
  })

  const subjects = useRef<Record<Channel, BehaviorSubject<any>>>({
    health: new BehaviorSubject(null),
    alerts: new BehaviorSubject(null),
    flows: new BehaviorSubject(null),
    drops: new BehaviorSubject(null),
  })

  const latestData = useRef<Record<Channel, any>>({
    health: null,
    alerts: null,
    flows: null,
    drops: null,
  })

  const retryDelays = useRef<Record<Channel, number>>({
    health: 1000,
    alerts: 1000,
    flows: 1000,
    drops: 1000,
  })

  const [bootTime, setBootTime] = useState<number | null>(null)

  // Pending flow subscription to send after connection opens
  const pendingFlowSub = useRef<FlowSubscription | null>(null)

  const getWsUrl = useCallback((channel: Channel): string | null => {
    const token = getStoredToken()
    if (!token) return null
    return websocketUrl[channel](token)
  }, [])

  const setupWebSocket = useCallback((channel: Channel, initialMessage?: string) => {
    // Close existing
    const existing = wsRefs.current[channel]
    if (existing && existing.readyState === WebSocket.OPEN) {
      // If just sending a message, do it on existing connection
      if (initialMessage) {
        existing.send(initialMessage)
        return
      }
      return // Already connected
    }

    if (existing) {
      existing.close()
    }

    const url = getWsUrl(channel)
    if (!url) {
      console.warn(`No token available for WebSocket ${channel}`)
      return
    }

    const ws = new WebSocket(url)

    ws.onopen = () => {
      console.log(`WS connected: ${channel}`)
      retryDelays.current[channel] = 1000

      // Send pending subscription for flows
      if (channel === 'flows' && pendingFlowSub.current) {
        ws.send(JSON.stringify(pendingFlowSub.current))
      }

      // Send initial message if provided
      if (initialMessage) {
        ws.send(initialMessage)
      }
    }

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        // Skip error messages from server
        if (data.error) {
          console.warn(`WS ${channel} error:`, data.error)
          return
        }
        latestData.current[channel] = data
        subjects.current[channel].next(data)
      } catch (err) {
        console.error(`Failed to parse WS message (${channel}):`, err)
      }
    }

    ws.onerror = (error) => {
      console.error(`WS error (${channel}):`, error)
    }

    ws.onclose = () => {
      wsRefs.current[channel] = null
      const delay = retryDelays.current[channel]
      retryDelays.current[channel] = Math.min(delay * 2, 30000)

      // Only retry if we still have a token
      if (getStoredToken()) {
        setTimeout(() => setupWebSocket(channel), delay)
      }
    }

    wsRefs.current[channel] = ws
  }, [getWsUrl])

  // --- Public API ---

  const getAlertStream = useCallback((): Observable<any> => {
    return subjects.current.alerts.asObservable().pipe(share())
  }, [])

  const getFlowStream = useCallback((): Observable<any> => {
    return subjects.current.flows.asObservable().pipe(share())
  }, [])

  const getSystemHealthStream = useCallback((): Observable<any> => {
    return subjects.current.health.asObservable().pipe(share())
  }, [])

  const getDropStream = useCallback((): Observable<any> => {
    return subjects.current.drops.asObservable().pipe(share())
  }, [])

  const updateFlowSubscription = useCallback((sub: FlowSubscription) => {
    pendingFlowSub.current = sub
    const ws = wsRefs.current.flows
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(sub))
    }
  }, [])

  const getLatestFlowData = useCallback(() => {
    return latestData.current.flows
  }, [])

  const getLatestSystemHealth = useCallback(() => {
    return latestData.current.health
  }, [])

  // --- Lifecycle ---

  useEffect(() => {
    // Fetch boot time via HTTP
    fetchJson(urls.system.bootTime)
      .then((data: any) => {
        if (typeof data === 'number') setBootTime(data)
        else if (typeof data === 'string') setBootTime(Number(data))
        else if (data?.boot_time) setBootTime(data.boot_time)
      })
      .catch((err: Error) => console.error('Failed to fetch boot time:', err))

    // Initialize 4 WebSocket connections
    const channels: Channel[] = ['health', 'alerts', 'flows', 'drops']
    channels.forEach(ch => setupWebSocket(ch))

    return () => {
      // Cleanup
      Object.entries(wsRefs.current).forEach(([, ws]) => {
        if (ws) {
          ws.onclose = null // Prevent reconnection
          ws.close()
        }
      })
    }
  }, [setupWebSocket])

  // Listen for auth:expired to close all connections
  useEffect(() => {
    const handleExpired = () => {
      Object.entries(wsRefs.current).forEach(([, ws]) => {
        if (ws) {
          ws.onclose = null
          ws.close()
        }
      })
    }
    window.addEventListener('auth:expired', handleExpired)
    return () => window.removeEventListener('auth:expired', handleExpired)
  }, [])

  const contextValue: WebSocketContextType = {
    bootTime,
    getAlertStream,
    getFlowStream,
    getSystemHealthStream,
    getDropStream,
    updateFlowSubscription,
    getLatestFlowData,
    getLatestSystemHealth,
  }

  return (
    <WebsocketContext.Provider value={contextValue}>
      {children}
    </WebsocketContext.Provider>
  )
}
