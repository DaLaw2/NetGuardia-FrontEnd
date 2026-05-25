<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useThemeStore } from '@/stores/theme'
import { useAuthStore } from '@/stores/auth'
import { useWebSocketStore } from '@/stores/websocket'
import { useAccessControlStore } from '@/stores/accessControl'
import ToastContainer from '@/components/ToastContainer.vue'
import AppSidebar from '@/components/AppSidebar.vue'

const router = useRouter()
const themeStore = useThemeStore()
const authStore = useAuthStore()
const wsStore = useWebSocketStore()
const accessControlStore = useAccessControlStore()

const PUBLIC_ROUTES = ['/login', '/setup']

const ROUTE_PERMISSIONS: Record<string, string> = {
  '/': 'dashboard:read',
  '/statistics': 'statistics:read',
  '/map': 'traffic_map:read',
  '/drops': 'drops:read',
  '/ai-detection': 'ai_detection:read',
  '/access-control': 'access_control:read',
  '/geo-block': 'geo_block:read',
  '/dns-filter': 'dns_filter:read',
  '/protocol-filter': 'protocol_filter:read',
  '/soar': 'system:read',
  '/system': 'system:read',
  '/accounts': 'users:admin',
  '/report': 'system:read',
}

let acCleanupTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  themeStore.init()
  authStore.init()
})

onUnmounted(() => {
  themeStore.cleanup()
  authStore.cleanup()
  wsStore.cleanup()
  if (acCleanupTimer) clearInterval(acCleanupTimer)
})

watch(() => authStore.isAuthenticated, (authenticated) => {
  if (authenticated) {
    wsStore.init()
    acCleanupTimer = accessControlStore.init()
  } else {
    wsStore.cleanup()
    if (acCleanupTimer) {
      clearInterval(acCleanupTimer)
      acCleanupTimer = null
    }
  }
}, { immediate: true })

watch(
  [() => authStore.isAuthenticated, () => authStore.isLoading, () => router.currentRoute.value.path],
  ([authenticated, loading, path]) => {
    if (loading) return
    const isPublic = PUBLIC_ROUTES.includes(path)
    if (!authenticated && !isPublic) {
      router.replace('/login')
      return
    }
    if (authenticated && !isPublic) {
      const required = ROUTE_PERMISSIONS[path]
      if (required) {
        const [resource, action] = required.split(':')
        if (!authStore.hasPermission(resource, action)) {
          const firstPermitted = Object.entries(ROUTE_PERMISSIONS).find(([, perm]) => {
            const [r, a] = perm.split(':')
            return authStore.hasPermission(r, a)
          })
          router.replace(firstPermitted ? firstPermitted[0] : '/login')
        }
      }
    }
  },
  { immediate: true }
)

const isPublicRoute = () => PUBLIC_ROUTES.includes(router.currentRoute.value.path)

const routeLoading = ref(false)
let loadingTimer: ReturnType<typeof setTimeout> | null = null

router.beforeEach(() => {
  loadingTimer = setTimeout(() => { routeLoading.value = true }, 150)
})
router.afterEach(() => {
  if (loadingTimer) { clearTimeout(loadingTimer); loadingTimer = null }
  routeLoading.value = false
})
router.onError(() => {
  if (loadingTimer) { clearTimeout(loadingTimer); loadingTimer = null }
  routeLoading.value = false
})
</script>

<template>
  <!-- Loading state -->
  <div v-if="authStore.isLoading" class="min-h-screen flex flex-col items-center justify-center bg-slate-100 dark:bg-[#0B1120]">
    <div class="flex items-center gap-3">
      <svg class="animate-spin h-5 w-5 text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
      </svg>
      <span class="text-sm text-slate-500 dark:text-slate-400 font-medium tracking-wide">NetGuardia</span>
    </div>
  </div>

  <!-- Authenticated layout with sidebar -->
  <template v-else-if="authStore.isAuthenticated && !isPublicRoute()">
    <AppSidebar>
      <RouterView v-slot="{ Component }">
        <KeepAlive :include="['OverviewView', 'StatisticsView']">
          <component :is="Component" />
        </KeepAlive>
      </RouterView>
    </AppSidebar>
  </template>

  <!-- Public pages (login, setup) — no sidebar -->
  <template v-else>
    <RouterView />
  </template>

  <!-- Global toast container -->
  <ToastContainer />
</template>
