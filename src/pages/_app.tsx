import '../i18n'
import type { AppProps } from 'next/app'
import { useRouter } from 'next/router'
import { ErrorBoundary } from 'react-error-boundary'
import { ThemeProvider } from '../providers/ThemeProvider'
import { AuthProvider, useAuth } from '../providers/AuthProvider'
import { WebSocketProvider } from '../providers/WebSocketProvider'
import { AccessControlProvider } from '../providers/AccessControlProvider'
import { ToastProvider } from '../providers/ToastProvider'
import ErrorDialog from '../components/ErrorDialog'
import '../styles/globals.css'
import { useEffect } from 'react'

const PUBLIC_ROUTES = ['/login']

const ROUTE_PERMISSIONS: Record<string, string> = {
  '/': 'dashboard:read',
  '/dashboard': 'dashboard:read',
  '/statistics': 'statistics:read',
  '/traffic-map': 'traffic_map:read',
  '/drops': 'drops:read',
  '/ai-detection': 'ai_detection:read',
  '/access-control': 'access_control:read',
  '/geo-block': 'geo_block:read',
  '/dns-filter': 'dns_filter:read',
  '/rate-limit': 'rate_limit:read',
  '/protocol-filter': 'protocol_filter:read',
  '/system': 'system:read',
  '/users': 'users:admin',
  '/groups': 'users:admin',
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, hasPermission, permissions, logout } = useAuth()
  const router = useRouter()

  const isPublicRoute = PUBLIC_ROUTES.includes(router.pathname)

  useEffect(() => {
    if (!isLoading && !isAuthenticated && !isPublicRoute) {
      router.replace('/login')
    }
  }, [isAuthenticated, isLoading, isPublicRoute, router])

  // Check route-level permission
  useEffect(() => {
    if (isLoading || !isAuthenticated || isPublicRoute) return

    const requiredPermission = ROUTE_PERMISSIONS[router.pathname]
    if (!requiredPermission) return

    const [resource, action] = requiredPermission.split(':')
    if (!hasPermission(resource, action)) {
      // Find first permitted route
      const firstPermitted = Object.entries(ROUTE_PERMISSIONS).find(([, perm]) => {
        const [r, a] = perm.split(':')
        return hasPermission(r, a)
      })
      router.replace(firstPermitted ? firstPermitted[0] : '/login')
    }
  }, [isLoading, isAuthenticated, isPublicRoute, router.pathname, hasPermission, permissions, router])

  // Listen for auth:expired events from connectionUtils
  useEffect(() => {
    const handleExpired = () => {
      logout()
    }
    window.addEventListener('auth:expired', handleExpired)
    return () => window.removeEventListener('auth:expired', handleExpired)
  }, [logout])

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 dark:bg-slate-900">
        <div className="text-slate-500 dark:text-slate-400">Loading...</div>
      </div>
    )
  }

  if (!isAuthenticated && !isPublicRoute) {
    return null
  }

  // Only mount WS and AccessControl providers when authenticated
  if (isAuthenticated) {
    return (
      <WebSocketProvider>
        <AccessControlProvider>
          {children}
        </AccessControlProvider>
      </WebSocketProvider>
    )
  }

  return <>{children}</>
}

export default function App({ Component, pageProps }: AppProps) {
  return (
    <ErrorBoundary FallbackComponent={ErrorDialog}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <AuthGate>
              <Component {...pageProps} />
            </AuthGate>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  )
}
