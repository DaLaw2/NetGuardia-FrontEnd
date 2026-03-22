import { useEffect, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faGlobe } from '@fortawesome/free-solid-svg-icons'
import Layout from '../components/Layout'
import { TableSkeleton } from '../components/Skeleton'
import { useAuth } from '../providers/AuthProvider'
import { useToast } from '../providers/ToastProvider'
import { fetchJson, putData, deleteData } from '../utils/connectionUtils'
import { urls } from '../config'

export default function GeoBlockPage() {
  const { isAdmin } = useAuth()
  const { success: toastSuccess, error: toastError } = useToast()
  const [blockedCountries, setBlockedCountries] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [newCode, setNewCode] = useState('')
  const [error, setError] = useState('')

  const loadBlocked = async () => {
    setIsLoading(true)
    try {
      const data = await fetchJson<{ blocked_countries: string[] }>(urls.acl.geo.blocked)
      setBlockedCountries(data.blocked_countries || [])
    } catch (err) {
      console.error('Failed to load geo blocks:', err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => { loadBlocked() }, [])

  const handleBlock = async () => {
    const codes = newCode.split(',').map(c => c.trim().toUpperCase()).filter(c => c.length === 2)
    if (codes.length === 0) {
      setError('請輸入有效的國家代碼（如 CN, RU）')
      return
    }
    setError('')
    putData(urls.acl.geo.block, { country_codes: codes },
      () => {
        toastSuccess(`已封鎖 ${codes.join(', ')}`)
        setNewCode('')
        loadBlocked()
      },
      (err) => { setError(err.message); toastError(err.message) }
    )
  }

  const handleUnblock = async (code: string) => {
    deleteData(urls.acl.geo.unblock, { country_codes: [code] },
      () => {
        toastSuccess(`已解除封鎖 ${code}`)
        loadBlocked()
      },
      (err) => { setError(err.message); toastError(err.message) }
    )
  }

  return (
    <Layout>
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">GeoIP 封鎖</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">依國家代碼封鎖來自特定地區的流量</p>
        </div>

        {/* Add new block - admin only */}
        {isAdmin && (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-4">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newCode}
                onChange={e => setNewCode(e.target.value)}
                placeholder="國家代碼（如 CN, RU, KP）"
                className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                onKeyDown={e => e.key === 'Enter' && handleBlock()}
              />
              <button
                onClick={handleBlock}
                className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded transition-colors"
              >
                新增封鎖
              </button>
            </div>
            {error && <p className="text-sm text-red-600 dark:text-red-400 mt-2">{error}</p>}
          </div>
        )}

        {/* Blocked list */}
        {isLoading ? (
          <TableSkeleton columns={2} rows={3} />
        ) : blockedCountries.length === 0 ? (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-12 text-center">
            <div className="text-slate-700 dark:text-slate-300 text-lg font-medium mb-2">未封鎖任何國家</div>
            <p className="text-slate-500 dark:text-slate-400 text-sm">選擇國家代碼來封鎖來自該地區的流量</p>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-3">已封鎖 {blockedCountries.length} 個國家</div>
            <div className="flex flex-wrap gap-2">
              {blockedCountries.sort().map(code => (
                <span key={code} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 dark:bg-slate-700 rounded text-sm text-slate-800 dark:text-slate-200">
                  <span className="font-mono font-medium">{code}</span>
                  {isAdmin && (
                    <button
                      onClick={() => handleUnblock(code)}
                      className="text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors ml-1"
                      title={`解除封鎖 ${code}`}
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </Layout>
  )
}
