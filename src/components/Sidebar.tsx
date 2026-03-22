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
  faUsers,
  faLayerGroup,
} from '@fortawesome/free-solid-svg-icons'
import { useTheme } from '../providers/ThemeProvider'
import { useAuth } from '../providers/AuthProvider'
import { useTranslation } from 'react-i18next'

interface MenuItem {
  href: string
  icon: any
  label: string
  permission?: string  // e.g. "dashboard:read"
}

interface MenuGroup {
  title: string
  items: MenuItem[]
}

interface SidebarProps {
  children: React.ReactNode
}

export const Sidebar: React.FC<SidebarProps> = ({ children }) => {
  const router = useRouter()
  const { actualTheme } = useTheme()
  const { user, logout, hasPermission } = useAuth()
  const { t } = useTranslation()
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [isMobileOpen, setIsMobileOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(false)

  const menuGroups: MenuGroup[] = [
    {
      title: t('nav.monitoring'),
      items: [
        { href: '/', icon: faHome, label: t('nav.system_health'), permission: 'dashboard:read' },
        { href: '/dashboard', icon: faTachometerAlt, label: t('nav.dashboard'), permission: 'dashboard:read' },
        { href: '/statistics', icon: faChartBar, label: t('nav.statistics'), permission: 'statistics:read' },
        { href: '/traffic-map', icon: faMapMarkedAlt, label: t('nav.traffic_map'), permission: 'traffic_map:read' },
        { href: '/drops', icon: faExclamationTriangle, label: t('nav.drops'), permission: 'drops:read' },
      ],
    },
    {
      title: t('nav.security'),
      items: [
        { href: '/ai-detection', icon: faRobot, label: t('nav.ai_detection'), permission: 'ai_detection:read' },
        { href: '/access-control', icon: faShieldAlt, label: t('nav.access_control'), permission: 'access_control:read' },
        { href: '/geo-block', icon: faGlobe, label: t('nav.geo_block'), permission: 'geo_block:read' },
        { href: '/dns-filter', icon: faFilter, label: t('nav.dns_filter'), permission: 'dns_filter:read' },
        { href: '/rate-limit', icon: faGauge, label: t('nav.rate_limit'), permission: 'rate_limit:read' },
        { href: '/protocol-filter', icon: faNetworkWired, label: t('nav.protocol_filter'), permission: 'protocol_filter:read' },
      ],
    },
    {
      title: t('nav.system'),
      items: [
        { href: '/groups', icon: faLayerGroup, label: t('nav.group_management'), permission: 'users:admin' },
        { href: '/users', icon: faUsers, label: t('nav.user_management'), permission: 'users:admin' },
        { href: '/system', icon: faCog, label: t('nav.system_settings'), permission: 'system:read' },
      ],
    },
  ]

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
          aria-label={t('nav.open_nav')}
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
              aria-label={t('nav.close_nav')}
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
              aria-label={isCollapsed ? t('nav.expand_nav') : t('nav.collapse_nav')}
            >
              <FontAwesomeIcon icon={faBars} className="text-sm" />
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto py-2" role="navigation" aria-label="主導航">
          {menuGroups.map((group) => {
            const visibleItems = group.items.filter(item => {
              if (!item.permission) return true
              const [resource, action] = item.permission.split(':')
              return hasPermission(resource, action)
            })
            if (visibleItems.length === 0) return null
            return (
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
              {visibleItems.map((item) => (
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
            )
          })}
        </nav>

        {/* Bottom: User */}
        <div className={`mt-auto border-t ${isDark ? 'border-slate-700' : 'border-slate-200'}`}>
          {/* User Info & Logout */}
          {user && (
            <div className={`px-3 py-2`}>
              {!effectiveCollapsed ? (
                <div className="flex items-center justify-between">
                  <div className="min-w-0">
                    <div className={`text-sm font-medium truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                      {user.username}
                    </div>
                    <div className="flex flex-wrap gap-0.5">
                      {(user.groups && user.groups.length > 0) ? user.groups.map(g => (
                        <span key={g} className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded ${
                          g === 'Administrator'
                            ? 'bg-blue-500/15 text-blue-400'
                            : isDark
                              ? 'bg-slate-600 text-slate-300'
                              : 'bg-slate-200 text-slate-600'
                        }`}>
                          {g}
                        </span>
                      )) : (
                        <span className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded ${
                          isDark ? 'bg-slate-600 text-slate-300' : 'bg-slate-200 text-slate-600'
                        }`}>
                          {user.role || 'viewer'}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={logout}
                    className={`p-1.5 rounded transition-colors ${
                      isDark
                        ? 'text-slate-400 hover:bg-slate-700 hover:text-red-400'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-red-500'
                    }`}
                    title={t('nav.logout')}
                    aria-label={t('nav.logout')}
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
                  title={t('nav.logout')}
                  aria-label={t('nav.logout')}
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
