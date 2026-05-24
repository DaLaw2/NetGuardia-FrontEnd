<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { urls } from '@/config'
import { useThemeStore } from '@/stores/theme'

const { t, locale } = useI18n()
const themeStore = useThemeStore()
const router = useRouter()

interface NetworkInterface {
  name: string
  is_loopback: boolean
}

type Step = 'preferences' | 'interface' | 'password' | 'notifications'
const STEPS: Step[] = ['preferences', 'interface', 'password', 'notifications']

const LANGUAGES = [
  { code: 'zh-TW', label: '繁中' },
  { code: 'zh-CN', label: '简中' },
  { code: 'en', label: 'EN' },
  { code: 'ja', label: '日本語' },
] as const

function setLanguage(code: string) {
  locale.value = code
  localStorage.setItem('netguardia_language', code)
}

function setTheme(theme: 'light' | 'dark' | 'system') {
  themeStore.setTheme(theme)
}

const checking = ref(true)

onMounted(async () => {
  try {
    const r = await fetch(urls.setup.status)
    const data = await r.json()
    if (data.setup_complete) {
      router.replace('/login')
    } else {
      checking.value = false
    }
  } catch {
    checking.value = false
  }
  loadingInterfaces.value = true
  try {
    const r = await fetch(urls.setup.interfaces)
    const data = await r.json()
    const ifaces = (data.interfaces || []).filter((i: NetworkInterface) => !i.is_loopback)
    interfaces.value = ifaces
    if (ifaces.length === 1) {
      ingressInterface.value = ifaces[0].name
      egressInterface.value = ifaces[0].name
    }
  } catch {}
  loadingInterfaces.value = false
})

const step = ref<Step>('preferences')
const error = ref('')
const isSubmitting = ref(false)
const setupToken = ref('')

const interfaces = ref<NetworkInterface[]>([])
const ingressInterface = ref('')
const egressInterface = ref('')
const loadingInterfaces = ref(true)

const adminPassword = ref('')
const confirmPassword = ref('')

const telegramToken = ref('')
const telegramChatId = ref('')
const smtpHost = ref('')
const smtpPort = ref('')
const smtpUsername = ref('')
const smtpPassword = ref('')
const smtpRecipient = ref('')

const completed = ref(false)
const progress = ref(0)
const statusText = ref('')

const currentStepIndex = computed(() => STEPS.indexOf(step.value))

function goNext() {
  error.value = ''
  if (step.value === 'preferences') {
    if (!setupToken.value.trim()) { error.value = t('setup.token_required'); return }
    step.value = 'interface'
  } else if (step.value === 'interface') {
    if (!ingressInterface.value || !egressInterface.value) { error.value = t('setup.select_both_interfaces'); return }
    if (ingressInterface.value === egressInterface.value) { error.value = t('setup.same_interface'); return }
    step.value = 'password'
  } else if (step.value === 'password') {
    const pw = adminPassword.value
    if (pw.length < 8) { error.value = t('setup.password_min'); return }
    const hasLetter = /[a-zA-Z]/.test(pw)
    const hasDigit = /\d/.test(pw)
    const hasSymbol = /[^a-zA-Z0-9]/.test(pw)
    if (!hasLetter || !hasDigit || !hasSymbol) { error.value = t('setup.password_complexity'); return }
    if (pw !== confirmPassword.value) { error.value = t('setup.password_mismatch'); return }
    step.value = 'notifications'
  }
}

function goBack() {
  error.value = ''
  if (step.value === 'interface') step.value = 'preferences'
  else if (step.value === 'password') step.value = 'interface'
  else if (step.value === 'notifications') step.value = 'password'
}

async function handleComplete() {
  error.value = ''
  isSubmitting.value = true

  const payload: Record<string, any> = {
    ingress_interface: ingressInterface.value,
    egress_interface: egressInterface.value,
    admin_password: adminPassword.value,
  }
  if (telegramToken.value && telegramChatId.value) {
    payload.telegram_bot_token = telegramToken.value
    payload.telegram_chat_id = telegramChatId.value
  }
  if (smtpHost.value) {
    payload.smtp_host = smtpHost.value
    if (smtpPort.value) payload.smtp_port = parseInt(smtpPort.value)
    if (smtpUsername.value) payload.smtp_username = smtpUsername.value
    if (smtpPassword.value) payload.smtp_password = smtpPassword.value
    if (smtpRecipient.value) payload.smtp_recipient = smtpRecipient.value
  }
  try {
    const resp = await fetch(urls.setup.complete, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Setup-Token': setupToken.value.trim(),
      },
      body: JSON.stringify(payload),
    })
    const data = await resp.json()
    if (!resp.ok) {
      error.value = data.error || t('setup.failed')
      isSubmitting.value = false
      return
    }
    completed.value = true
    isSubmitting.value = false
    pollUntilReady()
  } catch {
    error.value = t('setup.connection_error')
    isSubmitting.value = false
  }
}

function pollUntilReady() {
  const readyUrl = `${window.location.origin}/health/ready`
  const startTime = Date.now()

  const steps = [
    { sec: 0, pct: 5, text: t('setup.init_saving') },
    { sec: 2, pct: 15, text: t('setup.init_restarting') },
    { sec: 5, pct: 35, text: t('setup.init_ebpf') },
    { sec: 10, pct: 55, text: t('setup.init_ml') },
    { sec: 15, pct: 75, text: t('setup.init_services') },
    { sec: 25, pct: 90, text: t('setup.init_services') },
  ]

  function updateProgress() {
    const elapsed = (Date.now() - startTime) / 1000
    const currentStep = [...steps].reverse().find(s => elapsed >= s.sec)
    if (currentStep) {
      progress.value = currentStep.pct
      statusText.value = currentStep.text
    }
  }

  function tick() {
    updateProgress()
    fetch(readyUrl)
      .then(async r => {
        if (!r.ok) { scheduleNext(); return }
        try {
          const data = await r.json()
          if (data?.ready === true) {
            progress.value = 100
            statusText.value = t('setup.init_done')
            setTimeout(() => router.replace('/login'), 600)
            return
          }
        } catch {}
        scheduleNext()
      })
      .catch(() => scheduleNext())
  }

  function scheduleNext() {
    setTimeout(tick, 2000)
  }

  setTimeout(tick, 3000)
}

const isDark = computed(() => themeStore.isDark)
const inputClass = "ng-input"
const labelClass = computed(() => `block text-sm font-medium mb-1 ${isDark.value ? 'text-slate-300' : 'text-slate-600'}`)
</script>

<template>
  <!-- Checking state -->
  <div v-if="checking" :class="['min-h-screen flex items-center justify-center', isDark ? 'bg-slate-900' : 'bg-slate-50']">
    <div class="text-slate-400">{{ t('common.loading') }}</div>
  </div>

  <!-- Completed / Initializing -->
  <div v-else-if="completed" :class="['min-h-screen flex items-center justify-center px-4', isDark ? 'bg-slate-900' : 'bg-slate-50']">
    <div class="w-full max-w-md text-center">
      <div class="w-16 h-16 bg-blue-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
        <font-awesome-icon
          v-if="progress >= 100"
          icon="fa-solid fa-check"
          class="text-emerald-500 text-2xl"
        />
        <font-awesome-icon
          v-else
          icon="fa-solid fa-spinner"
          spin
          class="text-blue-500 text-2xl"
        />
      </div>
      <h1 class="text-2xl font-bold text-slate-100 mb-2">
        {{ progress >= 100 ? t('setup.complete_title') : t('setup.initializing') }}
      </h1>
      <p class="text-slate-400 mb-6 text-sm">{{ statusText }}</p>
      <!-- Progress bar -->
      <div class="w-full bg-slate-700 rounded-full h-2 overflow-hidden">
        <div
          class="h-full rounded-full transition-all duration-500 ease-out"
          :style="{
            width: `${progress}%`,
            backgroundColor: progress >= 100 ? '#10b981' : '#3b82f6',
          }"
        />
      </div>
      <p class="text-xs text-slate-500 mt-2">{{ progress }}%</p>
    </div>
  </div>

  <!-- Setup Wizard -->
  <div v-else :class="['min-h-screen flex items-center justify-center px-4', isDark ? 'bg-slate-900' : 'bg-slate-50']">
    <div class="w-full max-w-md">
      <!-- Header -->
      <div class="text-center mb-8">
        <font-awesome-icon icon="fa-solid fa-shield-halved" :class="['text-3xl mb-3', isDark ? 'text-slate-700' : 'text-slate-300']" />
        <h1 :class="['text-2xl font-bold tracking-tight', isDark ? 'text-slate-100' : 'text-slate-900']">NetGuardia</h1>
        <p class="text-sm text-slate-400 mt-1">{{ t('setup.subtitle') }}</p>
      </div>

      <!-- Progress -->
      <div class="flex items-center justify-center gap-2 mb-6">
        <div v-for="(s, i) in STEPS" :key="s" class="flex items-center gap-2">
          <div
            :class="[
              'w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium border',
              i < currentStepIndex ? 'bg-blue-500 border-blue-500 text-white' :
              i === currentStepIndex ? 'border-blue-500 text-blue-500' :
              isDark ? 'border-slate-600 text-slate-500' : 'border-slate-300 text-slate-400'
            ]"
          >
            <font-awesome-icon v-if="i < currentStepIndex" icon="fa-solid fa-check" />
            <template v-else>{{ i + 1 }}</template>
          </div>
          <div
            v-if="i < STEPS.length - 1"
            :class="['w-8 h-px', i < currentStepIndex ? 'bg-blue-500' : isDark ? 'bg-slate-600' : 'bg-slate-300']"
          />
        </div>
      </div>

      <!-- Card -->
      <div :class="['rounded-md border p-6', isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200']">
        <!-- Step 0: Preferences -->
        <template v-if="step === 'preferences'">
          <div class="flex items-center gap-2 mb-1">
            <font-awesome-icon icon="fa-solid fa-palette" class="text-blue-500 text-sm" />
            <h2 :class="['text-lg font-semibold', isDark ? 'text-slate-100' : 'text-slate-900']">{{ t('setup.step_preferences') }}</h2>
          </div>
          <p :class="['text-sm mb-6', isDark ? 'text-slate-400' : 'text-slate-500']">{{ t('setup.step_preferences_desc') }}</p>

          <!-- Language -->
          <div class="mb-5">
            <label class="block text-sm font-medium text-slate-300 mb-2">{{ t('settings.language') }}</label>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="lang in LANGUAGES"
                :key="lang.code"
                @click="setLanguage(lang.code)"
                :class="[
                  'px-4 py-2 text-sm font-medium rounded border transition-colors',
                  locale === lang.code
                    ? 'bg-blue-500 border-blue-500 text-white'
                    : 'border-slate-600 text-slate-300 hover:border-slate-500 hover:text-slate-100'
                ]"
              >
                {{ lang.label }}
              </button>
            </div>
          </div>

          <!-- Theme -->
          <div class="mb-5">
            <label class="block text-sm font-medium text-slate-300 mb-2">{{ t('settings.theme') }}</label>
            <div class="flex flex-wrap gap-2">
              <button
                @click="setTheme('light')"
                :class="[
                  'px-4 py-2 text-sm font-medium rounded border transition-colors inline-flex items-center gap-2',
                  themeStore.theme === 'light'
                    ? 'bg-blue-500 border-blue-500 text-white'
                    : 'border-slate-600 text-slate-300 hover:border-slate-500 hover:text-slate-100'
                ]"
              >
                <font-awesome-icon icon="fa-solid fa-sun" class="text-xs" />
                {{ t('settings.theme_light') }}
              </button>
              <button
                @click="setTheme('dark')"
                :class="[
                  'px-4 py-2 text-sm font-medium rounded border transition-colors inline-flex items-center gap-2',
                  themeStore.theme === 'dark'
                    ? 'bg-blue-500 border-blue-500 text-white'
                    : 'border-slate-600 text-slate-300 hover:border-slate-500 hover:text-slate-100'
                ]"
              >
                <font-awesome-icon icon="fa-solid fa-moon" class="text-xs" />
                {{ t('settings.theme_dark') }}
              </button>
              <button
                @click="setTheme('system')"
                :class="[
                  'px-4 py-2 text-sm font-medium rounded border transition-colors inline-flex items-center gap-2',
                  themeStore.theme === 'system'
                    ? 'bg-blue-500 border-blue-500 text-white'
                    : 'border-slate-600 text-slate-300 hover:border-slate-500 hover:text-slate-100'
                ]"
              >
                <font-awesome-icon icon="fa-solid fa-desktop" class="text-xs" />
                {{ t('settings.theme_system') }}
              </button>
            </div>
          </div>

          <div>
            <label for="setupToken" class="block text-sm font-medium text-slate-300 mb-2">{{ t('setup.token_label') }}</label>
            <input
              id="setupToken"
              v-model="setupToken"
              type="password"
              :class="inputClass"
              :placeholder="t('setup.token_placeholder')"
              autocomplete="off"
            />
          </div>
        </template>

        <!-- Step 1: Interfaces -->
        <template v-if="step === 'interface'">
          <div class="flex items-center gap-2 mb-1">
            <font-awesome-icon icon="fa-solid fa-network-wired" class="text-blue-500 text-sm" />
            <h2 :class="['text-lg font-semibold', isDark ? 'text-slate-100' : 'text-slate-900']">{{ t('setup.step_interface') }}</h2>
          </div>
          <p :class="['text-sm mb-6', isDark ? 'text-slate-400' : 'text-slate-500']">{{ t('setup.step_interface_desc') }}</p>

          <div v-if="loadingInterfaces" class="text-center py-8 text-slate-400">
            <font-awesome-icon icon="fa-solid fa-spinner" spin class="mr-2" />
            {{ t('setup.loading_interfaces') }}
          </div>
          <p v-else-if="interfaces.length === 0" class="text-sm text-red-400 py-4">{{ t('setup.no_interfaces') }}</p>
          <div v-else class="space-y-5">
            <div>
              <label :class="labelClass">{{ t('setup.ingress_interface') }}</label>
              <p class="text-xs text-slate-500 mb-2">{{ t('setup.ingress_desc') }}</p>
              <div class="space-y-2">
                <label
                  v-for="iface in interfaces"
                  :key="`in-${iface.name}`"
                  :class="[
                    'flex items-center gap-3 p-3 rounded border cursor-pointer transition-colors',
                    ingressInterface === iface.name ? 'border-blue-500 bg-blue-500/10' : 'border-slate-600 hover:border-slate-500'
                  ]"
                >
                  <input type="radio" name="ingress" :value="iface.name" v-model="ingressInterface" class="sr-only" />
                  <div :class="['w-4 h-4 rounded-full border-2 flex items-center justify-center', ingressInterface === iface.name ? 'border-blue-500' : 'border-slate-500']">
                    <div v-if="ingressInterface === iface.name" class="w-2 h-2 rounded-full bg-blue-500" />
                  </div>
                  <span class="text-sm text-slate-100 font-mono">{{ iface.name }}</span>
                </label>
              </div>
            </div>
            <div>
              <label :class="labelClass">{{ t('setup.egress_interface') }}</label>
              <p class="text-xs text-slate-500 mb-2">{{ t('setup.egress_desc') }}</p>
              <div class="space-y-2">
                <label
                  v-for="iface in interfaces"
                  :key="`eg-${iface.name}`"
                  :class="[
                    'flex items-center gap-3 p-3 rounded border cursor-pointer transition-colors',
                    egressInterface === iface.name ? 'border-blue-500 bg-blue-500/10' : 'border-slate-600 hover:border-slate-500'
                  ]"
                >
                  <input type="radio" name="egress" :value="iface.name" v-model="egressInterface" class="sr-only" />
                  <div :class="['w-4 h-4 rounded-full border-2 flex items-center justify-center', egressInterface === iface.name ? 'border-blue-500' : 'border-slate-500']">
                    <div v-if="egressInterface === iface.name" class="w-2 h-2 rounded-full bg-blue-500" />
                  </div>
                  <span class="text-sm text-slate-100 font-mono">{{ iface.name }}</span>
                </label>
              </div>
            </div>
          </div>
        </template>

        <!-- Step 2: Password -->
        <template v-if="step === 'password'">
          <div class="flex items-center gap-2 mb-1">
            <font-awesome-icon icon="fa-solid fa-lock" class="text-blue-500 text-sm" />
            <h2 :class="['text-lg font-semibold', isDark ? 'text-slate-100' : 'text-slate-900']">{{ t('setup.step_password') }}</h2>
          </div>
          <p :class="['text-sm mb-6', isDark ? 'text-slate-400' : 'text-slate-500']">{{ t('setup.step_password_desc') }}</p>

          <div class="space-y-4">
            <div>
              <label for="adminPassword" :class="labelClass">{{ t('setup.admin_password') }}</label>
              <input
                id="adminPassword"
                v-model="adminPassword"
                type="password"
                :class="inputClass"
                :placeholder="t('setup.password_placeholder')"
                required
                minlength="8"
                autofocus
              />
            </div>
            <div>
              <label for="confirmPw" :class="labelClass">{{ t('setup.confirm_password') }}</label>
              <input
                id="confirmPw"
                v-model="confirmPassword"
                type="password"
                :class="inputClass"
                :placeholder="t('setup.confirm_password_placeholder')"
                required
                minlength="8"
              />
            </div>
          </div>
        </template>

        <!-- Step 3: Notifications -->
        <template v-if="step === 'notifications'">
          <div class="flex items-center gap-2 mb-1">
            <font-awesome-icon icon="fa-solid fa-bell" class="text-blue-500 text-sm" />
            <h2 :class="['text-lg font-semibold', isDark ? 'text-slate-100' : 'text-slate-900']">{{ t('setup.step_notifications') }}</h2>
          </div>
          <p :class="['text-sm mb-6', isDark ? 'text-slate-400' : 'text-slate-500']">{{ t('setup.step_notifications_desc') }}</p>

          <!-- Telegram -->
          <div class="mb-5">
            <h3 :class="['text-sm font-medium mb-3', isDark ? 'text-slate-200' : 'text-slate-700']">{{ t('setup.telegram_title') }}</h3>
            <div class="space-y-3">
              <div>
                <label for="tgToken" :class="labelClass">{{ t('setup.bot_token') }}</label>
                <input id="tgToken" v-model="telegramToken" type="text" :class="inputClass" placeholder="123456:ABC-DEF..." />
              </div>
              <div>
                <label for="tgChat" :class="labelClass">{{ t('setup.chat_id') }}</label>
                <input id="tgChat" v-model="telegramChatId" type="text" :class="inputClass" placeholder="-100123456789" />
              </div>
            </div>
          </div>

          <!-- SMTP -->
          <div class="mb-4">
            <h3 :class="['text-sm font-medium mb-3', isDark ? 'text-slate-200' : 'text-slate-700']">{{ t('setup.smtp_title') }}</h3>
            <div class="space-y-3">
              <div class="grid grid-cols-3 gap-3">
                <div class="col-span-2">
                  <label for="smtpHost" :class="labelClass">{{ t('setup.smtp_host') }}</label>
                  <input id="smtpHost" v-model="smtpHost" type="text" :class="inputClass" placeholder="smtp.gmail.com" />
                </div>
                <div>
                  <label for="smtpPort" :class="labelClass">{{ t('setup.smtp_port') }}</label>
                  <input id="smtpPort" v-model="smtpPort" type="number" :class="inputClass" placeholder="587" />
                </div>
              </div>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label for="smtpUser" :class="labelClass">{{ t('setup.smtp_username') }}</label>
                  <input id="smtpUser" v-model="smtpUsername" type="text" :class="inputClass" />
                </div>
                <div>
                  <label for="smtpPass" :class="labelClass">{{ t('setup.smtp_password') }}</label>
                  <input id="smtpPass" v-model="smtpPassword" type="password" :class="inputClass" />
                </div>
              </div>
              <div>
                <label for="smtpRecip" :class="labelClass">{{ t('setup.smtp_recipient') }}</label>
                <input id="smtpRecip" v-model="smtpRecipient" type="email" :class="inputClass" placeholder="admin@example.com" />
              </div>
            </div>
          </div>
        </template>

        <!-- Error -->
        <p v-if="error" class="text-sm text-red-400 mt-4">{{ error }}</p>

        <!-- Navigation -->
        <div class="flex justify-between mt-6">
          <button
            v-if="currentStepIndex > 0"
            @click="goBack"
            class="px-4 py-2 text-sm text-slate-400 hover:text-slate-200 transition-colors"
          >
            {{ t('setup.back') }}
          </button>
          <div v-else />

          <button
            v-if="step === 'notifications'"
            @click="handleComplete"
            :disabled="isSubmitting"
            class="px-6 py-2 bg-blue-500 hover:bg-blue-600 disabled:bg-blue-500/50 disabled:cursor-not-allowed text-white text-sm font-medium rounded transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-slate-800"
          >
            <template v-if="isSubmitting">
              <font-awesome-icon icon="fa-solid fa-spinner" spin class="mr-2" />{{ t('setup.completing') }}
            </template>
            <template v-else>{{ t('setup.finish') }}</template>
          </button>
          <button
            v-else
            @click="goNext"
            class="px-6 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-slate-800"
          >
            {{ t('setup.next') }}
          </button>
        </div>
      </div>

      <p class="text-center text-xs text-slate-500 mt-6">
        {{ t('setup.footer') }}
      </p>
    </div>
  </div>
</template>
