import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { motion, AnimatePresence } from 'framer-motion'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faHome,
  faTachometerAlt,
  faChartBar,
  faMapMarkedAlt,
  faExclamationTriangle,
  faRobot,
  faShieldAlt,
  faGlobe,
  faFilter,
  faTachometerAlt as faGauge,
  faNetworkWired,
  faCog,
  faBars,
  faSignOutAlt,
} from '@fortawesome/free-solid-svg-icons'
import { useTheme } from '../providers/ThemeProvider'
import { useAuth } from '../providers/AuthProvider'
import ThemeToggle from './ThemeToggle'

interface MenuItem {
  href: string
  icon: any
  label: string
}

interface MenuGroup {
  title: string
  items: MenuItem[]
}

const menuGroups: MenuGroup[] = [
  {
    title: '監控',
    items: [
      { href: '/', icon: faHome, label: '系統健康' },
      { href: '/dashboard', icon: faTachometerAlt, label: '流量儀表板' },
      { href: '/statistics', icon: faChartBar, label: '流量統計' },
      { href: '/traffic-map', icon: faMapMarkedAlt, label: '流量地圖' },
      { href: '/drops', icon: faExclamationTriangle, label: '丟包監控' },
    ],
  },
  {
    title: '安全',
    items: [
      { href: '/ai-detection', icon: faRobot, label: 'AI 威脅偵測' },
      { href: '/access-control', icon: faShieldAlt, label: '存取控制' },
      { href: '/geo-block', icon: faGlobe, label: 'GeoIP 封鎖' },
      { href: '/dns-filter', icon: faFilter, label: 'DNS 過濾' },
      { href: '/rate-limit', icon: faGauge, label: '速率限制' },
      { href: '/protocol-filter', icon: faNetworkWired, label: '協定過濾' },
    ],
  },
  {
    title: '系統',
    items: [
      { href: '/system', icon: faCog, label: '系統設定' },
    ],
  },
]

interface SidebarProps {
  children: React.ReactNode
}

export const Sidebar: React.FC<SidebarProps> = ({ children }) => {
  const router = useRouter()
  const { actualTheme } = useTheme()
  const { user, logout, isAdmin } = useAuth()
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [isMobileOpen, setIsMobileOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  // Close mobile sidebar on route change
  useEffect(() => {
    setIsMobileOpen(false)
  }, [router.pathname])

  // Close on Escape
  useEffect(() => {
    if (!isMobileOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsMobileOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isMobileOpen])

  const isDark = actualTheme === 'dark'

  const isActive = (href: string) => {
    if (href === '/') return router.pathname === '/'
    return router.pathname.startsWith(href)
  }

  const sidebarVariants = {
    expanded: { width: '240px' },
    collapsed: { width: '64px' },
  }

  // Determine effective collapsed state: on mobile, sidebar is always expanded when open
  const effectiveCollapsed = isMobile ? false : isCollapsed

  return (
    <div className={`flex min-h-screen ${isDark ? 'bg-slate-900' : 'bg-slate-100'}`}>
      {/* Mobile hamburger button */}
      {isMobile && (
        <button
          onClick={() => setIsMobileOpen(true)}
          className={`fixed top-3 left-3 z-[60] p-2 rounded-md transition-colors ${
            isDark
              ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
          aria-label="開啟導航"
        >
          <FontAwesomeIcon icon={faBars} className="text-sm" />
        </button>
      )}

      {/* Mobile overlay backdrop */}
      <AnimatePresence>
        {isMobile && isMobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[55] bg-black/50"
            onClick={() => setIsMobileOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.aside
        className={`fixed top-0 left-0 h-screen flex flex-col z-[60] overflow-hidden border-r ${
          isDark
            ? 'bg-slate-800 text-slate-300 border-slate-700'
            : 'bg-white text-slate-700 border-slate-200'
        } ${isMobile && !isMobileOpen ? '-translate-x-full' : 'translate-x-0'}`}
        initial={false}
        animate={isMobile ? { width: '240px' } : (isCollapsed ? 'collapsed' : 'expanded')}
        variants={sidebarVariants}
        transition={{ duration: 0.2, ease: 'easeInOut' }}
        style={isMobile ? { transition: 'transform 0.2s ease-out' } : undefined}
      >
        {/* Header */}
        <div className={`flex items-center justify-between px-3 py-3 min-h-[52px] border-b ${
          isDark ? 'border-slate-700' : 'border-slate-200'
        }`}>
          {!effectiveCollapsed && (
            <Link href="/" className="no-underline">
              <span className="text-lg font-bold text-blue-500 whitespace-nowrap">
                NetGuardia
              </span>
            </Link>
          )}
          {isMobile ? (
            <button
              onClick={() => setIsMobileOpen(false)}
              className={`p-2 rounded transition-colors ${
                isDark
                  ? 'text-slate-400 hover:bg-slate-700 hover:text-slate-200'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'
              }`}
              aria-label="關閉導航"
            >
              <FontAwesomeIcon icon={faBars} className="text-sm" />
            </button>
          ) : (
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className={`p-2 rounded transition-colors ${
                isDark
                  ? 'text-slate-400 hover:bg-slate-700 hover:text-slate-200'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'
              }`}
              aria-label={isCollapsed ? '展開導航' : '收起導航'}
            >
              <FontAwesomeIcon icon={faBars} className="text-sm" />
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto py-2" role="navigation" aria-label="主導航">
          {menuGroups.map((group) => (
            <div key={group.title} className="mb-1">
              {/* Group Title */}
              {!effectiveCollapsed && (
                <div className={`px-4 py-1.5 text-[10px] font-medium uppercase tracking-widest ${
                  isDark ? 'text-slate-500' : 'text-slate-400'
                }`}>
                  {group.title}
                </div>
              )}
              {effectiveCollapsed && <div className="h-px mx-2 my-1 bg-slate-700/50" />}

              {/* Menu Items */}
              {group.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`
                    flex items-center mx-1.5 rounded transition-colors duration-150 no-underline
                    ${effectiveCollapsed ? 'px-2 py-2 justify-center' : 'px-3 py-1.5'}
                    ${isActive(item.href)
                      ? `border-l-2 ${isDark
                          ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                          : 'border-blue-500 bg-blue-50 text-blue-600'
                        }`
                      : `border-l-2 border-transparent ${isDark
                          ? 'text-slate-400 hover:bg-slate-700/50 hover:text-slate-200'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`
                    }
                  `}
                  title={effectiveCollapsed ? item.label : undefined}
                >
                  <div className="flex items-center justify-center w-5 h-5 flex-shrink-0">
                    <FontAwesomeIcon icon={item.icon} className="text-xs" />
                  </div>
                  {!effectiveCollapsed && (
                    <span className="ml-2.5 text-sm font-medium whitespace-nowrap overflow-hidden">
                      {item.label}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          ))}
        </nav>

        {/* Bottom: Theme + User */}
        <div className={`mt-auto border-t ${isDark ? 'border-slate-700' : 'border-slate-200'}`}>
          <ThemeToggle isCollapsed={effectiveCollapsed} />

          {/* User Info & Logout */}
          {user && (
            <div className={`px-3 py-2 border-t ${isDark ? 'border-slate-700' : 'border-slate-200'}`}>
              {!effectiveCollapsed ? (
                <div className="flex items-center justify-between">
                  <div className="min-w-0">
                    <div className={`text-sm font-medium truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                      {user.username}
                    </div>
                    <span className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded ${
                      user.role === 'admin'
                        ? 'bg-blue-500/15 text-blue-400'
                        : isDark
                          ? 'bg-slate-600 text-slate-300'
                          : 'bg-slate-200 text-slate-600'
                    }`}>
                      {user.role}
                    </span>
                  </div>
                  <button
                    onClick={logout}
                    className={`p-1.5 rounded transition-colors ${
                      isDark
                        ? 'text-slate-400 hover:bg-slate-700 hover:text-red-400'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-red-500'
                    }`}
                    title="登出"
                    aria-label="登出"
                  >
                    <FontAwesomeIcon icon={faSignOutAlt} className="text-sm" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={logout}
                  className={`w-full p-2 rounded flex items-center justify-center transition-colors ${
                    isDark
                      ? 'text-slate-400 hover:bg-slate-700 hover:text-red-400'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-red-500'
                  }`}
                  title="登出"
                  aria-label="登出"
                >
                  <FontAwesomeIcon icon={faSignOutAlt} className="text-sm" />
                </button>
              )}
            </div>
          )}
        </div>
      </motion.aside>

      {/* Main Content */}
      <div className={`flex-1 flex flex-col transition-all duration-200 ${
        isMobile ? 'ml-0' : (isCollapsed ? 'ml-16' : 'ml-60')
      }`}>
        <section className="flex-1 p-4">
          <div className="max-w-full mx-auto">
            {children}
          </div>
        </section>
      </div>
    </div>
  )
}

export default Sidebar
