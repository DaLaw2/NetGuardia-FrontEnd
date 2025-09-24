// src/components/HashRouter.tsx - 主要路由組件
'use client'

import React, { ReactNode, useEffect, useState } from 'react'
import { useHashRouter } from '../providers/HashRouterProvider'

// 頁面組件 imports
import HomePage from '../pages/index'
import DashboardPage from '../pages/dashboard'
import StatisticsPage from '../pages/statistics' 
import AccessControlPage from '../pages/access-control'
import AIDetectionPage from '../pages/ai-detection'
import Custom404Page from '../pages/404'

interface Route {
  hash: string
  component: React.ComponentType
  exact?: boolean
}

const routes: Route[] = [
  { hash: '', component: HomePage, exact: true }, // 根路徑
  { hash: '#/', component: HomePage, exact: true }, // #/ 也指向首頁
  { hash: '#/dashboard', component: DashboardPage },
  { hash: '#/statistics', component: StatisticsPage },
  { hash: '#/access-control', component: AccessControlPage },
  { hash: '#/ai-detection', component: AIDetectionPage },
]

interface HashRouterProps {
  children?: ReactNode
  fallback?: React.ComponentType
}

export const HashRouter: React.FC<HashRouterProps> = ({ 
  children, 
  fallback: Fallback = Custom404Page 
}) => {
  const { currentHash, isClient } = useHashRouter()
  const [CurrentComponent, setCurrentComponent] = useState<React.ComponentType | null>(null)

  useEffect(() => {
    if (!isClient) return

    console.log('Current hash:', currentHash) // 調試用

    // 尋找匹配的路由
    const matchedRoute = routes.find(route => {
      if (route.exact) {
        // 精確匹配：空字符串或 #/ 都指向首頁
        return currentHash === route.hash || 
               (route.hash === '' && (currentHash === '' || currentHash === '#' || currentHash === '#/')) ||
               (route.hash === '#/' && (currentHash === '' || currentHash === '#' || currentHash === '#/'))
      }
      return currentHash === route.hash
    })

    if (matchedRoute) {
      setCurrentComponent(() => matchedRoute.component)
    } else {
      setCurrentComponent(() => Fallback)
    }
  }, [currentHash, isClient, Fallback])

  // SSR 期間顯示 loading 或 fallback
  if (!isClient || !CurrentComponent) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  return (
    <div className="hash-router-container">
      <CurrentComponent />
      {children}
    </div>
  )
}
