import { useEffect, useRef, useState } from 'react'
import { onAuthStateChanged, type User } from 'firebase/auth'
import { AccountDialog } from '@/features/account/AccountDialog'
import { auth, authMessage } from '@/features/account/firebase'
import { Workspace } from './Workspace'

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(!auth)
  const [authError, setAuthError] = useState('')
  const [account, setAccount] = useState(false)
  const accountTrigger = useRef<HTMLElement | null>(null)
  function openAccount() {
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
  useEffect(() => {
    if (auth)
      return onAuthStateChanged(
        auth,
        (next) => {
          setUser(next)
          setAuthError('')
          setReady(true)
        },
        (reason) => {
          setAuthError(authMessage(reason))
          setReady(true)
        },
      )
  }, [])
  return (
    <>
      {ready ? (
        <Workspace key={user?.uid || 'demo'} user={user} onAccount={openAccount} />
      ) : (
        <main className="workspace-notice" role="status">
          Abrindo seu diário…
        </main>
      )}
      {authError && (
        <div role="alert" className="toast">
          {authError}
        </div>
      )}
      {account && <AccountDialog user={user} onClose={closeAccount} />}
    </>
  )
}
