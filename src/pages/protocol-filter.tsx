import { useEffect, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faNetworkWired } from '@fortawesome/free-solid-svg-icons'
import Layout from '../components/Layout'
import { TableSkeleton } from '../components/Skeleton'
import { useAuth } from '../providers/AuthProvider'
import { useToast } from '../providers/ToastProvider'
import { fetchJson, putData, deleteData, postData } from '../utils/connectionUtils'
import { urls } from '../config'

type Tab = 'http' | 'ssh'
type IpVersion = 'ipv4' | 'ipv6'

export default function ProtocolFilterPage() {
  const { isAdmin } = useAuth()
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
      showToast('格式錯誤：請輸入 IP:Port（如 192.168.1.1:80）', true)
      return
    }
    if (tab === 'http' && newMethods.length === 0) {
      showToast('請至少選擇一個 HTTP 方法', true)
      return
    }
    const url = tab === 'http'
      ? (ipVersion === 'ipv4' ? urls.filter.http.ipv4 : urls.filter.http.ipv6)
      : (ipVersion === 'ipv4' ? urls.filter.ssh.ipv4 : urls.filter.ssh.ipv6)
    // HTTP: [SocketAddr, methods[]], SSH: just SocketAddr string
    const body = tab === 'http' ? [addr, newMethods] : addr
    putData(url, body,
      () => { showToast(`已新增規則: ${addr}`); setNewAddr(''); loadData() },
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
      () => { showToast(`已刪除規則`); loadData() },
      (err) => showToast(err.message, true)
    )
  }

  const toggleSshWhitelist = async () => {
    const url = sshWhitelistEnabled ? urls.filter.ssh.whitelist.disable : urls.filter.ssh.whitelist.enable
    postData(url, {},
      () => {
        setSshWhitelistEnabled(!sshWhitelistEnabled)
        showToast(`SSH 白名單已${sshWhitelistEnabled ? '停用' : '啟用'}`)
      },
      (err) => showToast(err.message, true)
    )
  }

  const handleAddSshList = (listType: 'whitelist' | 'blacklist') => {
    const ip = listType === 'whitelist' ? newWlIp.trim() : newBlIp.trim()
    if (!ip) return
    const urlMap = listType === 'whitelist' ? urls.filter.ssh.whitelist : urls.filter.ssh.blacklist
    const url = ipVersion === 'ipv4' ? urlMap.ipv4 : urlMap.ipv6
    putData(url, ip,
      () => {
        showToast(`已新增至 SSH ${listType === 'whitelist' ? '白' : '黑'}名單: ${ip}`)
        if (listType === 'whitelist') setNewWlIp(''); else setNewBlIp('')
        loadData()
      },
      (err) => showToast(err.message, true)
    )
  }

  const handleRemoveSshList = (ip: string, listType: 'whitelist' | 'blacklist') => {
    const urlMap = listType === 'whitelist' ? urls.filter.ssh.whitelist : urls.filter.ssh.blacklist
    const url = ipVersion === 'ipv4' ? urlMap.ipv4 : urlMap.ipv6
    deleteData(url, ip,
      () => {
        showToast(`已從 SSH ${listType === 'whitelist' ? '白' : '黑'}名單移除: ${ip}`)
        loadData()
      },
      (err) => showToast(err.message, true)
    )
  }

  return (
    <Layout>
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">協定過濾</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">管理 HTTP 和 SSH 服務的存取規則</p>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-4">
          <div className="flex bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
            {(['http', 'ssh'] as Tab[]).map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-4 py-1.5 text-sm font-medium transition-colors ${
                  tab === t
                    ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {t.toUpperCase()}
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
        {tab === 'ssh' && isAdmin && (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-slate-200">SSH 白名單模式</div>
              <div className="text-xs text-slate-500">啟用後只允許白名單中的 IP 進行 SSH 連線</div>
            </div>
            <button
              onClick={toggleSshWhitelist}
              className={`px-3 py-1.5 text-sm rounded transition-colors ${
                sshWhitelistEnabled
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25'
                  : 'bg-slate-50 dark:bg-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-600'
              }`}
            >
              {sshWhitelistEnabled ? '已啟用' : '已停用'}
            </button>
          </div>
        )}

        {/* Add rule - admin only */}
        {isAdmin && (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newAddr}
                onChange={e => setNewAddr(e.target.value)}
                placeholder={tab === 'http' ? 'IP:Port（如 192.168.1.1:80）' : 'IP:Port（如 10.0.0.1:22）'}
                className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                onKeyDown={e => e.key === 'Enter' && handleAddRule()}
              />
              <button
                onClick={handleAddRule}
                className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded transition-colors"
              >
                新增規則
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
              尚未設定 {tab.toUpperCase()} 服務規則
            </div>
            <p className="text-slate-500 dark:text-slate-400 text-sm">
              新增服務規則來控制特定協定的存取
            </p>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
              {tab.toUpperCase()} {ipVersion.toUpperCase()} — {rules.length} 條規則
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
                  {isAdmin && (
                    <button
                      onClick={() => handleDeleteRule(rule)}
                      className="text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors px-2 py-1"
                    >
                      刪除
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
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 mb-3">SSH 白名單</h3>
              {isAdmin && (
                <div className="flex items-center gap-2 mb-3">
                  <input
                    type="text"
                    value={newWlIp}
                    onChange={e => setNewWlIp(e.target.value)}
                    placeholder="IP 位址（如 192.168.1.1）"
                    className="flex-1 px-2 py-1.5 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    onKeyDown={e => e.key === 'Enter' && handleAddSshList('whitelist')}
                  />
                  <button
                    onClick={() => handleAddSshList('whitelist')}
                    className="px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white text-xs font-medium rounded transition-colors"
                  >
                    新增
                  </button>
                </div>
              )}
              {sshWhitelist.length === 0 ? (
                <p className="text-xs text-slate-500">無白名單 IP</p>
              ) : (
                <div className="space-y-1">
                  {sshWhitelist.map(ip => (
                    <div key={ip} className="flex items-center justify-between">
                      <span className="font-mono text-sm text-slate-700 dark:text-slate-300">{ip}</span>
                      {isAdmin && (
                        <button onClick={() => handleRemoveSshList(ip, 'whitelist')} className="text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors px-1">
                          移除
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            {/* Blacklist */}
            <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-4">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 mb-3">SSH 黑名單</h3>
              {isAdmin && (
                <div className="flex items-center gap-2 mb-3">
                  <input
                    type="text"
                    value={newBlIp}
                    onChange={e => setNewBlIp(e.target.value)}
                    placeholder="IP 位址（如 10.0.0.1）"
                    className="flex-1 px-2 py-1.5 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    onKeyDown={e => e.key === 'Enter' && handleAddSshList('blacklist')}
                  />
                  <button
                    onClick={() => handleAddSshList('blacklist')}
                    className="px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white text-xs font-medium rounded transition-colors"
                  >
                    新增
                  </button>
                </div>
              )}
              {sshBlacklist.length === 0 ? (
                <p className="text-xs text-slate-500">無黑名單 IP</p>
              ) : (
                <div className="space-y-1">
                  {sshBlacklist.map(ip => (
                    <div key={ip} className="flex items-center justify-between">
                      <span className="font-mono text-sm text-slate-700 dark:text-slate-300">{ip}</span>
                      {isAdmin && (
                        <button onClick={() => handleRemoveSshList(ip, 'blacklist')} className="text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors px-1">
                          移除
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
