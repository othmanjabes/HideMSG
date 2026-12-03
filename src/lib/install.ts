import { useEffect, useState } from 'react'

/** حدث التثبيت في كروم/أندرويد (غير موجود في أنواع TypeScript القياسية). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

type InstallState = { kind: 'none' } | { kind: 'ios' } | { kind: 'prompt'; prompt: () => void }

const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export function useInstallPrompt(): InstallState {
  const [state, setState] = useState<InstallState>(() =>
    !isStandalone() && isIOS() ? { kind: 'ios' } : { kind: 'none' },
  )

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      const evt = e as BeforeInstallPromptEvent
      setState({
        kind: 'prompt',
        prompt: () => {
          void evt.prompt()
          void evt.userChoice.finally(() => setState({ kind: 'none' }))
        },
      })
    }
    const onInstalled = () => setState({ kind: 'none' })
    addEventListener('beforeinstallprompt', onPrompt)
    addEventListener('appinstalled', onInstalled)
    return () => {
      removeEventListener('beforeinstallprompt', onPrompt)
      removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  return state
}
