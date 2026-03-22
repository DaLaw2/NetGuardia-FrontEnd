import { useEffect, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faNetworkWired } from '@fortawesome/free-solid-svg-icons'
import Layout from '../components/Layout'
import { TableSkeleton } from '../components/Skeleton'
import { useAuth } from '../providers/AuthProvider'
import { useToast } from '../providers/ToastProvider'
import { fetchJson, putData, deleteData, postData } from '../utils/connectionUtils'
import { urls } from '../config'
import { useTranslation } from 'react-i18next'

type Tab = 'http' | 'ssh'
type IpVersion = 'ipv4' | 'ipv6'

export default function ProtocolFilterPage() {
  const { t } = useTranslation()
  const { hasPermission } = useAuth()
  const { success: toastSuccess, error: toastError } = useToast()
  const [tab, setTab] = useState<Tab>('http')
  const [ipVersion, setIpVersion] = useState<IpVersion>('ipv4')
  const [rules, setRules] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [newAddr, setNewAddr] = useState('')
  const [newMethods, setNewMethods] = useState<string[]>(['GET'])

  // SSH whitelist state
  const [sshWhitelistEnabled, setSshWhitelistEnabled] = useState(false)
  const [sshWhitelist, setSshWhitelist] = useState<string[]>([])
  const [sshBlacklist, setSshBlacklist] = useState<string[]>([])
  const [newWlIp, setNewWlIp] = useState('')
  const [newBlIp, setNewBlIp] = useState('')

  const loadData = async () => {
    setIsLoading(true)
    try {
      if (tab === 'http') {
        const url = ipVersion === 'ipv4' ? urls.filter.http.ipv4 : urls.filter.http.ipv6
        const data = await fetchJson(url)
        // HTTP returns {addr: methods[]}, convert to array of {addr, methods}
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          setRules(Object.entries(data).map(([addr, methods]) => ({ addr, methods })))
        } else {
          setRules([])
        }
      } else {
        // SSH: load services + whitelist status + lists
        const url = ipVersion === 'ipv4' ? urls.filter.ssh.ipv4 : urls.filter.ssh.ipv6
        const data = await fetchJson(url)
        setRules(Array.isArray(data) ? data : [])

        try {
          const status = await fetchJson<{ enabled: boolean }>(urls.filter.ssh.whitelist.status)
          setSshWhitelistEnabled(status.enabled)
        } catch {}

        try {
          const wlUrl = ipVersion === 'ipv4' ? urls.filter.ssh.whitelist.ipv4 : urls.filter.ssh.whitelist.ipv6
          const wl = await fetchJson(wlUrl)
          setSshWhitelist(Array.isArray(wl) ? wl : [])
        } catch {}

        try {
          const blUrl = ipVersion === 'ipv4' ? urls.filter.ssh.blacklist.ipv4 : urls.filter.ssh.blacklist.ipv6
          const bl = await fetchJson(blUrl)
          setSshBlacklist(Array.isArray(bl) ? bl : [])
        } catch {}
      }
    } catch (err) {
      console.error('Failed to load protocol filter data:', err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => { loadData() }, [tab, ipVersion])

  const showToast = (msg: string, isError = false) => {
    if (isError) { setError(msg); toastError(msg) }
    else toastSuccess(msg)
  }

  const handleAddRule = () => {
    const addr = newAddr.trim()
    if (!addr) return
    if (!addr.includes(':')) {
      showToast(t('protocol_filter.format_error'), true)
      return
    }
    if (tab === 'http' && newMethods.length === 0) {
      showToast(t('protocol_filter.method_required'), true)
      return
    }
    const url = tab === 'http'
      ? (ipVersion === 'ipv4' ? urls.filter.http.ipv4 : urls.filter.http.ipv6)
      : (ipVersion === 'ipv4' ? urls.filter.ssh.ipv4 : urls.filter.ssh.ipv6)
    // HTTP: [SocketAddr, methods[]], SSH: just SocketAddr string
    const body = tab === 'http' ? [addr, newMethods] : addr
    putData(url, body,
      () => { showToast(t('protocol_filter.rule_added', { addr })); setNewAddr(''); loadData() },
      (err) => showToast(err.message, true)
    )
  }

  const handleDeleteRule = (rule: any) => {
    const url = tab === 'http'
      ? (ipVersion === 'ipv4' ? urls.filter.http.ipv4 : urls.filter.http.ipv6)
      : (ipVersion === 'ipv4' ? urls.filter.ssh.ipv4 : urls.filter.ssh.ipv6)
    // HTTP: [addr, methods[]], SSH: just addr string
    const body = tab === 'http' ? [rule.addr, rule.methods] : rule
    deleteData(url, body,
      () => { showToast(t('protocol_filter.rule_deleted')); loadData() },
      (err) => showToast(err.message, true)
    )
  }

  const toggleSshWhitelist = async () => {
    const url = sshWhitelistEnabled ? urls.filter.ssh.whitelist.disable : urls.filter.ssh.whitelist.enable
    postData(url, {},
      () => {
        setSshWhitelistEnabled(!sshWhitelistEnabled)
        showToast(t('protocol_filter.ssh_whitelist_toggled', { status: sshWhitelistEnabled ? t('protocol_filter.disabled') : t('protocol_filter.enabled') }))
      },
      (err) => showToast(err.message, true)
    )
  }

  const handleAddSshList = (listType: 'whitelist' | 'blacklist') => {
    const ip = listType === 'whitelist' ? newWlIp.trim() : newBlIp.trim()
    if (!ip) return
    const urlMap = listType === 'whitelist' ? urls.filter.ssh.whitelist : urls.filter.ssh.blacklist
    const url = ipVersion === 'ipv4' ? urlMap.ipv4 : urlMap.ipv6
    const listName = listType === 'whitelist' ? t('protocol_filter.white') : t('protocol_filter.black')
    putData(url, ip,
      () => {
        showToast(t('protocol_filter.ssh_list_added', { list: listName, ip }))
        if (listType === 'whitelist') setNewWlIp(''); else setNewBlIp('')
        loadData()
      },
      (err) => showToast(err.message, true)
    )
  }

  const handleRemoveSshList = (ip: string, listType: 'whitelist' | 'blacklist') => {
    const urlMap = listType === 'whitelist' ? urls.filter.ssh.whitelist : urls.filter.ssh.blacklist
    const url = ipVersion === 'ipv4' ? urlMap.ipv4 : urlMap.ipv6
    const listName = listType === 'whitelist' ? t('protocol_filter.white') : t('protocol_filter.black')
    deleteData(url, ip,
      () => {
        showToast(t('protocol_filter.ssh_list_removed', { list: listName, ip }))
        loadData()
      },
      (err) => showToast(err.message, true)
    )
  }

  return (
    <Layout>
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('protocol_filter.title')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t('protocol_filter.subtitle')}</p>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-4">
          <div className="flex bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
            {(['http', 'ssh'] as Tab[]).map(t_ => (
              <button
                key={t_}
                onClick={() => setTab(t_)}
                className={`px-4 py-1.5 text-sm font-medium transition-colors ${
                  tab === t_
                    ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {t_.toUpperCase()}
              </button>
            ))}
          </div>
          <div className="flex bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
            {(['ipv4', 'ipv6'] as IpVersion[]).map(v => (
              <button
                key={v}
                onClick={() => setIpVersion(v)}
                className={`px-3 py-1.5 text-sm font-medium transition-colors ${
                  ipVersion === v
                    ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {v.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* SSH whitelist toggle */}
        {tab === 'ssh' && hasPermission('protocol_filter', 'write') && (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-slate-200">{t('protocol_filter.ssh_whitelist_mode')}</div>
              <div className="text-xs text-slate-500">{t('protocol_filter.ssh_whitelist_desc')}</div>
            </div>
            <button
              onClick={toggleSshWhitelist}
              className={`px-3 py-1.5 text-sm rounded transition-colors ${
                sshWhitelistEnabled
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25'
                  : 'bg-slate-50 dark:bg-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-600'
              }`}
            >
              {sshWhitelistEnabled ? t('protocol_filter.enabled') : t('protocol_filter.disabled')}
            </button>
          </div>
        )}

        {/* Add rule - admin only */}
        {hasPermission('protocol_filter', 'write') && (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newAddr}
                onChange={e => setNewAddr(e.target.value)}
                placeholder={tab === 'http' ? t('protocol_filter.placeholder_http') : t('protocol_filter.placeholder_ssh')}
                className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                onKeyDown={e => e.key === 'Enter' && handleAddRule()}
              />
              <button
                onClick={handleAddRule}
                className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded transition-colors"
              >
                {t('protocol_filter.add_rule')}
              </button>
            </div>
            {tab === 'http' && (
              <div className="flex flex-wrap gap-2">
                {['GET', 'POST', 'PUT', 'DELETE', 'HEAD', 'OPTIONS', 'PATCH'].map(m => (
                  <label key={m} className="inline-flex items-center gap-1 text-xs">
                    <input
                      type="checkbox"
                      checked={newMethods.includes(m)}
                      onChange={e => {
                        if (e.target.checked) setNewMethods(prev => [...prev, m])
                        else setNewMethods(prev => prev.filter(x => x !== m))
                      }}
                      className="rounded border-slate-300 dark:border-slate-600"
                    />
                    <span className="text-slate-700 dark:text-slate-300 font-mono">{m}</span>
                  </label>
                ))}
              </div>
            )}
            {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          </div>
        )}

        {/* Rules list */}
        {isLoading ? (
          <TableSkeleton columns={2} rows={5} />
        ) : rules.length === 0 ? (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-12 text-center">
            <div className="text-slate-700 dark:text-slate-300 text-lg font-medium mb-2">
              {t('protocol_filter.no_rules', { protocol: tab.toUpperCase() })}
            </div>
            <p className="text-slate-500 dark:text-slate-400 text-sm">
              {t('protocol_filter.no_rules_desc')}
            </p>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
              {t('protocol_filter.rules_count', { protocol: tab.toUpperCase(), version: ipVersion.toUpperCase(), count: rules.length })}
            </div>
            <div className="max-h-[500px] overflow-y-auto">
              {rules.map((rule, i) => (
                <div key={i} className="flex items-center justify-between px-3 py-2 border-b border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-100 dark:hover:bg-slate-700/30">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-sm text-slate-700 dark:text-slate-300">
                      {typeof rule === 'string' ? rule : rule.addr}
                    </span>
                    {rule.methods && (
                      <div className="flex gap-1 flex-wrap">
                        {(rule.methods as string[]).map((m: string) => (
                          <span key={m} className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono">
                            {m}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {hasPermission('protocol_filter', 'write') && (
                    <button
                      onClick={() => handleDeleteRule(rule)}
                      className="text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors px-2 py-1"
                    >
                      {t('common.delete')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SSH whitelist / blacklist */}
        {tab === 'ssh' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Whitelist */}
            <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-4">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 mb-3">{t('protocol_filter.ssh_whitelist')}</h3>
              {hasPermission('protocol_filter', 'write') && (
                <div className="flex items-center gap-2 mb-3">
                  <input
                    type="text"
                    value={newWlIp}
                    onChange={e => setNewWlIp(e.target.value)}
                    placeholder={t('protocol_filter.ip_placeholder_wl')}
                    className="flex-1 px-2 py-1.5 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    onKeyDown={e => e.key === 'Enter' && handleAddSshList('whitelist')}
                  />
                  <button
                    onClick={() => handleAddSshList('whitelist')}
                    className="px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white text-xs font-medium rounded transition-colors"
                  >
                    {t('common.add')}
                  </button>
                </div>
              )}
              {sshWhitelist.length === 0 ? (
                <p className="text-xs text-slate-500">{t('protocol_filter.no_whitelist')}</p>
              ) : (
                <div className="space-y-1">
                  {sshWhitelist.map(ip => (
                    <div key={ip} className="flex items-center justify-between">
                      <span className="font-mono text-sm text-slate-700 dark:text-slate-300">{ip}</span>
                      {hasPermission('protocol_filter', 'write') && (
                        <button onClick={() => handleRemoveSshList(ip, 'whitelist')} className="text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors px-1">
                          {t('common.remove')}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            {/* Blacklist */}
            <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-4">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 mb-3">{t('protocol_filter.ssh_blacklist')}</h3>
              {hasPermission('protocol_filter', 'write') && (
                <div className="flex items-center gap-2 mb-3">
                  <input
                    type="text"
                    value={newBlIp}
                    onChange={e => setNewBlIp(e.target.value)}
                    placeholder={t('protocol_filter.ip_placeholder_bl')}
                    className="flex-1 px-2 py-1.5 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    onKeyDown={e => e.key === 'Enter' && handleAddSshList('blacklist')}
                  />
                  <button
                    onClick={() => handleAddSshList('blacklist')}
                    className="px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white text-xs font-medium rounded transition-colors"
                  >
                    {t('common.add')}
                  </button>
                </div>
              )}
              {sshBlacklist.length === 0 ? (
                <p className="text-xs text-slate-500">{t('protocol_filter.no_blacklist')}</p>
              ) : (
                <div className="space-y-1">
                  {sshBlacklist.map(ip => (
                    <div key={ip} className="flex items-center justify-between">
                      <span className="font-mono text-sm text-slate-700 dark:text-slate-300">{ip}</span>
                      {hasPermission('protocol_filter', 'write') && (
                        <button onClick={() => handleRemoveSshList(ip, 'blacklist')} className="text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors px-1">
                          {t('common.remove')}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Layout>
  )
}
