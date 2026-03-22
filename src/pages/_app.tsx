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

function AuthGate({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth()
  const router = useRouter()

  const isPublicRoute = PUBLIC_ROUTES.includes(router.pathname)

  useEffect(() => {
    if (!isLoading && !isAuthenticated && !isPublicRoute) {
      router.replace('/login')
    }
  }, [isAuthenticated, isLoading, isPublicRoute, router])

  // Listen for auth:expired events from connectionUtils
  useEffect(() => {
    const handleExpired = () => {
      router.replace('/login')
    }
    window.addEventListener('auth:expired', handleExpired)
    return () => window.removeEventListener('auth:expired', handleExpired)
  }, [router])

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <div className="text-slate-400">Loading...</div>
      </div>
    )
  }

  if (!isAuthenticated && !isPublicRoute) {
    return null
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
              <WebSocketProvider>
                <AccessControlProvider>
                  <Component {...pageProps} />
                </AccessControlProvider>
              </WebSocketProvider>
            </AuthGate>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  )
}
