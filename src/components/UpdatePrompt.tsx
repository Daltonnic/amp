import { useEffect } from 'react'
import { toast } from 'sonner'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { isNative } from '@/lib/native'

/** Offers to reload when a new PWA version is ready. Not used inside the native apps. */
export function UpdatePrompt() {
  if (isNative) return null
  return <WebUpdatePrompt />
}

function WebUpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => void registration.update().catch(() => {})
      // Every hour while the app is open, and whenever it comes back to the
      // screen: Home Screen apps on iPhone usually resume rather than
      // restart, so they'd otherwise rarely look for a new version.
      setInterval(check, 60 * 60 * 1000)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
    },
  })

  useEffect(() => {
    if (!needRefresh) return
    toast('A new version of AMP is ready.', {
      id: 'sw-update',
      duration: Infinity,
      action: { label: 'Update', onClick: () => void updateServiceWorker(true) },
    })
  }, [needRefresh, updateServiceWorker])

  return null
}
