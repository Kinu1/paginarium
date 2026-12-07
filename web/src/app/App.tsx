import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { AccountDialog } from '@/features/account/AccountDialog'
import { accountApi, authMessage, type AccountUser } from '@/features/account/accountApi'
import { sessionExpiredEvent } from '@/shared/http/apiClient'
import { Workspace } from './Workspace'

export default function App() {
  const [user, setUser] = useState<AccountUser | null | undefined>(undefined)
  const [authError, setAuthError] = useState('')
  const [account, setAccount] = useState(() => new URLSearchParams(location.search).get('auth') === 'google-error')
  const accountTrigger = useRef<HTMLElement | null>(null)
  const sessionRequest = useRef<AbortController | null>(null)
  const waitingForSession = useRef(true)
  const accountChanges = useRef<BroadcastChannel | null>(null)
  const [googleError, setGoogleError] = useState(account)
  const pending = Boolean(user && !user.emailVerified)
  function openAccount() {
    accountTrigger.current = document.activeElement as HTMLElement
    setAccount(true)
  }
  function closeAccount() {
    setAccount(false)
    setGoogleError(false)
    requestAnimationFrame(() => {
      if (accountTrigger.current?.isConnected) accountTrigger.current.focus()
      else document.querySelector<HTMLHeadingElement>('.page-header h1')?.focus()
    })
  }
  const restore = useCallback(async (clearWorkspace = false) => {
    sessionRequest.current?.abort()
    const controller = new AbortController()
    sessionRequest.current = controller
    if (clearWorkspace) {
      waitingForSession.current = true
      setUser(undefined)
    }
    setAuthError('')
    try {
      const { user: current } = await accountApi.session(controller.signal)
      if (!controller.signal.aborted) {
        waitingForSession.current = false
        setUser(current)
      }
    } catch (reason) {
      if (!controller.signal.aborted && waitingForSession.current) {
        setAuthError(authMessage(reason))
      }
    }
  }, [])
  useEffect(() => {
    function expire() {
      setAccount(true)
      void restore(true)
    }
    function show() {
      if (document.visibilityState === 'visible') void restore()
    }
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('paginarium:account')
    accountChanges.current = channel
    if (channel) channel.onmessage = () => { setAccount(false); void restore(true) }
    if (new URLSearchParams(location.search).has('auth')) history.replaceState(null, '', location.pathname)
    void restore(true)
    document.addEventListener('visibilitychange', show)
    window.addEventListener(sessionExpiredEvent, expire)
    return () => {
      channel?.close()
      accountChanges.current = null
      sessionRequest.current?.abort()
      document.removeEventListener('visibilitychange', show)
      window.removeEventListener(sessionExpiredEvent, expire)
    }
  }, [restore])
  function updateAccount(next: AccountUser | null) {
    sessionRequest.current?.abort()
    waitingForSession.current = false
    setUser(next)
    setAuthError('')
    accountChanges.current?.postMessage('changed')
    if (!next || next.emailVerified) closeAccount()
  }
  return (
    <>
      {user !== undefined ? (
        pending ? <main aria-label="Paginarium" /> : (
          <Workspace key={user?.uid || 'demo'} user={user} onAccount={openAccount} />
        )
      ) : (
        <main className="workspace-notice">
          {authError ? <>
            <p role="alert">{authError}</p>
            <Button variant="outline" onClick={() => void restore(true)}>Tentar novamente</Button>
          </> : <p role="status">Abrindo seu diário…</p>}
        </main>
      )}
      {user !== undefined && (account || pending) && (
        <AccountDialog key={user?.uid || 'guest'} user={user} pending={pending} onClose={closeAccount} onUserChange={updateAccount}
          initialError={googleError && !user ? 'Não foi possível entrar com Google. Tente novamente.' : ''} />
      )}
    </>
  )
}
