import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { YearState } from '@contracts/contracts'
import type { Journal } from '@/journal/Journal'
import { ConflictError } from '@/shared/ConflictError'
import { bingoSquares } from './model'

type Props = {
  year: number
  initial: YearState
  journal: Journal
  onState: (state: YearState) => void
  onClose: () => void
}

export function BingoEditor({ year, initial, journal, onState, onClose }: Props) {
  const cells = bingoSquares(year).flatMap((text, index) => index === 12 ? [] : [{ key: String(index), number: index + 1, text }])
  const dialog = useRef<HTMLDialogElement>(null)
  const feedback = useRef<HTMLHeadingElement>(null)
  const keepEditing = useRef<HTMLButtonElement>(null)
  const focusBeforeDiscard = useRef<HTMLElement | null>(null)
  const [original] = useState(() => ({ ...initial, squareLabels: initial.squareLabels ?? {} }))
  const [draft, setDraft] = useState(original.squareLabels)
  const [latest, setLatest] = useState<YearState | null>(null)
  const [step, setStep] = useState<'edit' | 'conflict' | 'review'>('edit')
  const [confirmingDiscard, setConfirmingDiscard] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const changed = cells.filter(({key, text}) => (draft[key] ?? text).trim() !== (original.squareLabels[key] ?? text))

  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])

  useEffect(() => {
    if (step !== 'edit') feedback.current?.focus()
  }, [step])

  useEffect(() => {
    if (confirmingDiscard) {
      keepEditing.current?.focus()
    } else {
      focusBeforeDiscard.current?.focus()
      focusBeforeDiscard.current = null
    }
  }, [confirmingDiscard])

  function close() {
    dialog.current?.close()
    onClose()
  }

  function requestClose() {
    if (busy) return
    if (confirmingDiscard) {
      setConfirmingDiscard(false)
    } else if (changed.length) {
      const focused = document.activeElement
      focusBeforeDiscard.current = focused instanceof HTMLElement && dialog.current?.contains(focused) ? focused : null
      setConfirmingDiscard(true)
    } else {
      close()
    }
  }

  async function readLatest() {
    setBusy(true)
    setError('')
    try {
      const current = await journal.getYear(year)
      setLatest(current)
      onState(current)
      setStep('review')
    } catch {
      setError('Não foi possível abrir a versão atual. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!changed.length || busy || step === 'conflict' || confirmingDiscard) return
    const base = latest ?? original
    const squareLabels = { ...base.squareLabels }
    for (const { key, text } of changed) {
      const label = (draft[key] ?? text).trim()
      if (label === text) delete squareLabels[key]
      else squareLabels[key] = label
    }
    setError('')
    setBusy(true)
    try {
      onState(await journal.saveYear(year, { ...base, squareLabels }))
      close()
    } catch (reason) {
      if (reason instanceof ConflictError) setStep('conflict')
      else setError('Não foi possível salvar os textos. Suas alterações continuam aqui.')
    } finally {
      setBusy(false)
    }
  }

  return <dialog ref={dialog} className="an-label-editor" aria-labelledby="an-label-title"
    onCancel={event => { event.preventDefault(); requestClose() }}>
    <form onSubmit={save}>
      <header>
        <h2 id="an-label-title">Textos do bingo de {year}</h2>
        {step === 'edit' && !confirmingDiscard && <p>Edite as 24 casas. A casa central permanece livre.</p>}
      </header>
      <div className="an-label-scroll" hidden={confirmingDiscard}>
        {step === 'edit' ? <div className="an-label-fields">
          {cells.map(({ key, number, text }) => <label key={key}>Casa {number}
            <input type="text" required maxLength={300} pattern=".*\S.*" value={draft[key] ?? text} disabled={busy}
              onChange={event => setDraft({ ...draft, [key]: event.target.value })}/>
          </label>)}
        </div> : <>
          <h3 tabIndex={-1} ref={feedback}>{step === 'conflict' ? 'O bingo mudou em outra janela' : 'Versão atual do bingo'}</h3>
          {step === 'conflict' ? <p>Suas alterações estão guardadas nesta janela. Abra a versão atual para comparar os textos antes de reaplicá-las.</p>
            : <ul className="an-compare-labels">{cells.map(({ key, number, text }) => {
              const current = latest!.squareLabels[key] ?? text
              const local = (draft[key] ?? text).trim()
              const edited = local !== (original.squareLabels[key] ?? text)
              return <li key={key}><strong>Casa {number}</strong><span>Atual: {current}</span>
                {edited && <span className="an-local-label">Sua edição: {local}</span>}
              </li>
            })}</ul>}
        </>}
        {error && <p role="alert">{error}</p>}
      </div>
      <footer hidden={confirmingDiscard}>
        <button type="button" disabled={busy} onClick={requestClose}>{step === 'review' ? 'Manter versão atual' : 'Cancelar'}</button>
        {step === 'conflict' ? <button type="button" className="an-label-primary" disabled={busy} onClick={readLatest}>Ver versão atual</button>
          : <button type="submit" className="an-label-primary" disabled={busy || !changed.length}>
            {step === 'review' ? 'Reaplicar minhas alterações' : 'Salvar textos'}
          </button>}
      </footer>
      {confirmingDiscard && <>
        <div className="an-label-scroll" id="an-discard-warning">
          <h3>Descartar alterações?</h3>
          <p>Os textos que você editou não foram salvos.</p>
        </div>
        <footer>
          <button type="button" onClick={close}>Descartar alterações</button>
          <button type="button" className="an-label-primary" ref={keepEditing} aria-describedby="an-discard-warning"
            onClick={()=>setConfirmingDiscard(false)}>Continuar editando</button>
        </footer>
      </>}
    </form>
  </dialog>
}
