import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'

export interface AccessControlItem {
  ip: string
  ports: (string | number)[]
}

interface CachedEntry {
  data: AccessControlItem[]
  timestamp: number
  isLoading: boolean
}

const CACHE_EXPIRE_TIME = 10 * 60 * 1000 // 10 minutes

function getCacheKey(isIPv6: boolean, listType: string): string {
  return `${isIPv6 ? 'ipv6' : 'ipv4'}_${listType}`
}

function isCacheStale(timestamp: number): boolean {
  return Date.now() - timestamp > CACHE_EXPIRE_TIME
}

export const useAccessControlStore = defineStore('accessControl', () => {
  const cache = ref<Record<string, CachedEntry>>({})
  const filteredData = ref<AccessControlItem[]>([])
  const currentKey = ref('')
  const pendingRequests = new Set<string>()

  const currentData = computed(() => {
    return currentKey.value ? (cache.value[currentKey.value]?.data || []) : []
  })

  const isLoading = computed(() => {
    return currentKey.value ? (cache.value[currentKey.value]?.isLoading || false) : false
  })

  async function fetchCachedData(
    isIPv6: boolean,
    listType: string,
    forceRefresh = false
  ): Promise<AccessControlItem[]> {
    const key = getCacheKey(isIPv6, listType)
    const cached = cache.value[key]

    if (!forceRefresh && cached && !isCacheStale(cached.timestamp) && !cached.isLoading) {
      return cached.data
    }

    if (pendingRequests.has(key)) {
      return new Promise((resolve) => {
        const check = setInterval(() => {
          if (!pendingRequests.has(key)) {
            clearInterval(check)
            resolve(cache.value[key]?.data || [])
          }
        }, 100)
      })
    }

    pendingRequests.add(key)
    cache.value[key] = {
      data: cached?.data || [],
      timestamp: cached?.timestamp || 0,
      isLoading: true,
    }

    try {
      const ipVersion = isIPv6 ? 'ipv6' : 'ipv4'
      const apiListType = listType.replace('_', '')
      const url = urls.acl[ipVersion]('source', apiListType)

      const { get } = useApi()
      const parsedData = await get<any>(url)
      const data: AccessControlItem[] = Array.isArray(parsedData)
        ? parsedData
        : Object.entries(parsedData).map(([ip, ports]) => ({
            ip,
            ports: ports as (string | number)[],
          }))

      cache.value[key] = { data, timestamp: Date.now(), isLoading: false }
      return data
    } catch {
      cache.value[key] = {
        data: cached?.data || [],
        timestamp: cached?.timestamp || 0,
        isLoading: false,
      }
      return cached?.data || []
    } finally {
      pendingRequests.delete(key)
    }
  }

  async function switchTo(isIPv6: boolean, listType: string) {
    const key = getCacheKey(isIPv6, listType)
    currentKey.value = key

    try {
      const data = await fetchCachedData(isIPv6, listType)
      filteredData.value = data
    } catch {
      filteredData.value = []
    }
  }

  async function refreshData(isIPv6?: boolean, listType?: string) {
    if (isIPv6 === undefined || listType === undefined) {
      if (!currentKey.value) return
      const [ipVersion, list] = currentKey.value.split('_')
      await switchTo(ipVersion === 'ipv6', list)
      return
    }

    const data = await fetchCachedData(isIPv6, listType, true)
    const key = getCacheKey(isIPv6, listType)
    if (key === currentKey.value) {
      filteredData.value = data
    }
  }

  function getCacheStatus() {
    const status: Record<string, { lastUpdate: Date; isStale: boolean }> = {}
    for (const [key, entry] of Object.entries(cache.value)) {
      status[key] = {
        lastUpdate: new Date(entry.timestamp),
        isStale: isCacheStale(entry.timestamp),
      }
    }
    return status
  }

  // Preload IPv4 blacklist
  function init() {
    const preloadKey = getCacheKey(false, 'blacklist')
    if (!cache.value[preloadKey]) {
      fetchCachedData(false, 'blacklist').catch(() => {})
    }

    // Periodic cache cleanup
    const cleanupTimer = setInterval(() => {
      const now = Date.now()
      const cleaned: Record<string, CachedEntry> = {}
      for (const [key, entry] of Object.entries(cache.value)) {
        if (now - entry.timestamp < 30 * 60 * 1000) {
          cleaned[key] = entry
        }
      }
      cache.value = cleaned
    }, 5 * 60 * 1000)

    return cleanupTimer
  }

  return {
    currentData, filteredData, isLoading,
    setFilteredData: (data: AccessControlItem[]) => { filteredData.value = data },
    switchTo, refreshData, getCacheStatus, init,
  }
})
