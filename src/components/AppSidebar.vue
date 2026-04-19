<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { useThemeStore } from '@/stores/theme'
import { useAuthStore } from '@/stores/auth'
import { useI18n } from 'vue-i18n'
import NetGuardiaLogo from '@/components/NetGuardiaLogo.vue'

const route = useRoute()
const themeStore = useThemeStore()
const authStore = useAuthStore()
const { t } = useI18n()

const isCollapsed = ref(false)
const isMobileOpen = ref(false)
const isMobile = ref(false)

interface MenuItem {
  href: string
  icon: string
  label: string
  permission?: string
}

interface MenuGroup {
  title: string
  items: MenuItem[]
}

const menuGroups = computed<MenuGroup[]>(() => [
  {
    title: t('nav.monitoring'),
    items: [
      { href: '/', icon: 'fa-solid fa-gauge-high', label: t('nav.overview'), permission: 'dashboard:read' },
      { href: '/statistics', icon: 'fa-solid fa-chart-bar', label: t('nav.statistics'), permission: 'statistics:read' },
      { href: '/map', icon: 'fa-solid fa-map-marked-alt', label: t('nav.map'), permission: 'traffic_map:read' },
      { href: '/drops', icon: 'fa-solid fa-triangle-exclamation', label: t('nav.drops'), permission: 'drops:read' },
    ],
  },
  {
    title: t('nav.security'),
    items: [
      { href: '/ai-detection', icon: 'fa-solid fa-robot', label: t('nav.ai_detection'), permission: 'ai_detection:read' },
      { href: '/access-control', icon: 'fa-solid fa-shield-halved', label: t('nav.access_control'), permission: 'access_control:read' },
      { href: '/geo-block', icon: 'fa-solid fa-globe', label: t('nav.geo_block'), permission: 'geo_block:read' },
      { href: '/dns-filter', icon: 'fa-solid fa-filter', label: t('nav.dns_filter'), permission: 'dns_filter:read' },
      { href: '/rate-limit', icon: 'fa-solid fa-gauge', label: t('nav.rate_limit'), permission: 'rate_limit:read' },
      { href: '/protocol-filter', icon: 'fa-solid fa-network-wired', label: t('nav.protocol_filter'), permission: 'protocol_filter:read' },
      { href: '/soar', icon: 'fa-solid fa-bolt', label: t('nav.soar'), permission: 'system:read' },
    ],
  },
  {
    title: t('nav.system'),
    items: [
      { href: '/report', icon: 'fa-solid fa-file-lines', label: t('nav.report'), permission: 'system:read' },
      { href: '/accounts', icon: 'fa-solid fa-users', label: t('nav.accounts'), permission: 'users:admin' },
      { href: '/api-keys', icon: 'fa-solid fa-key', label: t('nav.api_keys'), permission: 'system:read' },
      { href: '/audit-log', icon: 'fa-solid fa-clipboard-list', label: t('nav.audit_log'), permission: 'system:read' },
      { href: '/flow-trace', icon: 'fa-solid fa-stream', label: t('nav.flow_trace'), permission: 'system:read' },
      { href: '/logs', icon: 'fa-solid fa-file-code', label: t('nav.logs'), permission: 'system:read' },
      { href: '/system-status', icon: 'fa-solid fa-desktop', label: t('nav.system_status'), permission: 'dashboard:read' },
      { href: '/system', icon: 'fa-solid fa-gear', label: t('nav.system_settings'), permission: 'system:read' },
    ],
  },
])

const effectiveCollapsed = computed(() => isMobile.value ? false : isCollapsed.value)
const isDark = computed(() => themeStore.isDark)

function isActive(href: string): boolean {
  if (href === '/') return route.path === '/'
  if (href === '/system') return route.path === '/system'
  return route.path.startsWith(href)
}

function hasPermissionFor(item: MenuItem): boolean {
  if (!item.permission) return true
  const [resource, action] = item.permission.split(':')
  return authStore.hasPermission(resource, action)
}

function checkMobile() {
  isMobile.value = window.innerWidth < 768
}

onMounted(() => {
  checkMobile()
  window.addEventListener('resize', checkMobile)
})

onUnmounted(() => {
  window.removeEventListener('resize', checkMobile)
})

watch(() => route.path, () => {
  isMobileOpen.value = false
})

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && isMobileOpen.value) {
    isMobileOpen.value = false
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div :class="['flex min-h-screen', isDark ? 'bg-[#0B1120]' : 'bg-slate-100']">
    <!-- Mobile hamburger -->
    <button
      v-if="isMobile"
      @click="isMobileOpen = true"
      :class="[
        'fixed top-3 left-3 z-[60] p-2 rounded-md transition-colors',
        isDark
          ? 'bg-gray-900 text-slate-400 hover:text-white border border-slate-800'
          : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200',
      ]"
      :aria-label="t('nav.open_nav')"
    >
      <font-awesome-icon icon="fa-solid fa-bars" class="text-sm" />
    </button>

    <!-- Mobile overlay -->
    <Transition
      enter-active-class="transition-opacity duration-200"
      enter-from-class="opacity-0" enter-to-class="opacity-100"
      leave-active-class="transition-opacity duration-200"
      leave-from-class="opacity-100" leave-to-class="opacity-0"
    >
      <div
        v-if="isMobile && isMobileOpen"
        class="fixed inset-0 z-[55] bg-black/60 backdrop-blur-sm"
        @click="isMobileOpen = false"
      />
    </Transition>

    <!-- Sidebar -->
    <aside
      :class="[
        'fixed top-0 left-0 h-screen flex flex-col z-[60] overflow-hidden transition-all duration-200 ease-in-out',
        isDark ? 'bg-[#0d1525] border-r border-slate-800/60' : 'bg-white border-r border-slate-200',
        isMobile && !isMobileOpen ? '-translate-x-full' : 'translate-x-0',
      ]"
      :style="{ width: isMobile ? '240px' : (isCollapsed ? '64px' : '240px') }"
    >
      <!-- Header: Logo -->
      <div :class="['flex items-center px-3 h-14 flex-shrink-0 border-b', effectiveCollapsed ? 'justify-center' : 'justify-between', isDark ? 'border-slate-800/60' : 'border-slate-200']">
        <RouterLink v-if="!effectiveCollapsed" to="/" class="no-underline min-w-0 flex-1">
          <NetGuardiaLogo variant="full" size="sm" />
        </RouterLink>
        <button
          v-if="!isMobile"
          @click="isCollapsed = !isCollapsed"
          :class="['p-1.5 rounded-md flex-shrink-0', isDark ? 'text-slate-500 hover:text-slate-300 hover:bg-white/[0.05]' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100']"
          :title="isCollapsed ? t('nav.expand_nav') : t('nav.collapse_nav')"
        >
          <font-awesome-icon :icon="isCollapsed ? 'fa-solid fa-angles-right' : 'fa-solid fa-angles-left'" class="text-xs" />
        </button>
        <button
          v-if="isMobile && isMobileOpen"
          @click="isMobileOpen = false"
          :class="['p-1.5 rounded-md flex-shrink-0', isDark ? 'text-slate-500 hover:text-slate-300' : 'text-slate-400 hover:text-slate-600']"
        >
          <font-awesome-icon icon="fa-solid fa-xmark" class="text-sm" />
        </button>
      </div>

      <!-- Navigation -->
      <nav class="flex-1 overflow-y-auto py-3 px-2" role="navigation">
        <div v-for="group in menuGroups" :key="group.title" class="mb-3">
          <template v-if="group.items.filter(i => hasPermissionFor(i)).length > 0">
            <div
              v-if="!effectiveCollapsed"
              :class="['px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em]', isDark ? 'text-slate-600' : 'text-slate-400']"
            >
              {{ group.title }}
            </div>
            <div v-else class="h-px mx-2 my-1.5" :class="isDark ? 'bg-slate-800/80' : 'bg-slate-200'" />

            <template v-for="item in group.items" :key="item.href">
              <RouterLink
                v-if="hasPermissionFor(item)"
                :to="item.href"
                :class="[
                  'flex items-center rounded-md transition-all duration-150 no-underline mb-0.5 min-h-[44px]',
                  effectiveCollapsed ? 'px-2 py-2 justify-center' : 'px-2.5 py-2 gap-2.5',
                  isActive(item.href)
                    ? isDark
                      ? 'bg-blue-500/10 text-blue-400'
                      : 'bg-blue-50 text-blue-600'
                    : isDark
                      ? 'text-slate-500 hover:text-slate-300 hover:bg-white/[0.03]'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100',
                ]"
                :title="effectiveCollapsed ? item.label : undefined"
              >
                <div class="flex items-center justify-center w-5 h-5 flex-shrink-0">
                  <font-awesome-icon :icon="item.icon" :class="['text-[11px]', isActive(item.href) ? '' : 'opacity-60']" />
                </div>
                <span v-if="!effectiveCollapsed" class="text-[13px] font-medium whitespace-nowrap overflow-hidden">
                  {{ item.label }}
                </span>
                <!-- Active indicator dot -->
                <div v-if="isActive(item.href) && !effectiveCollapsed" class="ml-auto w-1.5 h-1.5 rounded-full bg-blue-400" />
              </RouterLink>
            </template>
          </template>
        </div>
      </nav>

      <!-- Bottom: User -->
      <div :class="['flex-shrink-0 border-t', isDark ? 'border-slate-800/60' : 'border-slate-200']">
        <div v-if="authStore.user" class="px-3 py-2.5">
          <template v-if="!effectiveCollapsed">
            <div class="flex items-center justify-between">
              <div class="min-w-0">
                <div :class="['text-sm font-medium truncate', isDark ? 'text-slate-300' : 'text-slate-800']">
                  {{ authStore.user.username }}
                </div>
                <div class="flex flex-wrap gap-0.5 mt-0.5">
                  <span
                    v-for="g in (authStore.user.groups?.length ? authStore.user.groups : [authStore.user.role || 'viewer'])"
                    :key="g"
                    :class="[
                      'inline-block text-[10px] font-medium px-1.5 py-0.5 rounded',
                      g === 'Administrator'
                        ? 'bg-blue-500/10 text-blue-400'
                        : isDark ? 'bg-slate-800 text-slate-500' : 'bg-slate-200 text-slate-600',
                    ]"
                  >
                    {{ g }}
                  </span>
                </div>
              </div>
              <button
                @click="authStore.logout()"
                :class="['p-1.5 rounded-md transition-colors', isDark ? 'text-slate-600 hover:text-red-400 hover:bg-red-500/10' : 'text-slate-400 hover:text-red-500 hover:bg-red-50']"
                :title="t('nav.logout')"
              >
                <font-awesome-icon icon="fa-solid fa-right-from-bracket" class="text-xs" />
              </button>
            </div>
          </template>
          <template v-else>
            <button
              @click="authStore.logout()"
              :class="['w-full p-2 rounded-md flex items-center justify-center transition-colors', isDark ? 'text-slate-600 hover:text-red-400 hover:bg-red-500/10' : 'text-slate-400 hover:text-red-500 hover:bg-red-50']"
              :title="t('nav.logout')"
            >
              <font-awesome-icon icon="fa-solid fa-right-from-bracket" class="text-xs" />
            </button>
          </template>
        </div>
      </div>
    </aside>

    <!-- Main content -->
    <main :class="['flex-1 flex flex-col transition-all duration-200', isMobile ? 'ml-0' : (isCollapsed ? 'ml-16' : 'ml-60')]" role="main">
      <section class="flex-1 p-5">
        <div class="max-w-full mx-auto">
          <slot />
        </div>
      </section>
    </main>
  </div>
</template>
