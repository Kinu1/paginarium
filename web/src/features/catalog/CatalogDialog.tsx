import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Layers, LibraryBig, LoaderCircle, Plus, Search } from 'lucide-react'
import type { Book, CatalogBook, CatalogGroup } from '@contracts/contracts'
import type { Journal } from '@/journal/Journal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { BookCover } from '@/components/books/BookCover'
import { CoverEditor, checkedCoverUrl, originalCover, type CoverChoice } from '@/components/books/CoverEditor'
import { BookSource, GoogleAttribution } from './BookSource'
import { sameCatalogBook, sourceNames } from './catalogSource'
import './catalog.css'

interface Props {
  books: Book[]
  journal: Journal
  onSignIn?: () => void
  onOpenBook: (book: Book) => void
  onAdd: (book: CatalogBook, file?: File) => Promise<Book>
  onClose: () => void
}

export function CatalogDialog({ books, journal, onSignIn, onOpenBook, onAdd, onClose }: Props) {
  const resultId = useId()
  const [manual, setManual] = useState(false)
  const [query, setQuery] = useState('')
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [cover, setCover] = useState<CoverChoice>(originalCover)
  const [preparingCover, setPreparingCover] = useState(false)
  const [results, setResults] = useState<CatalogGroup[]>([])
  const [googleEnabled, setGoogleEnabled] = useState(false)
  const [searched, setSearched] = useState(false)
  const [searching, setSearching] = useState(false)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const [selectedWork, setSelectedWork] = useState<CatalogBook | null>(null)
  const [editionResults, setEditionResults] = useState<CatalogBook[]>([])
  const request = useRef(0)
  useEffect(() => {
    let live = true
    journal
      .catalogSources()
      .then(({ googleBooks }) => {
        if (live) setGoogleEnabled(googleBooks)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [journal])
  useEffect(
    () => () => {
      request.current++
    },
    [],
  )
  async function runSearch(event: FormEvent) {
    event.preventDefault()
    if (!query.trim()) return
    const current = ++request.current
    setSearching(true)
    setError('')
    setSearched(false)
    setResults([])
    setSelectedWork(null)
    try {
      const found = await journal.search(query.trim())
      if (current === request.current) {
        setResults(found)
        setSearched(true)
      }
    } catch (reason) {
      if (current === request.current)
        setError(reason instanceof Error ? reason.message : 'A busca ficou indisponível. Tente novamente.')
    } finally {
      if (current === request.current) setSearching(false)
    }
  }
  async function add(book: CatalogBook, file?: File) {
    const current = ++request.current
    setAdding(true)
    setError('')
    try {
      const saved = await onAdd(book, file)
      if (current === request.current) onOpenBook(saved)
    } catch (reason) {
      if (current === request.current)
        setError(
          'Não foi possível adicionar o livro à estante. ' +
            (reason instanceof Error && !(reason instanceof TypeError)
              ? reason.message
              : 'Confira a conexão e tente novamente.'),
        )
    } finally {
      if (current === request.current) setAdding(false)
    }
  }
  async function showEditions(book: CatalogBook) {
    const current = ++request.current
    setSelectedWork(book)
    setEditionResults([])
    setSearching(true)
    setError('')
    try {
      const editions = await journal.editions(book)
      if (current === request.current) setEditionResults(editions)
    } catch (reason) {
      if (current === request.current)
        setError(reason instanceof Error ? reason.message : 'Não foi possível carregar as edições.')
    } finally {
      if (current === request.current) setSearching(false)
    }
  }
  function switchMode(next: boolean) {
    request.current++
    setSearching(false)
    setManual(next)
    setError('')
  }
  const groups: CatalogGroup[] = selectedWork
    ? [
        {
          source: selectedWork.workKey?.startsWith('demo-') ? 'demo' : 'open-library',
          status: 'ok',
          books: editionResults,
        },
      ]
    : results
  const visibleGroups = groups.filter((group) => group.books.length > 0)
  const count = groups.reduce((sum, g) => sum + g.books.length, 0)
  const unavailable = groups.filter((g) => g.status === 'unavailable').map((g) => sourceNames[g.source])
  function addManual(event: FormEvent) {
    event.preventDefault()
    if (!title.trim() || !author.trim()) {
      setError('Preencha o título e a autoria.')
      return
    }
    let coverUrl: string | null = null
    try {
      if (cover.kind === 'url') coverUrl = checkedCoverUrl(cover.value)
    } catch (cause) {
      setError((cause as Error).message)
      return
    }
    void add(
      {
        title: title.trim(),
        author: author.trim(),
        coverUrl,
        editionKey: null,
        workKey: null,
      },
      cover.kind === 'file' ? cover.value : undefined,
    )
  }
  function emptyManualForm() {
    setTitle('')
    setAuthor('')
    setCover(originalCover)
    switchMode(true)
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="pg-dialog catalog-dialog">
        <DialogHeader className="catalog-heading">
          <span className="dialog-symbol">
            <LibraryBig size={23} />
          </span>
          <DialogTitle>{manual ? 'Adicionar manualmente' : 'Adicionar livro'}</DialogTitle>
          <DialogDescription>
            {manual
              ? 'Preencha os dados da sua edição.'
              : 'Digite o nome do livro para encontrar uma edição. Também dá para buscar por autor ou ISBN.'}
          </DialogDescription>
        </DialogHeader>
        {manual ? (
          <form className="stack-form" onSubmit={addManual}>
            <label htmlFor="manual-title">
              Título
              <Input
                id="manual-title"
                required
                maxLength={300}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label htmlFor="manual-author">
              Autoria
              <Input
                id="manual-author"
                required
                maxLength={300}
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
              />
            </label>
            <CoverEditor
              title={title}
              current={null}
              choice={cover}
              change={setCover}
              onBusy={setPreparingCover}
            />
            <Button type="submit" disabled={adding || preparingCover}>
              <Plus /> {adding ? 'Adicionando…' : 'Adicionar à estante'}
            </Button>
            <button
              type="button"
              className="text-action"
              disabled={adding || preparingCover}
              onClick={() => switchMode(false)}
            >
              <ArrowLeft size={15} /> Voltar à busca
            </button>
          </form>
        ) : (
          <>
            <form className="catalog-search" onSubmit={runSearch}>
              <label className="sr-only" htmlFor="catalog-query">
                Título, autor ou ISBN
              </label>
              <Input
                type="search"
                id="catalog-query"
                placeholder="Nome do livro"
                maxLength={180}
                required
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <Button type="submit" disabled={!query.trim() || searching || adding}>
                <Search /> Buscar
              </Button>
            </form>
            {onSignIn && (
              <div>
                <p className="result-count">A demonstração pesquisa livros fictícios.</p>
                <button type="button" className="text-action" onClick={onSignIn} disabled={adding}>
                  Entrar para buscar no catálogo completo
                </button>
              </div>
            )}
            {(googleEnabled || results.some((g) => g.source === 'google-books')) && <GoogleAttribution />}
            <button className="manual-link" type="button" disabled={adding} onClick={() => switchMode(true)}>
              <Plus size={17} /> Adicionar manualmente
            </button>
            {searching && (
              <p className="inline-notice" role="status">
                <LoaderCircle className="spin" size={17} /> Pesquisando edições…
              </p>
            )}
            {selectedWork && (
              <button
                className="text-action"
                disabled={adding}
                onClick={() => {
                  request.current++
                  setSelectedWork(null)
                  setError('')
                  setSearching(false)
                }}
              >
                <ArrowLeft size={15} /> Voltar aos resultados
              </button>
            )}
            {searched && !searching && !error && (
              <p className="result-count" role="status">
                {selectedWork
                  ? editionResults.length
                    ? 'Edições de ' + selectedWork.title
                    : 'Nenhuma outra edição disponível.'
                  : count
                    ? count + ' ' + (count === 1 ? 'resultado' : 'resultados')
                    : unavailable.length
                      ? 'Nenhuma edição encontrada nas fontes que responderam.'
                      : 'Nenhuma edição encontrada. Tente outra busca ou adicione o livro manualmente.'}
              </p>
            )}
            {unavailable.length > 0 && (
              <p role="status" className="inline-notice">
                Fontes indisponíveis: {unavailable.join(', ')}.
              </p>
            )}
            {visibleGroups.length > 1 && (
              <nav className="catalog-jump" aria-label="Ir para os resultados por fonte">
                {visibleGroups.map((group) => (
                  <button key={group.source} type="button"
                    onClick={() => document.getElementById(resultId + '-' + group.source)?.focus()}>
                    {sourceNames[group.source]} ({group.books.length})
                  </button>
                ))}
              </nav>
            )}
            {visibleGroups
              .map((g) => (
                <section key={g.source} id={resultId + '-' + g.source} tabIndex={-1}
                  className="catalog-group" aria-label={sourceNames[g.source]}>
                  <h3>{sourceNames[g.source]}</h3>
                  {g.source === 'google-books' && (
                    <p className="result-count">
                      Consulte o livro no Google Books ou cadastre sua edição manualmente.
                    </p>
                  )}
                  <ul className="result-list">
                    {g.books.map((book, i) => {
                      const existing = books.find((saved) => sameCatalogBook(saved, book))
                      return (
                        <li key={(book.editionKey || book.workKey || book.title) + i}>
                          {g.source === 'google-books' ? (
                            <div className="google-volume">
                              <BookCover title={book.title} coverUrl={book.coverUrl} />
                              <span className="result-info">
                                <strong>{book.title}</strong>
                                <span>{book.author}</span>
                              </span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={adding}
                              onClick={() => (existing ? onOpenBook(existing) : void add(book))}
                              aria-label={
                                (existing ? 'Abrir ficha de ' : 'Adicionar ') +
                                book.title +
                                ' de ' +
                                book.author
                              }
                            >
                              <BookCover title={book.title} coverUrl={book.coverUrl} />
                              <span className="result-info">
                                <strong>{book.title}</strong>
                                <span>{book.author}</span>
                                {existing && <small>Já está na sua estante · Abrir ficha</small>}
                                {book.editionKey?.startsWith('isbn:') && (
                                  <small>ISBN {book.editionKey.slice(5)}</small>
                                )}
                                {book.editionKey?.startsWith('/books/') && (
                                  <small>Edição {book.editionKey.split('/').at(-1)}</small>
                                )}
                              </span>
                              {existing ? <LibraryBig size={19} /> : <Plus size={19} />}
                            </button>
                          )}
                          <BookSource book={book} />
                          {g.source === 'google-books' && (
                            <button
                              type="button"
                              disabled={adding}
                              onClick={emptyManualForm}
                              className="edition-link"
                            >
                              <Plus size={14} /> Cadastrar minha edição manualmente
                            </button>
                          )}
                          {!selectedWork &&
                            book.workKey &&
                            (g.source === 'open-library' || g.source === 'demo') && (
                              <button
                                type="button"
                                disabled={adding}
                                className="edition-link"
                                onClick={() => void showEditions(book)}
                              >
                                <Layers size={14} /> Ver edições
                              </button>
                            )}
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ))}
          </>
        )}
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
