import { useEffect, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faFilter } from '@fortawesome/free-solid-svg-icons'
import Layout from '../components/Layout'
import { TableSkeleton } from '../components/Skeleton'
import { useAuth } from '../providers/AuthProvider'
import { useToast } from '../providers/ToastProvider'
import { fetchJson, putData, deleteData } from '../utils/connectionUtils'
import { urls } from '../config'
import { useTranslation } from 'react-i18next'

export default function DnsFilterPage() {
  const { t } = useTranslation()
  const { hasPermission } = useAuth()
  const { success: toastSuccess, error: toastError } = useToast()
  const [domains, setDomains] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [newDomain, setNewDomain] = useState('')
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')

  const loadDomains = async () => {
    setIsLoading(true)
    try {
      const data = await fetchJson<{ domains: string[] }>(urls.filter.dns.blacklist)
      setDomains(data.domains || [])
    } catch (err) {
      console.error('Failed to load DNS blacklist:', err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => { loadDomains() }, [])

  const handleAdd = async () => {
    const newDomains = newDomain.split('\n').map(d => d.trim()).filter(d => d.length > 0)
    if (newDomains.length === 0) {
      setError(t('dns_filter.empty_input'))
      return
    }
    setError('')
    putData(urls.filter.dns.blacklist, { domains: newDomains },
      (data) => {
        toastSuccess(t('dns_filter.added_success', { count: data?.added || newDomains.length }))
        setNewDomain('')
        loadDomains()
      },
      (err) => { setError(err.message); toastError(err.message) }
    )
  }

  const handleRemove = async (domain: string) => {
    deleteData(urls.filter.dns.blacklist, { domains: [domain] },
      () => {
        toastSuccess(t('dns_filter.removed_success', { domain }))
        loadDomains()
      },
      (err) => { setError(err.message); toastError(err.message) }
    )
  }

  const filtered = search
    ? domains.filter(d => d.toLowerCase().includes(search.toLowerCase()))
    : domains

  return (
    <Layout>
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('dns_filter.title')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t('dns_filter.subtitle')}</p>
        </div>

        {/* Add domains - admin only */}
        {hasPermission('dns_filter', 'write') && (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-4">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">{t('dns_filter.add_domain_label')}</label>
            <textarea
              value={newDomain}
              onChange={e => setNewDomain(e.target.value)}
              placeholder={t('dns_filter.placeholder')}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono resize-y"
              rows={3}
            />
            <div className="flex items-center justify-between mt-2">
              <div>
                {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
              </div>
              <button
                onClick={handleAdd}
                className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded transition-colors"
              >
                {t('dns_filter.add_domain_btn')}
              </button>
            </div>
          </div>
        )}

        {/* Search */}
        <div>
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={t('dns_filter.search_placeholder')}
            className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Domain list */}
        {isLoading ? (
          <TableSkeleton columns={2} rows={5} />
        ) : domains.length === 0 ? (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-12 text-center">
            <div className="text-slate-700 dark:text-slate-300 text-lg font-medium mb-2">{t('dns_filter.no_domains')}</div>
            <p className="text-slate-500 dark:text-slate-400 text-sm">{t('dns_filter.no_domains_desc')}</p>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
              {t('dns_filter.total_domains', { total: domains.length })}{search && t('dns_filter.filtered_count', { count: filtered.length })}
            </div>
            <div className="max-h-[600px] overflow-y-auto">
              {filtered.map(domain => (
                <div key={domain} className="flex items-center justify-between px-3 py-1.5 border-b border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-100 dark:hover:bg-slate-700/30">
                  <span className="font-mono text-sm text-slate-700 dark:text-slate-300">{domain}</span>
                  {hasPermission('dns_filter', 'write') && (
                    <button
                      onClick={() => handleRemove(domain)}
                      className="text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors px-2 py-1"
                    >
                      {t('dns_filter.remove')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Layout>
  )
}
