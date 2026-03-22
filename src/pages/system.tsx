import { useEffect, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCog } from '@fortawesome/free-solid-svg-icons'
import Layout from '../components/Layout'
import { TableSkeleton } from '../components/Skeleton'
import { useAuth } from '../providers/AuthProvider'
import { useTheme } from '../providers/ThemeProvider'
import { useToast } from '../providers/ToastProvider'
import { fetchJson, putData } from '../utils/connectionUtils'
import { urls } from '../config'
import { useTranslation } from 'react-i18next'

interface EnforceMode {
  mode: 'monitor' | 'enforce'
}

interface XdpMode {
  ingress_mode: string
  egress_mode: string
}

export default function SystemPage() {
  const { hasPermission } = useAuth()
  const { theme, setTheme } = useTheme()
  const { success: toastSuccess } = useToast()
  const { t, i18n } = useTranslation()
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
        const modeLabel = newMode === 'monitor' ? t('settings.monitor') : t('settings.enforce')
        toastSuccess(t('settings.switched_to', { mode: modeLabel }))
        setSwitching(false)
      },
      () => setSwitching(false)
    )
  }

  return (
    <Layout>
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('settings.title')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t('settings.subtitle')}</p>
        </div>

        {isLoading ? (
          <TableSkeleton columns={2} rows={3} />
        ) : (
          <div className="space-y-4">
            {/* Enforce Mode */}
            <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700">
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">{t('settings.enforce_mode')}</h2>
              </div>
              <div className="px-4 py-4 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`inline-block w-2 h-2 rounded-full ${
                      enforceMode?.mode === 'enforce' ? 'bg-red-400' : 'bg-amber-400'
                    }`} />
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {enforceMode?.mode === 'enforce' ? t('settings.enforce') : t('settings.monitor')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {enforceMode?.mode === 'enforce'
                      ? t('settings.enforce_desc')
                      : t('settings.monitor_desc')
                    }
                  </p>
                </div>
                {hasPermission('system', 'write') && (
                  <button
                    onClick={toggleMode}
                    disabled={switching}
                    className={`px-4 py-2 text-sm font-medium rounded transition-colors ${
                      enforceMode?.mode === 'enforce'
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25'
                        : 'bg-red-500/15 text-red-600 dark:text-red-400 hover:bg-red-500/25'
                    } disabled:opacity-50`}
                  >
                    {switching
                      ? t('settings.switching')
                      : enforceMode?.mode === 'enforce'
                        ? t('settings.switch_to_monitor')
                        : t('settings.switch_to_enforce')
                    }
                  </button>
                )}
              </div>
            </div>

            {/* XDP Mode */}
            <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700">
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">{t('settings.xdp_mode')}</h2>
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
                  <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">{t('settings.license')}</h2>
                </div>
                <div className="px-4 py-3">
                  <pre className="text-xs text-slate-500 dark:text-slate-400 font-mono whitespace-pre-wrap">
                    {JSON.stringify(license, null, 2)}
                  </pre>
                </div>
              </div>
            )}

            {/* Appearance */}
            <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700">
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">{t('settings.appearance')}</h2>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-700">
                {/* Theme */}
                <div className="px-4 py-3 flex items-center justify-between">
                  <span className="text-sm text-slate-500 dark:text-slate-400">{t('settings.theme')}</span>
                  <div className="flex bg-slate-100 dark:bg-slate-700 rounded overflow-hidden">
                    {[
                      { value: 'light', label: t('settings.theme_light') },
                      { value: 'dark', label: t('settings.theme_dark') },
                      { value: 'system', label: t('settings.theme_system') },
                    ].map(opt => (
                      <button
                        key={opt.value}
                        onClick={() => setTheme(opt.value as 'light' | 'dark' | 'system')}
                        className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                          theme === opt.value
                            ? 'bg-blue-500 text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                {/* Language */}
                <div className="px-4 py-3 flex items-center justify-between">
                  <span className="text-sm text-slate-500 dark:text-slate-400">{t('settings.language')}</span>
                  <select
                    value={i18n.language}
                    onChange={e => { i18n.changeLanguage(e.target.value); localStorage.setItem('language', e.target.value) }}
                    className="px-3 py-1.5 bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="zh-TW">繁體中文</option>
                    <option value="zh-CN">简体中文</option>
                    <option value="en">English</option>
                    <option value="ja">日本語</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  )
}
