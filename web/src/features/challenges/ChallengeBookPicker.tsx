import { useEffect, useId, useRef, useState } from 'react'
import { BookOpen } from 'lucide-react'
import type { Book } from '@contracts/contracts'

type Props = {
  books: Book[]
  title: string
  context: string
  initial: string
  allowMark: boolean
  busy: boolean
  error: string
  conflict: boolean
  onRefresh: () => void
  onSave: (id: string) => void
  onCancel: () => void
}

const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim()

export function ChallengeBookPicker({ books, title, context, initial, allowMark, busy, error, conflict, onRefresh, onSave, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [query, setQuery] = useState('')
  const [choice, setChoice] = useState(initial)
  const filter = normalize(query)
  const matches = books.filter(book => normalize(book.title).includes(filter))
  const chosen = books.find(book => book.id === choice)
  // Filtrar nunca altera a escolha que o leitor já preparou.
  const options = chosen && !matches.includes(chosen) ? [chosen, ...matches] : matches

  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])

  return <dialog ref={dialog} className="annual-book-picker" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!busy) onCancel() }}>
    <form onSubmit={event => { event.preventDefault(); if (!busy && !conflict && choice !== initial) onSave(choice) }}>
      <header><span className="annual-eyebrow"><BookOpen aria-hidden="true" size={15}/>{context}</span>
        <h2 id={titleId}>{title}</h2>
        <p>Escolha um livro da sua estante.{allowMark && ' Também dá para concluir esta casa sem vincular um livro.'}</p>
      </header>
      <div className="annual-picker-fields">
        {books.length > 0 && <label>Buscar na estante<input type="search" value={query} disabled={busy}
          placeholder="Digite o título" onChange={event => setQuery(event.target.value)} /></label>}
        <label>Vincular um livro da estante<select value={choice} disabled={busy} onChange={event => setChoice(event.target.value)}>
          <option value="">Deixar pendente</option>
          {allowMark && <option value="*">Marcar como concluído</option>}
          {choice && choice !== '*' && !chosen && <option value={choice} disabled>Livro indisponível</option>}
          {options.map(book => <option key={book.id} value={book.id}>{book.title}</option>)}
        </select></label>
        {!books.length && <p>Sua estante ainda está vazia. Adicione um livro à estante para vinculá-lo aqui.</p>}
        {filter && !matches.length && <p role="status">Nenhum livro encontrado. Experimente outro título.</p>}
        {error && <div role="alert"><p>{error}</p>
          {conflict && <button type="button" disabled={busy} onClick={onRefresh}>Ver versão atual</button>}
        </div>}
      </div>
      <footer><button type="button" disabled={busy} onClick={onCancel}>Cancelar</button>
        <button className="jr-primary" type="submit" disabled={busy || conflict || choice === initial}>{busy ? 'Aguarde…' : 'Confirmar'}</button></footer>
    </form>
  </dialog>
}
