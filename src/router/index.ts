import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'overview', component: () => import('@/views/monitoring/OverviewView.vue') },

    { path: '/statistics', name: 'statistics', component: () => import('@/views/monitoring/StatisticsView.vue') },
    { path: '/map', name: 'map', component: () => import('@/views/monitoring/MapView.vue') },
    { path: '/drops', name: 'drops', component: () => import('@/views/monitoring/DropsView.vue') },

    { path: '/ai-detection', name: 'ai-detection', component: () => import('@/views/detection/AiDetectionView.vue') },
    { path: '/access-control', name: 'access-control', component: () => import('@/views/policy/AccessControlView.vue') },
    { path: '/geo-block', name: 'geo-block', component: () => import('@/views/policy/GeoBlockView.vue') },
    { path: '/dns-filter', name: 'dns-filter', component: () => import('@/views/policy/DnsFilterView.vue') },
    { path: '/protocol-filter', name: 'protocol-filter', component: () => import('@/views/policy/ProtocolFilterView.vue') },
    { path: '/rate-limit', name: 'rate-limit', component: () => import('@/views/policy/RateLimitView.vue') },
    { path: '/soar', name: 'soar', component: () => import('@/views/policy/SoarView.vue') },
    { path: '/fusion/explain/:src_ip', name: 'fusion-explain', component: () => import('@/views/detection/FusionExplainView.vue') },

    { path: '/report', name: 'report', component: () => import('@/views/system/ReportView.vue') },
    { path: '/system', name: 'system', component: () => import('@/views/system/SystemView.vue') },
    { path: '/system-health', name: 'system-health', component: () => import('@/views/monitoring/SystemHealthInfoView.vue') },
    { path: '/flow-trace', name: 'flow-trace', component: () => import('@/views/monitoring/FlowTraceView.vue') },
    { path: '/accounts', name: 'accounts', component: () => import('@/views/identity/AccountsView.vue') },
    { path: '/api-keys', name: 'api-keys', component: () => import('@/views/identity/ApiKeysView.vue') },
    { path: '/audit-log', name: 'audit-log', component: () => import('@/views/system/AuditLogView.vue') },
    { path: '/logs', name: 'logs', component: () => import('@/views/system/LogsView.vue') },

    { path: '/login', name: 'login', component: () => import('@/views/identity/LoginView.vue') },
    { path: '/setup', name: 'setup', component: () => import('@/views/identity/SetupView.vue') },

    { path: '/dashboard', redirect: '/' },
    { path: '/traffic-map', redirect: '/map' },
    { path: '/attack-map', redirect: '/map' },
    { path: '/system-info', redirect: '/system-health' },
    { path: '/system-status', redirect: '/system-health' },
    { path: '/notifications', redirect: '/system' },
    { path: '/users', redirect: '/accounts' },
    { path: '/groups', redirect: '/accounts' },

    { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFoundView.vue') },
  ],
})

export default router
