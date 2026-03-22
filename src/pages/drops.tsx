import { useEffect, useState, useContext } from 'react'
import Link from 'next/link'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faExclamationTriangle } from '@fortawesome/free-solid-svg-icons'
import Layout from '../components/Layout'
import { WebsocketContext } from '../providers/WebSocketProvider'
import { useAuth } from '../providers/AuthProvider'

interface DropEvent {
  timestamp: number
  src_ip: string
  dst_ip: string
  src_port: number
  dst_port: number
  protocol: number
  reason: string
}

// Map drop reasons to related rule pages
const reasonPageMap: Record<string, { href: string; label: string }> = {
  rate_limit: { href: '/rate-limit', label: '速率限制' },
  acl: { href: '/access-control', label: '存取控制' },
  geo_block: { href: '/geo-block', label: 'GeoIP 封鎖' },
  dns_filter: { href: '/dns-filter', label: 'DNS 過濾' },
  protocol_filter: { href: '/protocol-filter', label: '協定過濾' },
}

function ReasonLink({ reason }: { reason: string }) {
  const key = Object.keys(reasonPageMap).find(k => reason.toLowerCase().includes(k))
  const target = key ? reasonPageMap[key] : null

  if (target) {
    return (
      <Link
        href={target.href}
        className="inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 transition-colors no-underline"
        title={`前往${target.label}頁面`}
      >
        {reason} →
      </Link>
    )
  }

  return (
    <span className="text-xs px-1.5 py-0.5 rounded bg-red-500/10 text-red-600 dark:text-red-400">
      {reason}
    </span>
  )
}

export default function DropsPage() {
  const { getDropStream } = useContext(WebsocketContext)
  const { isAdmin } = useAuth()
  const [drops, setDrops] = useState<DropEvent[]>([])
  const [isPaused, setIsPaused] = useState(false)

  useEffect(() => {
    const sub = getDropStream().subscribe((data: any) => {
      if (!data || isPaused) return
      setDrops(prev => {
        const newDrops = Array.isArray(data) ? data : [data]
        const combined = [...newDrops, ...prev]
        return combined.slice(0, 500) // Keep last 500
      })
    })
    return () => sub.unsubscribe()
  }, [getDropStream, isPaused])

  const protocolName = (proto: number) => {
    switch (proto) {
      case 6: return 'TCP'
      case 17: return 'UDP'
      case 1: return 'ICMP'
      default: return `${proto}`
    }
  }

  return (
    <Layout>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">丟包監控</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">即時顯示 eBPF 丟棄的封包事件</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">{drops.length} 筆事件</span>
            <button
              onClick={() => setIsPaused(!isPaused)}
              className={`px-3 py-1.5 text-sm rounded transition-colors ${
                isPaused
                  ? 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25'
                  : 'bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
              }`}
            >
              {isPaused ? '已暫停' : '暫停'}
            </button>
            <button
              onClick={() => setDrops([])}
              className="px-3 py-1.5 text-sm rounded bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
            >
              清除
            </button>
          </div>
        </div>

        {drops.length === 0 ? (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-12 text-center">
            <div className="text-emerald-600 dark:text-emerald-400 text-lg font-medium mb-2">目前無丟包事件 ✓</div>
            <p className="text-slate-500 dark:text-slate-400 text-sm">當 eBPF 丟棄封包時會即時顯示在此</p>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden" aria-live="polite">
            <table className="w-full text-sm" role="table">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700">
                  <th scope="col" className="text-left px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">時間</th>
                  <th scope="col" className="text-left px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">來源</th>
                  <th scope="col" className="text-left px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">目的</th>
                  <th scope="col" className="text-left px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">協定</th>
                  <th scope="col" className="text-left px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">原因</th>
                </tr>
              </thead>
              <tbody>
                {drops.map((drop, i) => (
                  <tr key={i} className="border-b border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-100 dark:hover:bg-slate-700/30">
                    <td className="px-3 py-1.5 text-xs text-slate-500 font-mono">
                      {new Date(drop.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="px-3 py-1.5 font-mono text-slate-700 dark:text-slate-300">
                      {drop.src_ip}:{drop.src_port}
                    </td>
                    <td className="px-3 py-1.5 font-mono text-slate-700 dark:text-slate-300">
                      {drop.dst_ip}:{drop.dst_port}
                    </td>
                    <td className="px-3 py-1.5 text-slate-500 dark:text-slate-400">
                      {protocolName(drop.protocol)}
                    </td>
                    <td className="px-3 py-1.5">
                      <ReasonLink reason={drop.reason} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Layout>
  )
}
