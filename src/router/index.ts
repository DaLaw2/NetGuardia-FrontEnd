import { createRouter, createWebHistory } from 'vue-router'
import { getStoredToken } from '@/stores/auth'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    // Overview (merged Home + Dashboard)
    { path: '/', name: 'overview', component: () => import('@/views/OverviewView.vue') },

    // Monitoring
    { path: '/statistics', name: 'statistics', component: () => import('@/views/StatisticsView.vue') },
    { path: '/map', name: 'map', component: () => import('@/views/MapView.vue') },
    { path: '/drops', name: 'drops', component: () => import('@/views/DropsView.vue') },

    // Security
    { path: '/ai-detection', name: 'ai-detection', component: () => import('@/views/AiDetectionView.vue') },
    { path: '/access-control', name: 'access-control', component: () => import('@/views/AccessControlView.vue') },
    { path: '/geo-block', name: 'geo-block', component: () => import('@/views/GeoBlockView.vue') },
    { path: '/dns-filter', name: 'dns-filter', component: () => import('@/views/DnsFilterView.vue') },
    { path: '/rate-limit', name: 'rate-limit', component: () => import('@/views/RateLimitView.vue') },
    { path: '/protocol-filter', name: 'protocol-filter', component: () => import('@/views/ProtocolFilterView.vue') },
    { path: '/soar', name: 'soar', component: () => import('@/views/SoarView.vue') },
    { path: '/fusion/explain/:src_ip', name: 'fusion-explain', component: () => import('@/views/FusionExplainView.vue') },

    // System
    { path: '/flow-trace', name: 'flow-trace', component: () => import('@/views/FlowTraceView.vue') },
    { path: '/report', name: 'report', component: () => import('@/views/ReportView.vue') },
    { path: '/notifications', redirect: '/system' },
    { path: '/accounts', name: 'accounts', component: () => import('@/views/AccountsView.vue') },
    { path: '/api-keys', name: 'api-keys', component: () => import('@/views/ApiKeysView.vue') },
    { path: '/audit-log', name: 'audit-log', component: () => import('@/views/AuditLogView.vue') },
    { path: '/logs', name: 'logs', component: () => import('@/views/LogsView.vue') },
    { path: '/system-status', name: 'system-status', component: () => import('@/views/SystemStatusView.vue') },
    { path: '/system', name: 'system', component: () => import('@/views/SystemView.vue') },

    // Public
    { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue') },
    { path: '/setup', name: 'setup', component: () => import('@/views/SetupView.vue') },

    // Legacy redirects
    { path: '/dashboard', redirect: '/' },
    { path: '/traffic-map', redirect: '/map' },
    { path: '/attack-map', redirect: '/map' },
    { path: '/system-health', redirect: '/system-status' },
    { path: '/system-info', redirect: '/system-status' },
    { path: '/users', redirect: '/accounts' },
    { path: '/groups', redirect: '/accounts' },

    // 404
    { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFoundView.vue') },
  ],
})

const PUBLIC_ROUTES = ['login', 'setup']

router.beforeEach((to) => {
  const isAuthenticated = !!getStoredToken()
  const isPublic = PUBLIC_ROUTES.includes(to.name as string)

  if (!isAuthenticated && !isPublic) {
    return { name: 'login' }
  }

  if (isAuthenticated && to.name === 'login') {
    return { name: 'overview' }
  }
})

export default router
