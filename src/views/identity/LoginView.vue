<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useThemeStore } from '@/stores/theme'
import { urls } from '@/config'
import NetGuardiaLogo from '@/components/NetGuardiaLogo.vue'

const { t } = useI18n()
const router = useRouter()
const authStore = useAuthStore()
const themeStore = useThemeStore()
const isDark = computed(() => themeStore.isDark)

const username = ref('')
const password = ref('')
const error = ref('')
const isSubmitting = ref(false)
const lockoutSeconds = ref(0)
const showPassword = ref(false)

let lockoutTimer: ReturnType<typeof setInterval> | null = null

onMounted(async () => {
  try {
    const r = await fetch(urls.setup.status)
    const data = await r.json()
    if (!data.setup_complete) router.replace('/setup')
  } catch {}
})

watch(
  () => ({ auth: authStore.isAuthenticated, loading: authStore.isLoading }),
  ({ auth, loading }) => {
    if (!loading && auth) router.replace('/')
  },
  { immediate: true }
)

watch(lockoutSeconds, (val) => {
  if (lockoutTimer) { clearInterval(lockoutTimer); lockoutTimer = null }
  if (val <= 0) return
  lockoutTimer = setInterval(() => {
    lockoutSeconds.value--
    if (lockoutSeconds.value <= 0) {
      error.value = ''
      if (lockoutTimer) { clearInterval(lockoutTimer); lockoutTimer = null }
    }
  }, 1000)
})

onUnmounted(() => { if (lockoutTimer) clearInterval(lockoutTimer) })

async function handleLogin() {
  if (isSubmitting.value || lockoutSeconds.value > 0) return
  error.value = ''
  isSubmitting.value = true

  const result = await authStore.login(username.value, password.value)

  if (result.success) {
    await nextTick()
    router.replace('/')
  } else {
    if (result.retryAfterSecs) {
      lockoutSeconds.value = result.retryAfterSecs
      error.value = t('login.lockout_msg', { seconds: result.retryAfterSecs })
    } else {
      error.value = result.error || t('login.login_failed')
    }
  }
  isSubmitting.value = false
}
</script>

<template>
  <!-- Loading -->
  <div v-if="authStore.isLoading" :class="['min-h-screen flex items-center justify-center', isDark ? 'bg-[#0B1120]' : 'bg-slate-50']">
    <div class="ng-skeleton w-8 h-8 rounded-full" />
  </div>

  <!-- Login -->
  <div v-else :class="['min-h-screen flex items-center justify-center px-4 relative overflow-hidden', isDark ? 'bg-[#0B1120]' : 'bg-slate-50']">
    <!-- Background: subtle grid -->
    <div
      class="absolute inset-0"
      :style="{
        opacity: isDark ? 0.03 : 0.06,
        backgroundImage: `linear-gradient(${isDark ? 'rgba(59,130,246,0.3)' : 'rgba(148,163,184,0.3)'} 1px, transparent 1px), linear-gradient(90deg, ${isDark ? 'rgba(59,130,246,0.3)' : 'rgba(148,163,184,0.3)'} 1px, transparent 1px)`,
        backgroundSize: '60px 60px',
      }"
    />
    <!-- Background: radial glow -->
    <div :class="['absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[500px] rounded-full blur-[100px] pointer-events-none', isDark ? 'bg-blue-500/[0.03]' : 'bg-blue-500/[0.05]']" />

    <div class="w-full max-w-[380px] relative z-10 animate-fade-in">
      <!-- Logo -->
      <div class="flex flex-col items-center mb-10">
        <NetGuardiaLogo variant="icon" size="lg" />
        <h1 :class="['text-[28px] font-bold tracking-tight mt-4', isDark ? 'text-white' : 'text-slate-900']">NetGuardia</h1>
        <p :class="['text-sm mt-1 tracking-wide', isDark ? 'text-slate-500' : 'text-slate-400']">{{ t('login.subtitle') }}</p>
      </div>

      <!-- Form Card -->
      <div :class="['ng-card p-7 shadow-2xl rounded-xl', isDark ? '!bg-[#111827] !border-slate-800/60 shadow-black/30' : 'shadow-slate-200/60']">
        <h2 :class="['text-[15px] font-semibold mb-5', isDark ? 'text-slate-200' : 'text-slate-800']">{{ t('login.sign_in') }}</h2>

        <form class="space-y-4" @submit.prevent="handleLogin">
          <div>
            <label for="username" :class="['block text-xs font-medium mb-1.5 tracking-wide', isDark ? 'text-slate-500' : 'text-slate-400']">
              {{ t('login.username') }}
            </label>
            <input
              id="username" v-model="username" type="text"
              class="ng-input pl-3"
              :placeholder="t('login.username_placeholder')"
              required autofocus autocomplete="username"
            />
          </div>

          <div>
            <label for="password" :class="['block text-xs font-medium mb-1.5 tracking-wide', isDark ? 'text-slate-500' : 'text-slate-400']">
              {{ t('login.password') }}
            </label>
            <div class="relative">
              <input
                id="password" v-model="password"
                :type="showPassword ? 'text' : 'password'"
                class="ng-input pl-3 !pr-10"
                :placeholder="t('login.password_placeholder')"
                required autocomplete="current-password"
              />
              <button
                type="button" @click="showPassword = !showPassword"
                :class="['absolute right-3 top-1/2 -translate-y-1/2 transition-colors', isDark ? 'text-slate-600 hover:text-slate-400' : 'text-slate-400 hover:text-slate-600']"
              >
                <font-awesome-icon :icon="showPassword ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye'" class="text-xs" />
              </button>
            </div>
          </div>

          <!-- Error -->
          <div v-if="error" class="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-red-500/10 border border-red-500/20">
            <font-awesome-icon icon="fa-solid fa-circle-exclamation" class="text-red-400 text-xs mt-0.5 flex-shrink-0" />
            <div>
              <p :class="['text-sm', isDark ? 'text-red-300' : 'text-red-600']">{{ error }}</p>
              <p v-if="lockoutSeconds > 0" :class="['text-xs mt-0.5', isDark ? 'text-red-400/60' : 'text-red-500/60']">
                {{ t('login.retry_in', { seconds: lockoutSeconds }) }}
              </p>
            </div>
          </div>

          <!-- Submit -->
          <button type="submit" :disabled="isSubmitting || lockoutSeconds > 0" class="ng-btn ng-btn-primary w-full !py-2.5">
            <svg v-if="isSubmitting" class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            {{ isSubmitting ? t('login.submitting') : lockoutSeconds > 0 ? t('login.locked', { seconds: lockoutSeconds }) : t('login.sign_in') }}
          </button>
        </form>
      </div>

      <!-- Footer -->
      <p :class="['text-center text-xs mt-8 tracking-wide', isDark ? 'text-slate-700' : 'text-slate-400']">{{ t('login.footer') }}</p>
    </div>
  </div>
</template>
