import { useEffect, useState } from 'react'
import Layout from '../components/Layout'
import { useAuth } from '../providers/AuthProvider'
import { fetchJson, putData, deleteData, postData } from '../utils/connectionUtils'
import { urls } from '../config'

type Tab = 'http' | 'ssh'
type IpVersion = 'ipv4' | 'ipv6'

export default function ProtocolFilterPage() {
  const { isAdmin } = useAuth()
  const [tab, setTab] = useState<Tab>('http')
  const [ipVersion, setIpVersion] = useState<IpVersion>('ipv4')
  const [rules, setRules] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // SSH whitelist state
  const [sshWhitelistEnabled, setSshWhitelistEnabled] = useState(false)
  const [sshWhitelist, setSshWhitelist] = useState<string[]>([])
  const [sshBlacklist, setSshBlacklist] = useState<string[]>([])

  const loadData = async () => {
    setIsLoading(true)
    try {
      if (tab === 'http') {
        const url = ipVersion === 'ipv4' ? urls.filter.http.ipv4 : urls.filter.http.ipv6
        const data = await fetchJson(url)
        setRules(Array.isArray(data) ? data : [])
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
    if (isError) setError(msg)
    else setSuccess(msg)
    setTimeout(() => { setError(''); setSuccess('') }, 3000)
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

  return (
    <Layout title="協定過濾 — NetGuardia">
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">協定過濾</h1>
          <p className="text-sm text-slate-400 mt-1">管理 HTTP 和 SSH 服務的存取規則</p>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-4">
          <div className="flex bg-slate-800 rounded border border-slate-700">
            {(['http', 'ssh'] as Tab[]).map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-4 py-1.5 text-sm font-medium transition-colors ${
                  tab === t
                    ? 'bg-blue-500/15 text-blue-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.toUpperCase()}
              </button>
            ))}
          </div>
          <div className="flex bg-slate-800 rounded border border-slate-700">
            {(['ipv4', 'ipv6'] as IpVersion[]).map(v => (
              <button
                key={v}
                onClick={() => setIpVersion(v)}
                className={`px-3 py-1.5 text-sm font-medium transition-colors ${
                  ipVersion === v
                    ? 'bg-blue-500/15 text-blue-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {v.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Status messages */}
        {error && <div className="text-sm text-red-400 bg-red-500/10 px-3 py-2 rounded">{error}</div>}
        {success && <div className="text-sm text-emerald-400 bg-emerald-500/10 px-3 py-2 rounded">{success}</div>}

        {/* SSH whitelist toggle */}
        {tab === 'ssh' && isAdmin && (
          <div className="bg-slate-800 rounded-md border border-slate-700 p-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-200">SSH 白名單模式</div>
              <div className="text-xs text-slate-500">啟用後只允許白名單中的 IP 進行 SSH 連線</div>
            </div>
            <button
              onClick={toggleSshWhitelist}
              className={`px-3 py-1.5 text-sm rounded transition-colors ${
                sshWhitelistEnabled
                  ? 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                  : 'bg-slate-700 text-slate-400 hover:bg-slate-600'
              }`}
            >
              {sshWhitelistEnabled ? '已啟用' : '已停用'}
            </button>
          </div>
        )}

        {/* Rules list */}
        {isLoading ? (
          <div className="bg-slate-800 rounded-md border border-slate-700 p-8 text-center text-slate-400">
            載入中...
          </div>
        ) : rules.length === 0 ? (
          <div className="bg-slate-800 rounded-md border border-slate-700 p-12 text-center">
            <div className="text-slate-300 text-lg font-medium mb-2">
              尚未設定 {tab.toUpperCase()} 服務規則
            </div>
            <p className="text-slate-400 text-sm">
              新增服務規則來控制特定協定的存取
            </p>
          </div>
        ) : (
          <div className="bg-slate-800 rounded-md border border-slate-700 overflow-hidden">
            <div className="px-3 py-2 text-xs text-slate-400 border-b border-slate-700">
              {tab.toUpperCase()} {ipVersion.toUpperCase()} — {rules.length} 條規則
            </div>
            <div className="max-h-[500px] overflow-y-auto">
              {rules.map((rule, i) => (
                <div key={i} className="flex items-center justify-between px-3 py-2 border-b border-slate-700/50 hover:bg-slate-700/30">
                  <span className="font-mono text-sm text-slate-300">
                    {typeof rule === 'string' ? rule : JSON.stringify(rule)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SSH lists */}
        {tab === 'ssh' && (
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-slate-800 rounded-md border border-slate-700 p-4">
              <h3 className="text-sm font-semibold text-slate-200 mb-2">SSH 白名單</h3>
              {sshWhitelist.length === 0 ? (
                <p className="text-xs text-slate-500">無白名單 IP</p>
              ) : (
                <div className="space-y-1">
                  {sshWhitelist.map(ip => (
                    <div key={ip} className="font-mono text-sm text-slate-300">{ip}</div>
                  ))}
                </div>
              )}
            </div>
            <div className="bg-slate-800 rounded-md border border-slate-700 p-4">
              <h3 className="text-sm font-semibold text-slate-200 mb-2">SSH 黑名單</h3>
              {sshBlacklist.length === 0 ? (
                <p className="text-xs text-slate-500">無黑名單 IP</p>
              ) : (
                <div className="space-y-1">
                  {sshBlacklist.map(ip => (
                    <div key={ip} className="font-mono text-sm text-slate-300">{ip}</div>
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
