import { useState, type FormEvent } from 'react'
import { accountApi, authMessage } from './accountApi'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type EmailActionLink = { mode: 'verifyEmail' | 'resetPassword'; code: string } | null

export function readEmailAction(): EmailActionLink {
  const query = new URLSearchParams(location.search)
  const mode = query.get('mode')
  const code = query.get('oobCode')
  history.replaceState(null, '', location.pathname)
  if (code && code.length <= 2048 && (mode === 'verifyEmail' || mode === 'resetPassword')) return { mode, code }
  return null
}

export function EmailAction({ link }: { link: EmailActionLink }) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const [mismatch, setMismatch] = useState(false)
  const reset = link?.mode === 'resetPassword'
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!link || busy) return
    setError('')
    setMismatch(false)
    if (reset && password !== confirmation) {
      setMismatch(true)
      document.getElementById('new-password-confirmation')?.focus()
      return
    }
    setBusy(true)
    try {
      if (reset) await accountApi.resetPassword(link.code, password)
      else await accountApi.confirmEmail(link.code)
      setPassword('')
      setConfirmation('')
      setDone(true)
    } catch (reason) {
      setError(authMessage(reason))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="email-action">
      <img src="/marca/paginarium.svg" alt="" width="48" height="48" />
      <h1>{reset ? 'Redefina sua senha' : 'Confirme seu e-mail'}</h1>
      {done ? (
        <p role="status">{reset ? 'Senha redefinida. Entre novamente com sua nova senha.' : 'E-mail confirmado.'}</p>
      ) : link ? (
        <form className="stack-form" onSubmit={submit}>
          {reset && <>
            <label htmlFor="new-password">
              Nova senha
              <Input id="new-password" type="password" autoComplete="new-password" required
                minLength={6} maxLength={4096} value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
            <label htmlFor="new-password-confirmation">
              Confirmar nova senha
              <Input id="new-password-confirmation" type="password" autoComplete="new-password" required
                maxLength={4096} aria-invalid={mismatch || undefined}
                aria-describedby={mismatch ? 'new-password-error' : undefined}
                value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
            </label>
            {mismatch && <p id="new-password-error" role="alert" className="form-error">As senhas precisam ser iguais.</p>}
          </>}
          <Button disabled={busy} type="submit">
            {busy ? 'Aguarde…' : reset ? 'Salvar nova senha' : 'Confirmar e-mail'}
          </Button>
        </form>
      ) : (
        <p role="alert">Link inválido. Volte à estante para solicitar outro.</p>
      )}
      {error && <p role="alert" className="form-error">{error}</p>}
      <a className="text-action" href="/?conta=entrar">Voltar ao Paginarium</a>
    </main>
  )
}
