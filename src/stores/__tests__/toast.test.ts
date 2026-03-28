import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useToastStore } from '@/stores/toast'

describe('toast store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('toast adds entry', () => {
    const store = useToastStore()
    store.toast('Hello')

    expect(store.toasts).toHaveLength(1)
    expect(store.toasts[0].message).toBe('Hello')
    expect(store.toasts[0].type).toBe('info')
  })

  it('remove removes entry', () => {
    const store = useToastStore()
    store.toast('Hello')
    const id = store.toasts[0].id

    store.remove(id)

    expect(store.toasts).toHaveLength(0)
  })

  it('auto-dismisses after default duration', () => {
    const store = useToastStore()
    store.toast('Temporary')

    expect(store.toasts).toHaveLength(1)

    vi.advanceTimersByTime(5000)

    expect(store.toasts).toHaveLength(0)
  })

  describe('convenience methods', () => {
    it('success sets correct type', () => {
      const store = useToastStore()
      store.success('Done')
      expect(store.toasts[0].type).toBe('success')
    })

    it('error sets correct type', () => {
      const store = useToastStore()
      store.error('Failed')
      expect(store.toasts[0].type).toBe('error')
    })

    it('warning sets correct type', () => {
      const store = useToastStore()
      store.warning('Watch out')
      expect(store.toasts[0].type).toBe('warning')
    })

    it('info sets correct type', () => {
      const store = useToastStore()
      store.info('FYI')
      expect(store.toasts[0].type).toBe('info')
    })
  })
})
