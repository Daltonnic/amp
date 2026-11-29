import { useRegisterSW } from 'virtual:pwa-register/react'
import { toast } from 'sonner'
import { isNative } from '@/lib/native'

/**
 * Keeps the web app current without anyone having to tap "Update". A new
 * version installs by itself (its service worker takes over right away, so
 * notifications use it even while AMP is closed), then the page reloads at a
 * moment that won't lose anything. Not used inside the native apps.
 */
export function UpdatePrompt() {
  if (isNative) return null
  return <WebUpdates />
}

const typing = () => {
  const el = document.activeElement
  return (
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLInputElement &&
      !['checkbox', 'radio', 'button', 'submit', 'range'].includes(el.type)) ||
    (el instanceof HTMLElement && el.isContentEditable)
  )
}

/** Reload now if that's safe; otherwise as soon as AMP leaves the screen. */
function reloadWhenSafe() {
  if (document.visibilityState === 'hidden' || !typing()) {
    window.location.reload()
    return
  }
  const onHide = () => {
    if (document.visibilityState === 'hidden') window.location.reload()
  }
  document.addEventListener('visibilitychange', onHide)
  toast('AMP was updated.', {
    id: 'sw-update',
    description: 'It will refresh when you’re done here.',
    duration: Infinity,
    action: { label: 'Refresh now', onClick: () => window.location.reload() },
  })
}

// A page from an older version can ask for a file that no longer exists;
// load the current version instead of showing an error.
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault()
    reloadWhenSafe()
  })
}

function WebUpdates() {
  useRegisterSW({
    immediate: true,
    onNeedReload: reloadWhenSafe,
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
  return null
}
