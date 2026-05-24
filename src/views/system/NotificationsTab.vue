<script setup lang="ts">
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import { errorMessage } from '@/utils/formatters'

interface SystemConfig {
  [key: string]: Record<string, string>
}

interface TelegramConfig {
  configured: boolean
  bot_token_redacted?: string
  chat_id?: string
}

const props = defineProps<{
  sysConfig: SystemConfig | null
  editConfig: Record<string, string>
  canWrite: boolean
  telegramConfig: TelegramConfig | null
  botToken: string
  chatId: string
}>()

const emit = defineEmits<{
  setEditValue: [key: string, value: string]
  'update:botToken': [value: string]
  'update:chatId': [value: string]
}>()

const { t } = useI18n()
const toast = useToastStore()
const { post } = useApi()

const testingSmtp = ref(false)
const telegramTesting = ref(false)

const smtpSettings = computed(() => [
  { section: 'smtp', key: 'smtp_host', label: t('settings.smtp_host') },
  { section: 'smtp', key: 'smtp_port', label: t('settings.smtp_port') },
  { section: 'smtp', key: 'smtp_username', label: t('settings.smtp_username') },
  { section: 'smtp', key: 'smtp_password', label: t('settings.smtp_password'), type: 'password' },
  { section: 'smtp', key: 'smtp_sender', label: t('settings.smtp_sender') },
  { section: 'smtp', key: 'smtp_recipient', label: t('settings.smtp_recipient') },
])

function getConfigValue(section: string, key: string): string {
  return (props.sysConfig as any)?.[section]?.[key] || ''
}

async function testSmtp() {
  testingSmtp.value = true
  try {
    const data = await post<{ message?: string }>(urls.notifications.smtpTest, {})
    toast.success(data?.message || t('settings.smtp_test_success'))
  } catch (err) {
    toast.error(errorMessage(err) || t('settings.smtp_test_failed'))
  } finally {
    testingSmtp.value = false
  }
}

async function testTelegram() {
  telegramTesting.value = true
  try {
    await post(urls.notifications.telegramTest, {})
    toast.success(t('notifications.test_success'))
  } catch {
    toast.error(t('notifications.test_failed'))
  } finally {
    telegramTesting.value = false
  }
}
</script>

<template>
  <!-- SMTP -->
  <div v-if="sysConfig && canWrite" class="ng-card">
    <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50 flex items-center gap-2">
      <font-awesome-icon icon="fa-solid fa-envelope" class="text-xs text-blue-500" />
      <div>
        <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('settings.smtp_title') }}</h2>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{{ t('settings.smtp_desc') }}</p>
      </div>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0">
      <div v-for="s in smtpSettings" :key="`${s.section}.${s.key}`" class="border-b border-slate-200 dark:border-slate-800/50">
        <div class="px-4 py-2.5 flex items-center justify-between gap-4">
          <span class="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{{ s.label }}</span>
          <input
            :type="s.type || 'text'"
            :value="editConfig[`${s.section}.${s.key}`] ?? getConfigValue(s.section, s.key)"
            @input="emit('setEditValue', `${s.section}.${s.key}`, ($event.target as HTMLInputElement).value)"
            class="w-48 px-2 py-1 text-right bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
      </div>
    </div>
    <div class="px-4 py-3 border-t border-slate-200 dark:border-slate-700 flex justify-end">
      <button
        @click="testSmtp"
        :disabled="testingSmtp"
        class="px-4 py-2 text-sm font-medium rounded bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-50 transition-colors flex items-center gap-2"
      >
        <font-awesome-icon icon="fa-solid fa-paper-plane" class="text-xs" />
        {{ testingSmtp ? t('settings.smtp_testing') : t('settings.smtp_test') }}
      </button>
    </div>
  </div>

  <!-- Telegram -->
  <div class="ng-card">
    <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50 flex items-center gap-2">
      <font-awesome-icon icon="fa-brands fa-telegram" class="text-xs text-blue-500" />
      <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">Telegram</h2>
    </div>

    <div class="px-4 py-4">
      <!-- Status -->
      <div class="flex items-center gap-3 mb-3">
        <div :class="['w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0', telegramConfig?.configured ? 'bg-emerald-500/15' : 'bg-slate-500/15']">
          <font-awesome-icon
            :icon="telegramConfig?.configured ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-xmark'"
            :class="['text-sm', telegramConfig?.configured ? 'text-emerald-500' : 'text-slate-400 dark:text-slate-500']"
          />
        </div>
        <p :class="['text-sm font-medium', telegramConfig?.configured ? 'text-emerald-500/60' : 'text-slate-500 dark:text-slate-400']">
          {{ telegramConfig?.configured ? t('notifications.yes') : t('notifications.no') }}
        </p>
      </div>

      <!-- Current config display -->
      <div v-if="telegramConfig?.bot_token_redacted || telegramConfig?.chat_id" class="divide-y divide-slate-200 dark:divide-slate-700 border-t border-slate-200 dark:border-slate-700 mb-3">
        <div v-if="telegramConfig?.bot_token_redacted" class="py-2 flex items-center justify-between">
          <span class="text-sm text-slate-500 dark:text-slate-400">Bot Token</span>
          <span class="font-mono text-sm text-slate-600 dark:text-slate-300">{{ telegramConfig.bot_token_redacted }}</span>
        </div>
        <div v-if="telegramConfig?.chat_id" class="py-2 flex items-center justify-between">
          <span class="text-sm text-slate-500 dark:text-slate-400">Chat ID</span>
          <span class="font-mono text-sm text-slate-600 dark:text-slate-300">{{ telegramConfig.chat_id }}</span>
        </div>
      </div>

      <!-- Config inputs -->
      <div v-if="canWrite" class="space-y-3 border-t border-slate-200 dark:border-slate-700 pt-3">
        <div>
          <label class="block text-xs text-slate-500 dark:text-slate-400 mb-1">Bot Token</label>
          <input
            type="password"
            :value="botToken"
            @input="emit('update:botToken', ($event.target as HTMLInputElement).value)"
            :placeholder="telegramConfig?.configured ? t('notifications.token_placeholder_existing') : t('notifications.token_placeholder')"
            class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label class="block text-xs text-slate-500 dark:text-slate-400 mb-1">Chat ID</label>
          <input
            type="text"
            :value="chatId"
            @input="emit('update:chatId', ($event.target as HTMLInputElement).value)"
            :placeholder="t('notifications.chat_id_placeholder')"
            class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div v-if="telegramConfig?.configured" class="flex justify-end">
          <button
            @click="testTelegram"
            :disabled="telegramTesting"
            class="px-4 py-2 text-sm font-medium rounded bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-50 transition-colors flex items-center gap-2"
          >
            <font-awesome-icon icon="fa-solid fa-paper-plane" class="text-xs" />
            {{ telegramTesting ? t('notifications.testing') : t('notifications.test') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
