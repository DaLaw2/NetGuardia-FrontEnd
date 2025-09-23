import type { AppProps } from 'next/app'
import { ErrorBoundary } from 'react-error-boundary'
import { WebSocketProvider } from '../providers/WebSocketProvider'
import { ThemeProvider } from '../providers/ThemeProvider'
import { AccessControlProvider } from '../providers/AccessControlProvider'
import { HashRouterProvider } from '../providers/HashRouterProvider'
import { HashRouter } from '../components/HashRouter'
import ErrorDialog from '../components/ErrorDialog'
import Layout from '../components/Layout'
import '../styles/globals.css'

export default function App({ Component, pageProps }: AppProps) {
  return (
    <ErrorBoundary FallbackComponent={ErrorDialog}>
      <ThemeProvider>
        <WebSocketProvider>
          <AccessControlProvider>
            <HashRouterProvider>
              <HashRouter />
            </HashRouterProvider>
          </AccessControlProvider>
        </WebSocketProvider>
      </ThemeProvider>
    </ErrorBoundary>
  )
}