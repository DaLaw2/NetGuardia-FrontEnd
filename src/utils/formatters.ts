export interface TrendDataPoint {
  time: string
  value: number
}

export const formatBytes = (bytes: number): string => {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  if (bytes < 1024) return `${bytes} B`
  let i = 0; let value = bytes
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++ }
  return `${value.toFixed(2)} ${units[i]}`
}

export const formatBytesWithUnit = (bytes: number): { value: number; unit: string } => {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  if (bytes < 1024) return { value: Math.round(bytes), unit: 'B' }
  let i = 0
  let value = bytes
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++ }
  return { value: parseFloat(value.toFixed(2)), unit: units[i] }
}

export const formatRate = (bytesPerSec: number): string => {
  const units = ['B/s', 'KB/s', 'MB/s', 'GB/s', 'TB/s']
  if (bytesPerSec < 1024) return `${Math.round(bytesPerSec)} ${units[0]}`
  let i = 0; let value = bytesPerSec
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++ }
  return `${value.toFixed(1)} ${units[i]}`
}

export const getProtocolName = (protocol: number): string => {
  switch (protocol) {
    case 1: return 'ICMP'; case 6: return 'TCP'; case 17: return 'UDP'
    case 47: return 'GRE'; case 50: return 'ESP'; case 51: return 'AH'
    case 58: return 'ICMPv6'; default: return `Proto ${protocol}`
  }
}

export const timeAgo = (timestamp: string): string => {
  const diffSec = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000)
  if (diffSec < 5) return 'just now'
  if (diffSec < 60) return `${diffSec}s ago`
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`
  return `${Math.floor(diffSec / 86400)}d ago`
}

export const severityColor = (confidence: number): string => {
  if (confidence >= 0.9) return 'ng-badge-red'
  if (confidence >= 0.7) return 'ng-badge-amber'
  if (confidence >= 0.5) return 'ng-badge-amber'
  return 'ng-badge-blue'
}

export const severityLabel = (confidence: number): string => {
  if (confidence >= 0.9) return 'Critical'
  if (confidence >= 0.7) return 'High'
  if (confidence >= 0.5) return 'Medium'
  return 'Low'
}

export const getBestChartUnit = (dataArray: TrendDataPoint[]): { unit: string; divisor: number } => {
  if (dataArray.length === 0) return { unit: 'B', divisor: 1 }
  const maxBytes = Math.max(...dataArray.map(p => p.value))
  if (maxBytes < 10 * 1024) return { unit: 'B', divisor: 1 }
  if (maxBytes < 10 * 1024 * 1024) return { unit: 'KB', divisor: 1024 }
  if (maxBytes < 10 * 1024 * 1024 * 1024) return { unit: 'MB', divisor: 1024 * 1024 }
  return { unit: 'GB', divisor: 1024 * 1024 * 1024 }
}

export const formatDate = (dateStr: string): string => {
  return new Date(dateStr).toLocaleString()
}

export const formatSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  if (typeof err === 'string') return err
  return String(err)
}
