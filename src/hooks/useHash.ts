// src/hooks/useHash.ts
'use client'

import { useParams, usePathname, useSearchParams } from 'next/navigation'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

const getHash = () => (typeof window !== 'undefined' ? window.location.hash : '')

/**
 * 現代化的 Hash Router Hook for Next.js 14/15
 * 基於官方討論和最佳實踐
 */
export function useHash() {
  const params = useParams()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()
  
  const [isClient, setIsClient] = useState(false)
  const [hash, setHash] = useState('')

  // 初始化和監聽參數變化
  useEffect(() => {
    setIsClient(true)
    setHash(getHash())
  }, [params, pathname, searchParams])

  // 監聽瀏覽器 hash 變化
  useEffect(() => {
    if (!isClient) return

    const handleHashChange = () => {
      setHash(window.location.hash)
    }

    // 監聽 hash 變化事件
    window.addEventListener('hashchange', handleHashChange)
    
    // 初始設置
    handleHashChange()

    return () => {
      window.removeEventListener('hashchange', handleHashChange)
    }
  }, [isClient])

  // 導航到指定 hash，支援 #/XXX 格式
  const setHashRoute = (newHash: string) => {
    if (!isClient) return
    
    let cleanHash = newHash
    
    // 處理不同格式的 hash
    if (!newHash) {
      cleanHash = '#/'
    } else if (newHash === '#') {
      cleanHash = '#/'
    } else if (!newHash.startsWith('#')) {
      cleanHash = `#${newHash}`
    }
    
    // 確保 #/XXX 格式
    if (cleanHash === '#' || cleanHash === '') {
      cleanHash = '#/'
    }
    
    window.location.hash = cleanHash
    setHash(cleanHash)
  }

  // 移除 hash
  const removeHash = () => {
    if (!isClient) return
    
    setHash('')
    const newPath = pathname + (searchParams.toString() ? `?${searchParams.toString()}` : '')
    router.replace(newPath, { scroll: false })
  }

  // 導航到指定路徑（支援 #/XXX 格式）
  const navigate = (path: string) => {
    if (!isClient) return
    
    if (path.startsWith('#')) {
      setHashRoute(path)
    } else {
      // 如果是相對路徑，轉換為 #/XXX 格式
      if (path.startsWith('/')) {
        setHashRoute(`#${path}`)
      } else {
        router.push(path)
      }
    }
  }

  return {
    hash: isClient ? hash : '',
    setHash: setHashRoute,
    removeHash,
    navigate,
    isClient
  }
}