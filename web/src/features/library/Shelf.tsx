import { useState } from 'react'
import {
  BookOpen,
  Bookmark,
  Check,
  ChevronDown,
  Heart,
  LibraryBig,
  Pause,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import type { Book } from '@contracts/contracts'
import { BookCover } from '@/components/books/BookCover'
import { Button } from '@/components/ui/button'
import { statusLabels } from '@/journal/readingLabels'
import { Moons } from '@/features/diary/MoonRating'
import { ShelfOverview } from './ShelfOverview'
import './shelf.css'

type Status = Book['status']
type Scope = 'all' | 'favorites' | 'planned'
const statusIcons = { want: Bookmark, reading: BookOpen, rereading: RotateCcw, read: Check, abandoned: Pause }
const scopes: Record<Scope, string> = {
  all: 'Meus livros',
  favorites: 'Meus favoritos',
  planned: 'Lista do ano',
}
const statusFilters = ['all', 'reading', 'rereading', 'want', 'read', 'abandoned'] as const
function filterLabel(value: (typeof statusFilters)[number]) {
  if (value === 'all') return 'Todos'
  if (value === 'read') return 'Lidos'
  if (value === 'abandoned') return 'Abandonados'
  return statusLabels[value]
}

export function Shelf({
  books,
  scope,
  onOpen,
  onAdd,
  onRegister,
  onCalendar,
  onChallenges,
  onCollection,
}: {
  books: Book[]
  scope: Scope
  onOpen: (book: Book, readingId?: string) => void
  onAdd: () => void
  onRegister: (book: Book, readingId?: string) => void
  onCalendar: () => void
  onChallenges: () => void
  onCollection: (scope: 'planned' | 'favorites') => void
}) {
  const [status, setStatus] = useState<Status | 'all'>('all')
  const [order, setOrder] = useState<'shelf' | 'az' | 'za'>('shelf')
  const [keyword, setKeyword] = useState('')
  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState(currentYear)
  const plannedYears = [...new Set([currentYear, year, ...books.flatMap((book) => book.plannedYears)])]
    .sort((a, b) => b - a)
  const inScope = books.filter(
    (book) =>
      scope === 'all' ||
      (scope === 'planned'
        ? book.plannedYears.includes(year)
        : book.readings.some((reading) => reading.favorite)),
  )
  const filtered = inScope.filter(
    (book) =>
      (status === 'all' || book.status === status) &&
      [book.title, book.author, ...book.tags].some((s) =>
        s.toLocaleLowerCase('pt-BR').includes(keyword.trim().toLocaleLowerCase('pt-BR')),
      ),
  )
  if (order !== 'shelf')
    filtered.sort((a, b) => (order === 'az' ? 1 : -1) * a.title.localeCompare(b.title, 'pt-BR'))
  return (
    <div className="lunar-library">
      {scope === 'all' && (
        <ShelfOverview books={books} onOpen={onOpen} onRegister={onRegister} onCalendar={onCalendar}
          onChallenges={onChallenges} onCollection={onCollection} />
      )}
      <section className="shelf-section" aria-labelledby="shelf-books-heading">
        <div className="section-line shelf-heading">
          <div className="section-title">
            <h2 id="shelf-books-heading">{scopes[scope]}</h2>
            <span aria-live="polite" aria-atomic="true">
              {filtered.length !== inScope.length && filtered.length + ' de '}{inScope.length} {inScope.length === 1 ? 'livro' : 'livros'}
            </span>
          </div>
          <div className="shelf-options">
            {scope === 'planned' && (
              <label className="sort-control">
                <span>Ano</span>
                <select aria-label="Ano da lista de leitura" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                  {plannedYears.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
                <ChevronDown size={14} />
              </label>
            )}
            <label className="sort-control">
              <span>Ordenar</span>
              <select
                aria-label="Ordenar livros"
                value={order}
                onChange={(e) => setOrder(e.target.value as typeof order)}
              >
                <option value="shelf">Da estante</option>
                <option value="az">Título A–Z</option>
                <option value="za">Título Z–A</option>
              </select>
              <ChevronDown size={14} />
            </label>
          </div>
        </div>
        <div className="shelf-tools">
          <div className="status-tabs" role="group" aria-label="Filtrar por status">
            {statusFilters.map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={status === value}
                onClick={() => setStatus(value)}
              >
                {filterLabel(value)}
              </button>
            ))}
          </div>
          <label className="shelf-status-select">
            <SlidersHorizontal aria-hidden="true" size={14} />
            <select aria-label="Filtrar por status" value={status} onChange={event => setStatus(event.target.value as typeof status)}>
              {statusFilters.map(value => <option key={value} value={value}>{value === 'all' ? 'Todos os status' : filterLabel(value)}</option>)}
            </select>
            <ChevronDown aria-hidden="true" size={12} />
          </label>
          <label className="shelf-search" htmlFor="search-shelf">
            <Search size={16} />
            <input
              id="search-shelf"
              type="search"
              aria-label="Filtrar sua estante por título, autor ou tag"
              placeholder="Filtrar estante"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </label>
        </div>
        {filtered.length > 0 ? (
          <div className="shelf-grid">
            {filtered.map((book) => {
              const Icon = statusIcons[book.status]
              const favorite = book.readings.some((reading) => reading.favorite)
              const rating = book.readings.filter(reading => reading.finished).at(-1)?.rating
              const ratingText = book.status === 'read' && rating != null ? rating.toLocaleString('pt-BR') : ''
              return (
                <button
                  type="button"
                  className="shelf-book"
                  key={book.id}
                  onClick={() => onOpen(book)}
                  aria-label={
                    ['Abrir ' + book.title, book.author, statusLabels[book.status], favorite && 'favorito', ratingText && ratingText + ' de 5 luas'].filter(Boolean).join(', ')
                  }
                >
                  <span className="shelf-cover-wrap">
                    <BookCover title={book.title} coverUrl={book.coverUrl} />
                    {favorite && (
                      <span className="favorite-pin" aria-label="Favorito">
                        <Heart size={12} fill="currentColor" />
                      </span>
                    )}
                  </span>
                  <strong>{book.title}</strong>
                  <span className="book-author">{book.author}</span>
                  <span className="shelf-book-meta">
                    <span className={'book-status st-' + book.status}><Icon size={13} />{statusLabels[book.status]}</span>
                    {ratingText && <span className="shelf-book-rating">
                      <Moons value={rating ?? null} />{ratingText}
                    </span>}
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          <div className="empty-shelf">
            <LibraryBig size={31} />
            <h3>
              {inScope.length
                ? 'Nenhum livro com esses filtros'
                : scope === 'all'
                  ? 'Sua estante começa aqui'
                  : scope === 'planned'
                    ? 'Sua lista do ano está vazia'
                    : 'Seus favoritos aparecerão aqui'}
            </h3>
            {inScope.length ? (
              <Button
                variant="outline"
                onClick={() => {
                  setStatus('all')
                  setKeyword('')
                }}
              >
                Limpar filtros
              </Button>
            ) : scope === 'all' ? (
              <Button onClick={onAdd}>Adicionar primeiro livro</Button>
            ) : (
              <p>
                {scope === 'planned'
                  ? 'Adicione livros à lista do ano pela ficha de cada livro.'
                  : 'Marque o coração ao concluir uma leitura.'}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
