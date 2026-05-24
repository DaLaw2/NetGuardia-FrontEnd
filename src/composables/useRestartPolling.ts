import { ref } from 'vue'

export function useRestartPolling() {
  const showOverlay = ref(false)
  const progress = ref(0)
  const targetUrl = ref('')
  const isPortChange = ref(false)

  const httpProtocol = window.location.protocol.replace(':', '')
  const hostname = window.location.hostname

  function start(port: string, url: string, portChange: boolean) {
    targetUrl.value = url
    isPortChange.value = portChange
    progress.value = 0
    showOverlay.value = true
    poll(port)
  }

  function poll(port: string) {
    const readyUrl = `${httpProtocol}://${hostname}:${port}/health/ready`
    const startTime = Date.now()

    const steps = [
      { sec: 0, pct: 5 },
      { sec: 2, pct: 20 },
      { sec: 5, pct: 40 },
      { sec: 10, pct: 60 },
      { sec: 15, pct: 80 },
      { sec: 25, pct: 90 },
    ]

    function updateProgress() {
      const elapsed = (Date.now() - startTime) / 1000
      const currentStep = [...steps].reverse().find(s => elapsed >= s.sec)
      if (currentStep) {
        progress.value = currentStep.pct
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
              setTimeout(() => {
                window.location.href = targetUrl.value
              }, 600)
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

  return { showOverlay, progress, targetUrl, isPortChange, start }
}
