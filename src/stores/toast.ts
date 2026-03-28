import { defineStore } from 'pinia'
import { ref } from 'vue'

export type ToastType = 'success' | 'error' | 'warning' | 'info'

export interface Toast {
  id: string
  message: string
  type: ToastType
}

export const useToastStore = defineStore('toast', () => {
  const toasts = ref<Toast[]>([])
  let idCounter = 0

  function remove(id: string) {
    toasts.value = toasts.value.filter(t => t.id !== id)
  }

  function toast(message: string, type: ToastType = 'info', durationMs?: number) {
    const id = `toast-${++idCounter}`
    toasts.value.push({ id, message, type })
    const duration = durationMs ?? (type === 'error' ? 7000 : 5000)
    setTimeout(() => remove(id), duration)
  }

  function success(message: string) { toast(message, 'success') }
  function error(message: string) { toast(message, 'error') }
  function warning(message: string) { toast(message, 'warning') }
  function info(message: string) { toast(message, 'info') }

  return { toasts, remove, toast, success, error, warning, info }
})
