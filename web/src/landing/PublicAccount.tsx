import { useEffect, useRef, useState } from 'react'
import { AccountDialog } from '../features/account/AccountDialog'
import { accountApi, type AccountUser } from '../features/account/accountApi'
import { accountEntry, withoutAccountQuery, type PublicAccountMode } from '../features/account/accountRoutes'

export default function PublicAccount({ mode, onClose }: { mode: PublicAccountMode; onClose: () => void }) {
  const [user, setUser] = useState<AccountUser | null>(null)
  const [googleError] = useState(() => new URLSearchParams(location.search).get('auth') === 'google-error')
  const channel = useRef<BroadcastChannel | null>(null)
  const request = useRef<AbortController | null>(null)
  const active = useRef(false)

  function applySession(next: AccountUser | null) {
    if (!active.current || !accountEntry(new URL(location.href))) return
    if (next?.emailVerified) location.replace(withoutAccountQuery('/app'))
    else setUser(next)
  }

  useEffect(() => {
    active.current = true
    const changes = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('paginarium:account')
    channel.current = changes
    async function restore() {
      request.current?.abort()
      const controller = new AbortController()
      request.current = controller
      try {
        const session = await accountApi.session(controller.signal)
        if (!controller.signal.aborted) applySession(session.user)
      } catch {
        // A failed session lookup must not hide the form or open a guest workspace.
        // An explicit login or verification can still be retried in the dialog.
      }
    }
    function recheck() { if (document.visibilityState === 'visible') void restore() }
    if (changes) changes.onmessage = () => { void restore() }
    document.addEventListener('visibilitychange', recheck)
    void restore()
    return () => {
      active.current = false
      request.current?.abort()
      changes?.close()
      channel.current = null
      document.removeEventListener('visibilitychange', recheck)
    }
  }, [])

  function onUserChange(next: AccountUser | null) {
    if (!active.current) return
    request.current?.abort()
    channel.current?.postMessage('changed')
    if (next) applySession(next)
    else onClose()
  }

  return <AccountDialog key={user?.uid || 'guest'} user={user} pending={Boolean(user && !user.emailVerified)}
    initialMode={mode === 'criar' ? 'register' : 'login'}
    initialError={googleError && !user ? 'Não foi possível entrar com Google. Tente novamente.' : ''}
    onGuestModeChange={next => {
      const url = new URL(location.href)
      url.searchParams.delete('auth')
      url.searchParams.set('conta', next === 'register' ? 'criar' : 'entrar')
      history.replaceState(history.state, '', url.pathname + url.search + url.hash)
    }}
    onUserChange={onUserChange} onClose={onClose} />
}
