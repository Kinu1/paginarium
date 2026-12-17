import { useEffect, useRef, useState } from 'react'
import { BookMarked, BookOpen, CalendarDays, Pencil, PenLine, Trash2, X } from 'lucide-react'
import type { Book, Reading } from '@contracts/contracts'
import { ReadingEditor } from './ReadingEditor'
import { clearDraft, draftKey, recoverDraft } from './draft'
import type { DraftVersion } from '@contracts/drafts'
import type { DraftsApi } from './draftApi'
import { DraftSync } from './draftSync'
import { changeDraftStatus, formattedDate, setStatus } from './model'
import { changeProgressChoice, initialProgressChoices, type EbookProgressMode, type ProgressChoices } from './readingProgress'
import { formats, statusLabels } from '@/journal/readingLabels'
import { readingProblem } from '@/journal/reading'
import { BookCover } from '@/components/books/BookCover'
import { BookManagement, type DeleteBook, type EditBook } from './BookManagement'
import './reading-sheet.css'

interface Props {
  book: Book
  ownerKey: string
  drafts?: DraftsApi | null
  initialReadingId?: string
  initialSection?: 'reading'
  onClose: () => void
  onSave: (book: Book) => Promise<Book>
  onEdit: EditBook
  onDelete: DeleteBook
}

function restoreFields(saved: Book, draft: Book): Book {
  return { ...saved, status: draft.status, plannedYears: draft.plannedYears, tags: draft.tags, readings: draft.readings }
}

export function BookDialog({ book, ownerKey, drafts = null, initialReadingId, initialSection, onClose, onSave, onEdit, onDelete }: Props) {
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
  const deleteTrigger = useRef<HTMLButtonElement | null>(null)
  const statusField = useRef<HTMLSelectElement>(null)
  const record = useRef<HTMLElement>(null)
  const progressChoices = useRef(new Map<string, ProgressChoices>())
  const [error, setError] = useState('')
  const [message, setMessage] = useState(draft && !outdated ? 'Rascunho recuperado neste aparelho.' : '')
  const dialog = useRef<HTMLDialogElement>(null)
  const currentBook = useRef(book)
  currentBook.current = book
  const selected = value.readings.find(r => r.id === selectedId) ?? value.readings.at(-1)
  const progress = selected?.progressPercent
  const showProgress = progress != null && progress >= 0 && progress <= 100
  const pages = selected?.format !== 'audio' && selected?.currentPage != null && selected.totalPages != null
    ? selected.currentPage + ' de ' + selected.totalPages + ' páginas' : null
  const currentPage = selected?.format !== 'audio' ? selected?.currentPage : null
  function goToReading() {
    const progressSection = record.current?.querySelector<HTMLElement>('[data-reading-progress]')
    const target = window.matchMedia('(pointer: coarse)').matches ? '[data-progress-title]' : '[data-progress-input]'
    const field = progressSection?.querySelector<HTMLElement>(target) ?? statusField.current
    if (!field || field.matches(':disabled') || field.closest('fieldset:disabled')) return
    field.focus({ preventScroll: true })
    const section = progressSection ?? field.closest('section')
    section?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
  useEffect(() => {
    sync.start(event => {
      if (event.kind === 'notice') { setMessage(event.message); return }
      if (event.kind === 'conflict') { setCloudConflict(event.version); return }
      const incoming = event.draft
      progressChoices.current.clear()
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
  useEffect(() => {
    if (initialSection !== 'reading') return
    const frame = requestAnimationFrame(goToReading)
    return () => cancelAnimationFrame(frame)
  }, [initialSection])
  function edit(next: Book, id = selected?.id ?? '', original = base) {
    setValue(next)
    setError('')
    const nextDraft = {base:original, book:next, readingId:id}
    setDraft(nextDraft)
    const stored = sync.change(nextDraft)
    setMessage(stored ? 'Rascunho salvo neste aparelho.' : 'Armazenamento local indisponível. Mantenha a ficha aberta até salvar.')
  }
  function backToReading() {
    const trigger = panel === 'delete' ? deleteTrigger : manageTrigger
    setPanel('reading')
    requestAnimationFrame(() => trigger.current?.focus())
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
  function changeStatus(status: Book['status'], explicitRereading = false) {
    const next = explicitRereading ? setStatus(value, status) : changeDraftStatus(value, base, status)
    if (next === value) return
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
  function choicesFor(readingId: string) {
    return progressChoices.current.get(readingId)
      ?? initialProgressChoices(base.readings.find(reading => reading.id === readingId))
  }
  function updateReading(patch: Partial<Reading>, mode?: EbookProgressMode) {
    if (!selected) return
    if (mode) {
      const previous = choicesFor(selected.id)
      progressChoices.current.set(selected.id, { ...previous, ebookMode: mode })
    }
    edit({ ...value, readings: value.readings.map(r => r.id === selected.id ? { ...r, ...patch } : r) })
  }
  function updateProgressChoice(format: Reading['format'], mode?: EbookProgressMode) {
    if (!selected) return
    const next = changeProgressChoice(selected, choicesFor(selected.id), format, mode)
    progressChoices.current.set(selected.id, next.choices)
    updateReading(next.progress)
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
      <div className="stitch-sheet-scroll">
        <header className="jr-book-head lunar-book-heading">
          <div className="jr-head-art" aria-hidden="true"><BookCover title={value.title} coverUrl={value.coverUrl}/></div>
          <div className="lunar-book-name">
            <p className="stitch-book-meta"><span>{statusLabels[value.status]}</span>
              {selected && <span>{formats[selected.format]}</span>}</p>
            <h2 id="jr-book-title">{value.title}</h2>
            <span className="stitch-author">{value.author}</span>
            {showProgress ? <div className="stitch-book-progress">
              <div><span>{pages ?? 'Progresso da leitura'}</span><strong>{progress.toLocaleString('pt-BR')}%</strong></div>
              <progress aria-label="Progresso desta leitura" value={progress} max={100} />
            </div> : selected?.finished ? <p className="stitch-book-finished"><CalendarDays size={14} aria-hidden="true" />
              Concluído em {formattedDate(selected.finished)}</p>
              : currentPage != null && <p className="stitch-book-finished"><BookOpen size={14} aria-hidden="true" />Página {currentPage}</p>}
            <button className="stitch-register" type="button" disabled={busy || outdated || Boolean(cloudConflict)} onClick={goToReading}>
              <PenLine size={16} aria-hidden="true" />Registrar leitura
            </button>
          </div>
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
              progressChoices.current.clear()
              setOutdated(false); setDraft(null); setBase(book); setValue(book); sync.change(null)
              setMessage('Ficha atual carregada.')
            }}>Descartar o rascunho</button>
          </section>}
          <fieldset className={'jr-fields stitch-book-layout' + (selected ? ' has-reading' : '')} disabled={busy || outdated || Boolean(cloudConflict)}>
            <legend className="jr-sr">Organização e leitura</legend>
            {selected && <section className="jr-record" ref={record} aria-labelledby="jr-record-title">
              <div className="jr-record-title"><h3 id="jr-record-title" className="stitch-card-title"><BookOpen size={19} aria-hidden="true" />
                {value.readings.length > 1 ? 'Minhas leituras' : 'Minha leitura'}</h3>
                {value.status === 'read' && <button type="button" className="jr-link" onClick={() => changeStatus('rereading', true)}>Iniciar releitura</button>}
                {value.status === 'abandoned' && <button type="button" className="jr-link" onClick={() => changeStatus(value.readings.some(r=>r.finished) ? 'rereading' : 'reading')}>Retomar leitura</button>}
              </div>
              {value.readings.length > 1 && <label>Ficha da leitura<select value={selected.id} onChange={e => setSelectedId(e.target.value)}>
                {value.readings.map((r, index) => <option key={r.id} value={r.id}>{index + 1}ª leitura · {r.finished ? formattedDate(r.finished) : 'Em andamento'}</option>)}
              </select></label>}
              <ReadingEditor key={selected.id} reading={selected} update={updateReading} onProgressChoice={updateProgressChoice}
                emptyEbookMode={progressChoices.current.get(selected.id)?.ebookMode} />
            </section>}
            <section className="stitch-card stitch-organization" aria-labelledby="jr-organization-title">
              <h3 className="stitch-card-title" id="jr-organization-title"><BookMarked size={19} aria-hidden="true" />Na estante</h3>
              <div className="stitch-organize-fields">
                <label>Situação na estante<select ref={statusField} value={value.status} onChange={event => changeStatus(event.target.value as Book['status'])}>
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
              <div className="book-actions lunar-book-actions">
                <button type="button" ref={manageTrigger} onClick={()=>setPanel('edit')}><Pencil size={14} aria-hidden="true"/>Editar livro</button>
                <button type="button" ref={deleteTrigger} onClick={()=>setPanel('delete')}><Trash2 size={14} aria-hidden="true"/>Excluir livro</button>
              </div>
            </section>
          </fieldset>
          {error && <p className="jr-error" role="alert">{error}</p>}
        </div>
      </div>
      <footer className="jr-footer"><span role="status">{message}</span>
        <div className="stitch-footer-actions"><button type="button" className="stitch-dismiss" disabled={busy} onClick={() => void close()}>Fechar</button>
          <button className="jr-primary" disabled={busy || outdated || Boolean(cloudConflict)}
            type="submit">{busy ? 'Salvando…' : 'Salvar ficha'}</button></div>
      </footer>
    </form>}
  </dialog>
}
