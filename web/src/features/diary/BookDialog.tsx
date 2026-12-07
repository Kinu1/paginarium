import { useEffect, useRef, useState } from 'react'
import { BookOpen, Pencil, Trash2, X } from 'lucide-react'
import type { Book, Reading } from '@contracts/contracts'
import { ReadingEditor } from './ReadingEditor'
import { clearDraft, draftKey, recoverDraft } from './draft'
import type { DraftVersion } from '@contracts/drafts'
import type { DraftsApi } from './draftApi'
import { DraftSync } from './draftSync'
import { formattedDate, setStatus } from './model'
import { statusLabels } from '@/journal/readingLabels'
import { readingProblem } from '@/journal/reading'
import { BookCover } from '@/components/books/BookCover'
import { BookManagement, type DeleteBook, type EditBook } from './BookManagement'
import './reading-sheet.css'

interface Props {
  book: Book
  ownerKey: string
  drafts?: DraftsApi | null
  initialReadingId?: string
  onClose: () => void
  onSave: (book: Book) => Promise<Book>
  onEdit: EditBook
  onDelete: DeleteBook
}

function restoreFields(saved: Book, draft: Book): Book {
  return { ...saved, status: draft.status, plannedYears: draft.plannedYears, tags: draft.tags, readings: draft.readings }
}

export function BookDialog({ book, ownerKey, drafts = null, initialReadingId, onClose, onSave, onEdit, onDelete }: Props) {
  const key = draftKey(ownerKey, book.id)
  const [sync] = useState(() => new DraftSync(key, book.id, drafts))
  const [draft, setDraft] = useState(sync.local.draft)
  const [cloudConflict, setCloudConflict] = useState<DraftVersion | null>(null)
  const [outdated, setOutdated] = useState(Boolean(draft && draft.base.revision !== book.revision))
  const [turnOnOpen] = useState(!outdated)
  const [base, setBase] = useState(book)
  const [value, setValue] = useState(() => draft && !outdated ? restoreFields(book, draft.book) : book)
  const [selectedId, setSelectedId] = useState(initialReadingId ?? draft?.readingId ?? value.readings.at(-1)?.id ?? '')
  const [tag, setTag] = useState('')
  const [planYear, setPlanYear] = useState(() => String(new Date().getFullYear()))
  const [busy, setBusy] = useState(false)
  const [panel, setPanel] = useState<'reading'|'edit'|'delete'>('reading')
  const manageTrigger = useRef<HTMLButtonElement | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState(draft && !outdated ? 'Rascunho recuperado neste aparelho.' : '')
  const dialog = useRef<HTMLDialogElement>(null)
  const currentBook = useRef(book)
  currentBook.current = book
  const selected = value.readings.find(r => r.id === selectedId) ?? value.readings.at(-1)
  useEffect(() => {
    sync.start(event => {
      if (event.kind === 'notice') { setMessage(event.message); return }
      if (event.kind === 'conflict') { setCloudConflict(event.version); return }
      const incoming = event.draft
      const saved = currentBook.current
      const stale = Boolean(incoming && incoming.base.revision !== saved.revision)
      setDraft(incoming)
      setBase(saved)
      setOutdated(stale)
      setValue(incoming && !stale ? restoreFields(saved, incoming.book) : saved)
      setSelectedId(initialReadingId ?? incoming?.readingId ?? saved.readings.at(-1)?.id ?? '')
      setMessage(incoming ? 'Rascunho recuperado para revisão.' : 'Ficha atual carregada.')
    })
    const online = () => { void sync.flush() }
    window.addEventListener('online', online)
    return () => { window.removeEventListener('online', online); sync.stop() }
  }, [sync, initialReadingId])
  useEffect(() => {
    const element = dialog.current!
    const previous = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    return () => {
      element.close()
      document.body.style.overflow = previousOverflow
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [])
  function edit(next: Book, id = selected?.id ?? '', original = base) {
    setValue(next)
    setError('')
    const nextDraft = {base:original, book:next, readingId:id}
    setDraft(nextDraft)
    const stored = sync.change(nextDraft)
    setMessage(stored ? 'Rascunho salvo neste aparelho.' : 'Armazenamento local indisponível. Mantenha a ficha aberta até salvar.')
  }
  function backToReading() {
    setPanel('reading')
    requestAnimationFrame(()=>manageTrigger.current?.focus())
  }
  const editMetadata:EditBook = async (original, metadata, file) => {
    const saved = await onEdit(original,metadata,file)
    const next = {...value, title:saved.title, author:saved.author, coverUrl:saved.coverUrl, revision:saved.revision}
    setBase(saved)
    if (JSON.stringify(value) !== JSON.stringify(base)) edit(next, selected?.id, saved)
    else { setValue(saved); setMessage('Dados do livro atualizados.') }
    backToReading()
    return saved
  }
  const deleteBook:DeleteBook = async original => {
    await onDelete(original)
    sync.stop()
    clearDraft(key)
  }
  async function close() {
    await sync.beforeClose()
    onClose()
  }
  function changeStatus(status: Book['status']) {
    const next = setStatus(value, status)
    const id = next.readings.at(-1)?.id ?? ''
    setSelectedId(id)
    edit(next, id)
  }
  function addTag() {
    const name = tag.trim()
    if (!name) return
    if (!value.tags.some(t => t.localeCompare(name, 'pt-BR', { sensitivity: 'base' }) === 0)) {
      if (value.tags.length >= 40) { setError('Use até 40 tags por livro.'); return }
      edit({ ...value, tags: [...value.tags, name] })
    }
    setTag('')
  }
  function updateReading(patch: Partial<Reading>) {
    if (!selected) return
    edit({ ...value, readings: value.readings.map(r => r.id === selected.id ? { ...r, ...patch } : r) })
  }
  function changePlan() {
    const year = Number(planYear)
    if (!/^\d{4}$/.test(planYear) || year < 1000) { setError('Informe um ano válido com quatro dígitos.'); return }
    const years = new Set(value.plannedYears)
    if (years.has(year)) years.delete(year)
    else years.add(year)
    edit({ ...value, plannedYears: [...years].sort((a, b) => a - b) })
  }
  async function save() {
    if (busy || outdated || cloudConflict) return
    const validation = value.readings.map(readingProblem).find(Boolean)
    if (validation) { setError(validation); return }
    if (value.readings.some(r => r.review.length > 30000)) {
      setError('A união dos rascunhos ultrapassou 30.000 caracteres. Revise o texto antes de salvar.')
      return
    }
    if (value.readings.some(r => r.finished !== null && (!r.finished ||
      r.days.some(day => day.slice(0, r.finished!.length) > r.finished!)))) {
      setError('A conclusão deve ficar no último dia de leitura ou depois dele.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await onSave(value)
      sync.change(null)
      await close()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar. Tente novamente.')
      setBusy(false)
    }
  }
  return <dialog className={'jr-dialog lunar-book' + (turnOnOpen ? ' lunar-book-opening' : '')} ref={dialog} aria-labelledby="jr-book-title"
    onCancel={event => { event.preventDefault(); if (!busy) { if(panel === 'reading') void close(); else backToReading() } }}>
    {panel !== 'reading' ? <BookManagement book={base} action={panel} busy={busy} setBusy={setBusy} onEdit={editMetadata}
      onDelete={deleteBook} onBack={backToReading}/> :
    <form className="jr-sheet lunar-reading-sheet" onSubmit={event => { event.preventDefault(); void save() }}>
      <header className="jr-book-head lunar-book-heading">
        <div className="jr-head-art" aria-hidden="true"><BookCover title={value.title} coverUrl={value.coverUrl}/></div>
        <div className="lunar-book-name"><p><BookOpen size={16} aria-hidden="true" />Ficha do livro</p><h2 id="jr-book-title">{value.title}</h2><span>{value.author}</span></div>
        <button className="jr-close" type="button" aria-label="Fechar ficha" disabled={busy} onClick={() => void close()}><X size={19} aria-hidden="true" /></button>
      </header>
      <div className="jr-body">
        {cloudConflict && <section className="jr-conflict" aria-label="Versões do rascunho">
          <h3>O rascunho mudou em outro acesso</h3>
          <p>A versão deste aparelho está guardada. Escolha o texto que deseja revisar antes de salvar a ficha.</p>
          {sync.local.draft && <button type="button" onClick={() => { setCloudConflict(null); sync.choose(true) }}>
            {cloudConflict.draft ? 'Reunir as duas versões' : 'Recuperar o texto deste aparelho'}
          </button>}
          <button type="button" onClick={() => { setCloudConflict(null); sync.choose(false) }}>
            {cloudConflict.draft ? 'Usar o rascunho da conta' : 'Usar a ficha salva'}
          </button>
        </section>}
        {!cloudConflict && outdated && draft && <section className="jr-conflict" aria-label="Recuperação do rascunho">
          <h3>A ficha foi atualizada em outro acesso</h3>
          <p>Restaure os campos editados neste aparelho. Se a mesma leitura foi iniciada ou a resenha mudou nos dois acessos, os textos serão reunidos para você revisar antes de salvar.</p>
          <button type="button" onClick={() => { setOutdated(false); setBase(book); edit(recoverDraft(draft, book), draft.readingId, book) }}>Restaurar meu rascunho</button>
          <button type="button" onClick={() => {
            setOutdated(false); setDraft(null); setBase(book); setValue(book); sync.change(null)
            setMessage('Ficha atual carregada.')
          }}>Descartar o rascunho</button>
        </section>}
        <fieldset className="jr-fields" disabled={busy || outdated || Boolean(cloudConflict)}>
          <legend className="jr-sr">Organização e leitura</legend>
          <div className="book-actions lunar-book-actions">
            <button type="button" ref={manageTrigger} onClick={()=>setPanel('edit')}><Pencil size={14} aria-hidden="true"/>Editar livro</button>
            <button type="button" onClick={()=>setPanel('delete')}><Trash2 size={14} aria-hidden="true"/>Excluir livro</button>
          </div>
          <div className="jr-two">
            <label>Situação na estante<select value={value.status} onChange={event => changeStatus(event.target.value as Book['status'])}>
              {Object.entries(statusLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
            </select></label>
            <div className="jr-field"><label htmlFor="jr-plan">Lista anual</label><div className="jr-inline">
              <input id="jr-plan" type="number" min="1000" max="9999" value={planYear} onChange={e => setPlanYear(e.target.value)} />
              <button type="button" onClick={changePlan}>{value.plannedYears.includes(Number(planYear)) ? 'Remover' : 'Incluir'}</button>
            </div></div>
          </div>
          {value.plannedYears.length > 0 && <p className="jr-meta">Na lista de {value.plannedYears.join(', ')}</p>}
          <div className="jr-field"><label htmlFor="jr-tag">Tags do livro</label>
            <div className="jr-inline"><input id="jr-tag" placeholder="Ex.: romance nacional" value={tag}
              maxLength={64} onChange={e => setTag(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag() } }} />
              <button type="button" onClick={addTag} disabled={!tag.trim()}>Adicionar</button></div>
            {value.tags.length > 0 && <div className="jr-chips">{value.tags.map(t => <button type="button" key={t}
              aria-label={'Remover tag ' + t} onClick={() => edit({ ...value, tags: value.tags.filter(v => v !== t) })}>{t} <span aria-hidden="true">×</span></button>)}</div>}
          </div>
          {selected && <section className="jr-record">
            <div className="jr-record-title"><h3>{value.readings.length > 1 ? 'Minhas leituras' : 'Minha leitura'}</h3>
              {value.status === 'read' && <button type="button" className="jr-link" onClick={() => changeStatus('rereading')}>Iniciar releitura</button>}
              {value.status === 'abandoned' && <button type="button" className="jr-link" onClick={() => changeStatus(value.readings.some(r=>r.finished) ? 'rereading' : 'reading')}>Retomar leitura</button>}
            </div>
            {value.readings.length > 1 && <label>Ficha da leitura<select value={selected.id} onChange={e => setSelectedId(e.target.value)}>
              {value.readings.map((r, index) => <option key={r.id} value={r.id}>{index + 1}ª leitura · {r.finished ? formattedDate(r.finished) : 'Em andamento'}</option>)}
            </select></label>}
            <ReadingEditor key={selected.id} reading={selected} update={updateReading} />
          </section>}
        </fieldset>
        {error && <p className="jr-error" role="alert">{error}</p>}
      </div>
      <footer className="jr-footer"><span role="status">{message}</span><button className="jr-primary" disabled={busy || outdated || Boolean(cloudConflict)}
        type="submit">{busy ? 'Salvando…' : 'Salvar ficha'}</button></footer>
    </form>}
  </dialog>
}
