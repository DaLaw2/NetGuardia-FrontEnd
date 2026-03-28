import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: () => import('@/views/HomeView.vue') },
    { path: '/dashboard', name: 'dashboard', component: () => import('@/views/DashboardView.vue') },
    { path: '/statistics', name: 'statistics', component: () => import('@/views/StatisticsView.vue') },
    { path: '/traffic-map', name: 'traffic-map', component: () => import('@/views/TrafficMapView.vue') },
    { path: '/attack-map', name: 'attack-map', component: () => import('@/views/AttackMapView.vue') },
    { path: '/drops', name: 'drops', component: () => import('@/views/DropsView.vue') },
    { path: '/ai-detection', name: 'ai-detection', component: () => import('@/views/AiDetectionView.vue') },
    { path: '/access-control', name: 'access-control', component: () => import('@/views/AccessControlView.vue') },
    { path: '/geo-block', name: 'geo-block', component: () => import('@/views/GeoBlockView.vue') },
    { path: '/dns-filter', name: 'dns-filter', component: () => import('@/views/DnsFilterView.vue') },
    { path: '/rate-limit', name: 'rate-limit', component: () => import('@/views/RateLimitView.vue') },
    { path: '/protocol-filter', name: 'protocol-filter', component: () => import('@/views/ProtocolFilterView.vue') },
    { path: '/soar', name: 'soar', component: () => import('@/views/SoarView.vue') },
    { path: '/system', name: 'system', component: () => import('@/views/SystemView.vue') },
    { path: '/system-health', name: 'system-health', component: () => import('@/views/SystemHealthView.vue') },
    { path: '/system-info', name: 'system-info', component: () => import('@/views/SystemInfoView.vue') },
    { path: '/users', name: 'users', component: () => import('@/views/UsersView.vue') },
    { path: '/groups', name: 'groups', component: () => import('@/views/GroupsView.vue') },
    { path: '/notifications', name: 'notifications', component: () => import('@/views/NotificationsView.vue') },
    { path: '/report', name: 'report', component: () => import('@/views/ReportView.vue') },
{ path: '/login', name: 'login', component: () => import('@/views/LoginView.vue') },
    { path: '/setup', name: 'setup', component: () => import('@/views/SetupView.vue') },
    { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFoundView.vue') },
  ],
})

export default router
