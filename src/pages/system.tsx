import { useEffect, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCog } from '@fortawesome/free-solid-svg-icons'
import Layout from '../components/Layout'
import { TableSkeleton } from '../components/Skeleton'
import { useAuth } from '../providers/AuthProvider'
import { useToast } from '../providers/ToastProvider'
import { fetchJson, putData } from '../utils/connectionUtils'
import { urls } from '../config'

interface EnforceMode {
  mode: 'monitor' | 'enforce'
}

interface XdpMode {
  ingress_mode: string
  egress_mode: string
}

export default function SystemPage() {
  const { isAdmin } = useAuth()
  const { success: toastSuccess } = useToast()
  const [enforceMode, setEnforceMode] = useState<EnforceMode | null>(null)
  const [xdpMode, setXdpMode] = useState<XdpMode | null>(null)
  const [license, setLicense] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [switching, setSwitching] = useState(false)

  useEffect(() => {
    const load = async () => {
      setIsLoading(true)
      try {
        const [em, xdp] = await Promise.all([
          fetchJson<EnforceMode>(urls.system.enforceMode),
          fetchJson<XdpMode>(urls.system.xdpMode),
        ])
        setEnforceMode(em)
        setXdpMode(xdp)

        try {
          const lic = await fetchJson(urls.system.license)
          setLicense(lic)
        } catch {} // License may not be available
      } catch (err) {
        console.error('Failed to load system info:', err)
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [])

  const toggleMode = () => {
    if (!enforceMode || switching) return
    const newMode = enforceMode.mode === 'monitor' ? 'enforce' : 'monitor'
    setSwitching(true)
    putData(urls.system.enforceMode, { mode: newMode },
      (data) => {
        setEnforceMode({ mode: data?.mode || newMode })
        toastSuccess(`已切換至${newMode === 'monitor' ? '監控' : '執行'}模式`)
        setSwitching(false)
      },
      () => setSwitching(false)
    )
  }

  return (
    <Layout>
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">系統設定</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">系統模式與運行資訊</p>
        </div>

        {isLoading ? (
          <TableSkeleton columns={2} rows={3} />
        ) : (
          <div className="space-y-4">
            {/* Enforce Mode */}
            <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700">
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">運行模式</h2>
              </div>
              <div className="px-4 py-4 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`inline-block w-2 h-2 rounded-full ${
                      enforceMode?.mode === 'enforce' ? 'bg-red-400' : 'bg-amber-400'
                    }`} />
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {enforceMode?.mode === 'enforce' ? '執行模式' : '監控模式'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {enforceMode?.mode === 'enforce'
                      ? '封包會根據規則被實際丟棄'
                      : '僅記錄匹配的封包，不實際丟棄'
                    }
                  </p>
                </div>
                {isAdmin && (
                  <button
                    onClick={toggleMode}
                    disabled={switching}
                    className={`px-4 py-2 text-sm font-medium rounded transition-colors ${
                      enforceMode?.mode === 'enforce'
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25'
                        : 'bg-red-500/15 text-red-600 dark:text-red-400 hover:bg-red-500/25'
                    } disabled:opacity-50`}
                  >
                    {switching ? '切換中...' : `切換至${enforceMode?.mode === 'enforce' ? '監控' : '執行'}模式`}
                  </button>
                )}
              </div>
            </div>

            {/* XDP Mode */}
            <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700">
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">XDP 模式</h2>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-700">
                <div className="px-4 py-3 flex items-center justify-between">
                  <span className="text-sm text-slate-500 dark:text-slate-400">Ingress</span>
                  <span className="font-mono text-sm text-slate-800 dark:text-slate-200">{xdpMode?.ingress_mode || '—'}</span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between">
                  <span className="text-sm text-slate-500 dark:text-slate-400">Egress</span>
                  <span className="font-mono text-sm text-slate-800 dark:text-slate-200">{xdpMode?.egress_mode || '—'}</span>
                </div>
              </div>
            </div>

            {/* License */}
            {license && (
              <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700">
                  <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">授權資訊</h2>
                </div>
                <div className="px-4 py-3">
                  <pre className="text-xs text-slate-500 dark:text-slate-400 font-mono whitespace-pre-wrap">
                    {JSON.stringify(license, null, 2)}
                  </pre>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  )
}
