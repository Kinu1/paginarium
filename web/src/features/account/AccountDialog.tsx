import { useRef, useState, type FormEvent } from 'react'
import { LogOut, Mail } from 'lucide-react'
import { accountApi, authMessage, type AccountUser } from './accountApi'
import { DraftMigration } from './DraftMigration'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import './account.css'

interface AccountDialogProps {
  user: AccountUser | null
  pending: boolean
  onClose: () => void
  onUserChange: (user: AccountUser | null) => void
  initialError: string
  onGuestModeChange?: (mode: 'login' | 'register' | 'reset') => void
  initialMode?: 'login' | 'register'
}

export function AccountDialog({ user, pending, onClose, onUserChange, onGuestModeChange, initialError, initialMode = 'login' }: AccountDialogProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [checkedConfirmation, setCheckedConfirmation] = useState(false)
  const confirmationField = useRef<HTMLInputElement>(null)
  const mismatch = mode === 'register' && checkedConfirmation && password !== confirmation
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initialError)
  const [notice, setNotice] = useState('')
  const title = pending ? 'Confirme seu e-mail' : user
    ? 'Sua conta'
    : mode === 'register'
      ? 'Crie sua estante'
      : mode === 'reset'
        ? 'Recupere sua senha'
        : 'Entre no Paginarium'
  function changeMode(next: typeof mode) {
    setMode(next)
    onGuestModeChange?.(next)
    setError('')
    setNotice('')
    setPassword('')
    setConfirmation('')
    setCheckedConfirmation(false)
  }
  async function perform(action: () => Promise<void>) {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await action()
    } catch (reason) {
      setError(authMessage(reason))
    } finally {
      setBusy(false)
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (mode === 'register' && password !== confirmation) {
      setCheckedConfirmation(true)
      confirmationField.current?.focus()
      return
    }
    await perform(async () => {
      const credentials = { email: email.trim(), password }
      if (mode === 'reset') {
        await accountApi.recover(credentials.email)
        setNotice('Se este e-mail tiver cadastro, você receberá um link para redefinir a senha.')
      } else if (mode === 'register') {
        await accountApi.register(credentials)
        changeMode('login')
        setNotice('Se o cadastro foi criado, você receberá um link de confirmação. Entre para continuar.')
      } else {
        const session = await accountApi.login(credentials)
        setPassword('')
        onUserChange(session.user)
      }
    })
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending && !busy) onClose()
      }}
    >
      <DialogContent className={'pg-dialog auth-dialog ' + (user ? 'profile-dialog' : 'auth-dialog-split')} showCloseButton={!pending && !busy}>
        <div className="auth-brand" aria-hidden="true">
          <img src="/marca/paginarium.svg" alt="" />
          <span>Paginarium</span>
        </div>
        <div className="auth-dialog-body">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {pending && user ? `Abra o link enviado para ${user.email} para acessar sua estante.`
                : user ? user.email : 'Guarde suas leituras e acesse a mesma estante em outros aparelhos.'}
            </DialogDescription>
          </DialogHeader>
          {user ? (
            <div className="auth-actions">
              {pending ? (
                <>
                  <Button disabled={busy} onClick={() => perform(async () => {
                    const session = await accountApi.session()
                    if (!session.user || session.user.emailVerified) onUserChange(session.user)
                    else setNotice('A confirmação ainda está pendente. Confira sua caixa de entrada.')
                  })}>
                    Já confirmei meu e-mail
                  </Button>
                  <Button variant="outline" disabled={busy} onClick={() => perform(async () => {
                    await accountApi.resend()
                    setNotice('Solicitação recebida. Confira sua caixa de entrada.')
                  })}>
                    <Mail /> Reenviar confirmação
                  </Button>
                </>
              ) : (
                <DraftMigration owner={user.uid} />
              )}
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  perform(async () => {
                    await accountApi.logout()
                    onUserChange(null)
                  })
                }
              >
                <LogOut /> Sair da conta
              </Button>
            </div>
          ) : (
            <>
              {mode !== 'reset' && (
                <>
                  <Button
                    variant="outline"
                    className="google-btn"
                    disabled={busy}
                    onClick={() => location.assign('/api/auth/google')}
                  >
                    <span aria-hidden="true" className="google-mark">
                      G
                    </span>{' '}
                    Continuar com Google
                  </Button>
                  <div className="form-or">ou</div>
                </>
              )}
              <form className="stack-form" onSubmit={submit}>
                <label htmlFor="account-email">
                  E-mail
                  <Input
                    id="account-email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={320}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                {mode !== 'reset' && (
                  <label htmlFor="account-password">
                    Senha
                    <Input
                      id="account-password"
                      type="password"
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      required
                      maxLength={4096}
                      minLength={mode === 'register' ? 6 : undefined}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </label>
                )}
                {mode === 'register' && (
                  <div>
                    <label htmlFor="account-confirmation">Confirmar senha</label>
                    <Input id="account-confirmation" ref={confirmationField} type="password"
                      autoComplete="new-password" required maxLength={4096} value={confirmation}
                      aria-invalid={mismatch || undefined}
                      aria-describedby={mismatch ? 'confirmation-error' : undefined}
                      onChange={(event) => setConfirmation(event.target.value)} />
                    {mismatch && <p id="confirmation-error" role="alert" className="form-error">
                      As senhas precisam ser iguais.
                    </p>}
                  </div>
                )}
                {mode === 'login' && (
                  <button className="text-action" type="button" onClick={() => changeMode('reset')}>
                    Esqueci minha senha
                  </button>
                )}
                <Button disabled={busy} type="submit">
                  {busy
                    ? 'Aguarde…'
                    : mode === 'login'
                      ? 'Entrar'
                      : mode === 'register'
                        ? 'Criar conta'
                        : 'Enviar link de recuperação'}
                </Button>
              </form>
              <button
                className="text-action"
                type="button"
                onClick={() => changeMode(mode === 'login' ? 'register' : 'login')}
              >
                {mode === 'login' ? 'Criar uma conta' : 'Voltar para entrar'}
              </button>
            </>
          )}
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="inline-notice">
              {notice}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
