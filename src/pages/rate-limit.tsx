import { useEffect, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faTachometerAlt } from '@fortawesome/free-solid-svg-icons'
import Layout from '../components/Layout'
import { TableSkeleton } from '../components/Skeleton'
import { useAuth } from '../providers/AuthProvider'
import { useToast } from '../providers/ToastProvider'
import { fetchJson, putData } from '../utils/connectionUtils'
import { urls } from '../config'
import { useTranslation } from 'react-i18next'

interface RateLimitConfig {
  packet_rate?: number
  syn_rate?: number
  udp_rate?: number
  dns_rate?: number
  window_ns?: number
}

export default function RateLimitPage() {
  const { t } = useTranslation()
  const { hasPermission } = useAuth()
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
        toastSuccess(t('rate_limit.saved'))
      },
      (err) => { setError(err.message); toastError(err.message) }
    )
  }

  const fields: { key: keyof RateLimitConfig; labelKey: string; unit: string; descKey: string }[] = [
    { key: 'packet_rate', labelKey: 'rate_limit.packet_rate', unit: 'pps', descKey: 'rate_limit.packet_rate_desc' },
    { key: 'syn_rate', labelKey: 'rate_limit.syn_rate', unit: 'pps', descKey: 'rate_limit.syn_rate_desc' },
    { key: 'udp_rate', labelKey: 'rate_limit.udp_rate', unit: 'pps', descKey: 'rate_limit.udp_rate_desc' },
    { key: 'dns_rate', labelKey: 'rate_limit.dns_rate', unit: 'qps', descKey: 'rate_limit.dns_rate_desc' },
    { key: 'window_ns', labelKey: 'rate_limit.window_ns', unit: 'ns', descKey: 'rate_limit.window_ns_desc' },
  ]

  return (
    <Layout>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('rate_limit.title')}</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t('rate_limit.subtitle')}</p>
          </div>
          {hasPermission('rate_limit', 'write') && !isEditing && (
            <button
              onClick={() => setIsEditing(true)}
              className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded transition-colors"
            >
              {t('rate_limit.edit')}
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
                    <div className="text-sm font-medium text-slate-800 dark:text-slate-200">{t(field.labelKey)}</div>
                    <div className="text-xs text-slate-500">{t(field.descKey)}</div>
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
                    {t('rate_limit.cancel')}
                  </button>
                  <button
                    onClick={handleSave}
                    className="px-4 py-1.5 text-sm rounded bg-blue-500 hover:bg-blue-600 text-white font-medium transition-colors"
                  >
                    {t('rate_limit.save')}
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
