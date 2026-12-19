import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function PwaControls() {
  const [ready, setReady] = useState(false)
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(() =>
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
  )
  const [showHelp, setShowHelp] = useState(false)
  const [needRefresh, setNeedRefresh] = useState(false)
  const [updateInProgress, setUpdateInProgress] = useState(false)
  const [updateDeferred, setUpdateDeferred] = useState(false)
  const { updateServiceWorker } = useRegisterSW({
    onNeedRefresh() {
      setNeedRefresh(true)
      setUpdateDeferred(false)
    },
    onRegisteredSW(_swUrl, registration) {
      if (registration) setReady(true)
    },
    onRegisterError() {
      setReady(false)
    },
  })

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault()
      setPromptEvent(event as InstallPromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setPromptEvent(null)
      setShowHelp(false)
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  async function install() {
    if (!promptEvent) {
      setShowHelp(open => !open)
      return
    }
    await promptEvent.prompt()
    const choice = await promptEvent.userChoice
    setPromptEvent(null)
    if (choice.outcome === 'accepted') setInstalled(true)
  }

  async function applyUpdate() {
    setUpdateInProgress(true)
    try {
      await updateServiceWorker()
    } catch {
      setUpdateInProgress(false)
    }
  }

  return <>
    {needRefresh && !updateDeferred && <aside className="pwa-update" role="status">
      <span>A new version is ready. Save any work in progress before updating.</span>
      <button type="button" className="button primary" disabled={updateInProgress} onClick={() => void applyUpdate()}>
        {updateInProgress ? 'Updating...' : 'Update now'}
      </button>
      <button type="button" aria-label="Update later" onClick={() => setUpdateDeferred(true)}>Later</button>
    </aside>}
    {ready && !installed && <button type="button" className="button secondary pwa-install-button" onClick={() => void install()}>
      Install App
    </button>}
    {showHelp && !installed && <aside className="pwa-help" role="status">
      <span>To install, open Chrome's menu and choose <b>Install app</b> or <b>Add to Home screen</b>.</span>
      <button type="button" aria-label="Dismiss installation instructions" onClick={() => setShowHelp(false)}>×</button>
    </aside>}
  </>
}
