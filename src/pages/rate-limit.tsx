import { useEffect, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faTachometerAlt } from '@fortawesome/free-solid-svg-icons'
import Layout from '../components/Layout'
import { TableSkeleton } from '../components/Skeleton'
import { useAuth } from '../providers/AuthProvider'
import { useToast } from '../providers/ToastProvider'
import { fetchJson, putData } from '../utils/connectionUtils'
import { urls } from '../config'

interface RateLimitConfig {
  packet_rate?: number
  syn_rate?: number
  udp_rate?: number
  dns_rate?: number
  window_ns?: number
}

export default function RateLimitPage() {
  const { isAdmin } = useAuth()
  const { success: toastSuccess, error: toastError } = useToast()
  const [config, setConfig] = useState<RateLimitConfig>({})
  const [editConfig, setEditConfig] = useState<RateLimitConfig>({})
  const [isLoading, setIsLoading] = useState(true)
  const [isEditing, setIsEditing] = useState(false)
  const [error, setError] = useState('')

  const loadConfig = async () => {
    setIsLoading(true)
    try {
      const data = await fetchJson<RateLimitConfig>(urls.rateLimit.config)
      setConfig(data)
      setEditConfig(data)
    } catch (err) {
      console.error('Failed to load rate limit config:', err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => { loadConfig() }, [])

  const handleSave = () => {
    setError('')
    putData(urls.rateLimit.config, editConfig,
      () => {
        setConfig(editConfig)
        setIsEditing(false)
        toastSuccess('設定已儲存')
      },
      (err) => { setError(err.message); toastError(err.message) }
    )
  }

  const fields: { key: keyof RateLimitConfig; label: string; unit: string; desc: string }[] = [
    { key: 'packet_rate', label: '封包速率', unit: 'pps', desc: '每秒允許的最大封包數' },
    { key: 'syn_rate', label: 'SYN 速率', unit: 'pps', desc: '每秒允許的最大 SYN 封包數' },
    { key: 'udp_rate', label: 'UDP 速率', unit: 'pps', desc: '每秒允許的最大 UDP 封包數' },
    { key: 'dns_rate', label: 'DNS 速率', unit: 'qps', desc: '每秒允許的最大 DNS 查詢數' },
    { key: 'window_ns', label: '時間窗口', unit: 'ns', desc: '速率限制的計算窗口（奈秒）' },
  ]

  return (
    <Layout>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">速率限制</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">設定封包速率限制以防止 DDoS 攻擊</p>
          </div>
          {isAdmin && !isEditing && (
            <button
              onClick={() => setIsEditing(true)}
              className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded transition-colors"
            >
              編輯設定
            </button>
          )}
        </div>

        {isLoading ? (
          <TableSkeleton columns={2} rows={5} />
        ) : (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700">
            <div className="divide-y divide-slate-200 dark:divide-slate-700">
              {fields.map(field => (
                <div key={field.key} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <div className="text-sm font-medium text-slate-800 dark:text-slate-200">{field.label}</div>
                    <div className="text-xs text-slate-500">{field.desc}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isEditing ? (
                      <>
                        <input
                          type="number"
                          value={editConfig[field.key] ?? ''}
                          onChange={e => setEditConfig(prev => ({
                            ...prev,
                            [field.key]: e.target.value ? Number(e.target.value) : undefined,
                          }))}
                          className="w-32 px-3 py-1.5 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 text-right font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <span className="text-xs text-slate-500 w-8">{field.unit}</span>
                      </>
                    ) : (
                      <span className="font-mono text-sm text-slate-700 dark:text-slate-300">
                        {config[field.key] != null
                          ? `${config[field.key]?.toLocaleString()} ${field.unit}`
                          : '—'
                        }
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {isEditing && (
              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <div>
                  {error && <span className="text-sm text-red-600 dark:text-red-400">{error}</span>}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => { setIsEditing(false); setEditConfig(config) }}
                    className="px-4 py-1.5 text-sm rounded bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
                  >
                    取消
                  </button>
                  <button
                    onClick={handleSave}
                    className="px-4 py-1.5 text-sm rounded bg-blue-500 hover:bg-blue-600 text-white font-medium transition-colors"
                  >
                    儲存
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  )
}
