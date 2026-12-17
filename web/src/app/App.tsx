import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { AccountDialog } from '@/features/account/AccountDialog'
import { accountApi, authMessage, type AccountUser } from '@/features/account/accountApi'
import { publicAccountUrl } from '@/features/account/accountRoutes'
import { sessionExpiredEvent } from '@/shared/http/apiClient'
import { Workspace } from './Workspace'

export default function App() {
  const [demo] = useState(() => new URLSearchParams(location.search).get('modo') === 'demo')
  const [user, setUser] = useState<AccountUser | null | undefined>(demo ? null : undefined)
  const [authError, setAuthError] = useState('')
  const [account, setAccount] = useState(false)
  const accountTrigger = useRef<HTMLElement | null>(null)
  const sessionRequest = useRef<AbortController | null>(null)
  const waitingForSession = useRef(true)
  const accountChanges = useRef<BroadcastChannel | null>(null)

  function openAccount() {
    if (!user) {
      location.assign(publicAccountUrl('entrar'))
      return
    }
    accountTrigger.current = document.activeElement as HTMLElement
    setAccount(true)
  }
  function closeAccount() {
    setAccount(false)
    requestAnimationFrame(() => {
      if (accountTrigger.current?.isConnected) accountTrigger.current.focus()
      else document.querySelector<HTMLHeadingElement>('.page-header h1')?.focus()
    })
  }
  const restore = useCallback(async (clearWorkspace = false, requireLogin = false) => {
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
      if (controller.signal.aborted) return
      if ((current && !current.emailVerified) || (!current && requireLogin)) {
        location.replace(publicAccountUrl('entrar'))
        return
      }
      waitingForSession.current = false
      setUser(current)
    } catch (reason) {
      if (!controller.signal.aborted && waitingForSession.current) {
        setAuthError(authMessage(reason))
      }
    }
  }, [])
  useEffect(() => {
    if (demo) return
    function expire() { void restore(true, true) }
    function show() {
      if (document.visibilityState === 'visible') void restore()
    }
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('paginarium:account')
    accountChanges.current = channel
    if (channel) channel.onmessage = () => { setAccount(false); void restore(true) }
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
  }, [demo, restore])
  function updateAccount(next: AccountUser | null) {
    sessionRequest.current?.abort()
    accountChanges.current?.postMessage('changed')
    if (!next) {
      location.replace('/')
      return
    }
    waitingForSession.current = false
    setUser(next)
    setAuthError('')
    closeAccount()
  }
  return (
    <>
      {user !== undefined ? (
        <Workspace key={user?.uid || 'demo'} user={user} onAccount={openAccount} />
      ) : (
        <main className="workspace-notice">
          {authError ? <>
            <p role="alert">{authError}</p>
            <Button variant="outline" onClick={() => void restore(true)}>Tentar novamente</Button>
          </> : <p role="status">Abrindo seu diário.</p>}
        </main>
      )}
      {account && user && (
        <AccountDialog user={user} pending={false} onClose={closeAccount} onUserChange={updateAccount} initialError="" />
      )}
    </>
  )
}
