import { useEffect, useId, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { Book } from '@contracts/contracts'
import { BookCover } from '@/components/books/BookCover'

type Props = {
  title: string
  books: Book[]
  current?: string
  busy: boolean
  error: string
  onChoose: (id: string) => void
  onCancel: () => void
}
const normalize = (s:string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim()
const pageSize = 24

export function CompetitionBookPicker({ title, books, current, busy, error, onChoose, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [query,setQuery] = useState('')
  const [limit,setLimit] = useState(pageSize)
  const term = normalize(query)
  const matches = books.filter(b=>!term || normalize(b.title+' '+b.author).includes(term))
  useEffect(()=>{
    const node=dialog.current!
    node.showModal()
    return ()=>node.close()
  },[])
  return <dialog className="cup-book-dialog" ref={dialog} aria-labelledby={id+'-title'}
    onKeyDown={event=>{
      if (event.key!=='Escape') return
      // Um campo de busca nativo usa Esc para apagar o texto antes de fechar o diálogo.
      event.preventDefault(); event.stopPropagation()
      if (!busy) onCancel()
    }}
    onCancel={event=>{event.preventDefault(); if (!busy) onCancel()}}>
    <div className="cup-book-dialog-inner">
      <header><small>Livros da estante</small><h2 id={id+'-title'}>{title}</h2>
        <label>Buscar por título ou autor
          <input type="search" autoFocus value={query} disabled={busy} placeholder="Ex.: Machado de Assis"
            onChange={e=>{setQuery(e.target.value);setLimit(pageSize)}}/>
        </label>
      </header>
      <div className="cup-book-results" aria-busy={busy}>
        <p className="cup-book-count" role="status">{busy ? 'Salvando a escolha…' : !matches.length ? (
          term ? 'Nenhum livro encontrado. Tente outro título ou autor.' : 'Nenhum livro disponível para esta vaga.'
        ) : matches.length===1 ? '1 livro disponível' : matches.length+' livros disponíveis'}</p>
        {error && <p role="alert">{error}</p>}
        <ul aria-label="Opções de livros">{matches.slice(0,limit).map(book=>{
          const detailId=id+'-book-'+book.id
          return <li key={book.id}><button type="button" className="cup-book-option" disabled={busy}
            aria-label={'Escolher '+book.title} aria-describedby={detailId} onClick={()=>onChoose(book.id)}>
            <span className="cup-option-cover" aria-hidden="true"><BookCover title={book.title} coverUrl={book.coverUrl}/></span>
            <span className="cup-option-text"><strong>{book.title}</strong><span id={detailId}>
              <span>{book.author}</span>{current===book.id && <small>Selecionado neste mês</small>}
            </span></span>
            <ChevronRight size={16} aria-hidden="true"/>
          </button></li>
        })}</ul>
        {matches.length>limit && <button type="button" disabled={busy} onClick={()=>setLimit(n=>n+pageSize)}>Mostrar mais livros</button>}
      </div>
      <footer>{current && <button type="button" disabled={busy} className="cup-unset" onClick={()=>onChoose('')}>Deixar mês sem livro</button>}
        <button type="button" disabled={busy} onClick={onCancel}>Cancelar</button></footer>
    </div>
  </dialog>
}
