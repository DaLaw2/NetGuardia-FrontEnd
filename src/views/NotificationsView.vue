<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import Skeleton from '@/components/Skeleton.vue'

interface TelegramConfig {
  configured: boolean
  bot_token_redacted?: string
  chat_id?: string
}

const { t } = useI18n()
const authStore = useAuthStore()
const toast = useToastStore()
const { get, post } = useApi()

const config = ref<TelegramConfig | null>(null)
const isLoading = ref(true)
const saving = ref(false)
const testing = ref(false)
const botToken = ref('')
const chatId = ref('')

onMounted(async () => {
  isLoading.value = true
  try {
    const data = await get<TelegramConfig>(urls.notifications.telegramConfig)
    config.value = data
    if (data.chat_id) chatId.value = data.chat_id
  } catch (err) {
    console.error('Failed to load telegram config:', err)
  } finally {
    isLoading.value = false
  }
})

async function handleSave() {
  if (!botToken.value.trim() || !chatId.value.trim()) {
    toast.error(t('notifications.both_required'))
    return
  }
  saving.value = true
  try {
    await post(urls.notifications.telegramConfig, {
      bot_token: botToken.value.trim(),
      chat_id: chatId.value.trim(),
    })
    toast.success(t('notifications.saved'))
    botToken.value = ''
    try {
      const data = await get<TelegramConfig>(urls.notifications.telegramConfig)
      config.value = data
    } catch { /* ignore */ }
  } catch {
    toast.error(t('notifications.save_failed'))
  } finally {
    saving.value = false
  }
}

async function handleTest() {
  testing.value = true
  try {
    await post(urls.notifications.telegramTest, {})
    toast.success(t('notifications.test_success'))
  } catch {
    toast.error(t('notifications.test_failed'))
  } finally {
    testing.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <div>
      <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('notifications.title') }}</h1>
      <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('notifications.subtitle') }}</p>
    </div>

    <Skeleton v-if="isLoading" type="table" :columns="2" :rows="3" />

    <div v-else class="space-y-4">
      <!-- Two-card layout -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <!-- Status Card -->
        <div class="ng-card">
          <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50 flex items-center gap-2">
            <font-awesome-icon icon="fa-solid fa-bell" class="text-xs text-blue-500" />
            <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('notifications.status_title') }}</h2>
          </div>
          <div class="px-4 py-4 space-y-4">
            <div class="flex items-center gap-3">
              <div :class="['w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0', config?.configured ? 'bg-emerald-500/15' : 'bg-slate-500/15']">
                <font-awesome-icon
                  :icon="config?.configured ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-xmark'"
                  :class="['text-lg', config?.configured ? 'text-emerald-500' : 'text-slate-400 dark:text-slate-500']"
                />
              </div>
              <div>
                <p :class="['text-base font-semibold', config?.configured ? 'text-emerald-500/60' : 'text-slate-500 dark:text-slate-400']">
                  {{ config?.configured ? t('notifications.yes') : t('notifications.no') }}
                </p>
                <p class="text-xs text-slate-500 dark:text-slate-400">{{ t('notifications.configured') }}</p>
              </div>
            </div>

            <div class="space-y-0 divide-y divide-slate-200 dark:divide-slate-700 border-t border-slate-200 dark:border-slate-700">
              <div v-if="config?.bot_token_redacted" class="py-3 flex items-center justify-between">
                <span class="text-sm text-slate-500 dark:text-slate-400">{{ t('notifications.bot_token_label') }}</span>
                <span class="font-mono text-sm text-slate-600 dark:text-slate-300">{{ config.bot_token_redacted }}</span>
              </div>
              <div v-if="config?.chat_id" class="py-3 flex items-center justify-between">
                <span class="text-sm text-slate-500 dark:text-slate-400">{{ t('notifications.chat_id_label') }}</span>
                <span class="font-mono text-sm text-slate-600 dark:text-slate-300">{{ config.chat_id }}</span>
              </div>
              <div v-if="!config?.bot_token_redacted && !config?.chat_id" class="py-3 text-center">
                <p class="text-sm text-slate-400 dark:text-slate-500">{{ t('notifications.not_configured') }}</p>
              </div>
            </div>
          </div>
        </div>

        <!-- Settings Card -->
        <div v-if="authStore.hasPermission('system', 'write')" class="ng-card">
          <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50 flex items-center gap-2">
            <font-awesome-icon icon="fa-solid fa-gear" class="text-xs text-blue-500" />
            <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('notifications.telegram_settings') }}</h2>
          </div>
          <div class="px-4 py-4 space-y-3">
            <div>
              <label class="block text-xs text-slate-500 dark:text-slate-400 mb-1">{{ t('notifications.bot_token_label') }}</label>
              <input
                type="password"
                v-model="botToken"
                :placeholder="config?.configured ? t('notifications.token_placeholder_existing') : t('notifications.token_placeholder')"
                class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label class="block text-xs text-slate-500 dark:text-slate-400 mb-1">{{ t('notifications.chat_id_label') }}</label>
              <input
                type="text"
                v-model="chatId"
                :placeholder="t('notifications.chat_id_placeholder')"
                class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div class="flex justify-end pt-1">
              <button
                @click="handleSave"
                :disabled="saving || !botToken.trim() || !chatId.trim()"
                class="px-4 py-2 text-sm font-medium rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50 transition-colors"
              >{{ saving ? t('notifications.saving') : t('common.save') }}</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Test Button -->
      <button
        v-if="config?.configured && authStore.hasPermission('system', 'write')"
        @click="handleTest"
        :disabled="testing"
        class="w-full px-4 py-2.5 text-sm font-medium rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
      >
        <font-awesome-icon icon="fa-solid fa-paper-plane" class="text-xs" />
        {{ testing ? t('notifications.testing') : t('notifications.test') }}
      </button>
    </div>
  </div>
</template>
