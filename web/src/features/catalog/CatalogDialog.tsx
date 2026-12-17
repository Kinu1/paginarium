import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Layers, LibraryBig, LoaderCircle, Plus, Search } from 'lucide-react'
import type { Book, CatalogBook, CatalogGroup, CatalogSource } from '@contracts/contracts'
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
  const queryInput = useRef<HTMLInputElement>(null)
  const manualTitle = useRef<HTMLInputElement>(null)
  const editionHeading = useRef<HTMLHeadingElement>(null)
  const [manual, setManual] = useState(false)
  const [query, setQuery] = useState('')
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [cover, setCover] = useState<CoverChoice>(originalCover)
  const [preparingCover, setPreparingCover] = useState(false)
  const [results, setResults] = useState<CatalogGroup[]>([])
  const [googleEnabled, setGoogleEnabled] = useState(false)
  const [googleMode, setGoogleMode] = useState(false)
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
  useEffect(() => {
    if (selectedWork) editionHeading.current?.focus()
  }, [selectedWork])
  useEffect(() => {
    if (manual) manualTitle.current?.focus()
    else queryInput.current?.focus()
  }, [manual])

  function clearSearch() {
    request.current++
    setSearching(false)
    setError('')
    setSearched(false)
    setResults([])
    setSelectedWork(null)
    setEditionResults([])
  }

  function changeSource(next: boolean) {
    clearSearch()
    setGoogleMode(next)
    queryInput.current?.focus()
  }

  async function runSearch(event: FormEvent) {
    event.preventDefault()
    if (!query.trim() || searching || adding) return
    clearSearch()
    const current = request.current
    setSearching(true)
    try {
      const found = await journal.search(query.trim(), googleMode ? 'google-books' : undefined)
      if (current === request.current) {
        setResults(found.filter((group) => (group.source === 'google-books') === googleMode))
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
      if (current === request.current)
        setEditionResults(
          book.editionKey
            ? [book, ...editions.filter((edition) => edition.editionKey !== book.editionKey)]
            : editions.length
              ? editions
              : [book],
        )
    } catch (reason) {
      if (current === request.current) {
        if (book.editionKey) setEditionResults([book])
        setError(reason instanceof Error ? reason.message : 'Não foi possível carregar as edições.')
      }
    } finally {
      if (current === request.current) setSearching(false)
    }
  }
  function switchMode(next: boolean) {
    request.current++
    setSearching(false)
    setSelectedWork(null)
    setEditionResults([])
    setManual(next)
    setError('')
  }
  const unavailable = results.filter((group) => group.status === 'unavailable').map((group) => sourceNames[group.source])
  const rows: { source: CatalogSource; book: CatalogBook; matchedIsbn?: string }[] = selectedWork
    ? editionResults.map((book) => ({ book, source: 'open-library' }))
    : results.flatMap(({ source, books, matchedIsbn }) => books.map((book) => ({ source, book, matchedIsbn })))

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
          <DialogTitle>{manual ? 'Adicionar manualmente' : googleMode ? 'Consultar Google Books' : 'Adicionar livro'}</DialogTitle>
          <DialogDescription>
            {manual
              ? 'Preencha os dados da sua edição.'
              : googleMode
                ? 'Enviamos o termo pesquisado ao Google Books. Os resultados servem apenas para consulta.'
                : 'Busque por título, autor ou ISBN. Escolha a edição que você quer na sua estante.'}
          </DialogDescription>
        </DialogHeader>
        {manual ? (
          <form className="stack-form" onSubmit={addManual}>
            <label htmlFor="manual-title">
              Título
              <Input
                ref={manualTitle}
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
            {googleMode && (
              <button className="text-action catalog-nav-action" type="button" disabled={adding} onClick={() => changeSource(false)}>
                <ArrowLeft size={15} /> Voltar à busca principal
              </button>
            )}
            <div className="catalog-search-area">
              <form className="catalog-search" onSubmit={runSearch}>
                <label className="sr-only" htmlFor={resultId + '-query'}>
                  Título, autor ou ISBN
                </label>
                <Input
                  ref={queryInput}
                  type="search"
                  id={resultId + '-query'}
                  placeholder="Título, autor ou ISBN"
                  maxLength={180}
                  required
                  disabled={adding}
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    clearSearch()
                  }}
                />
                <Button type="submit" disabled={!query.trim() || searching || adding}>
                  <Search /> Buscar
                </Button>
              </form>
              {googleMode && <GoogleAttribution />}
            </div>
            {onSignIn && (
              <div>
                <p className="result-count">A demonstração pesquisa livros fictícios.</p>
                <button type="button" className="text-action" onClick={onSignIn} disabled={adding}>
                  Entrar para buscar no catálogo completo
                </button>
              </div>
            )}
            {selectedWork && (
              <div className="catalog-edition-heading">
                <button
                  className="text-action catalog-nav-action"
                  type="button"
                  disabled={adding}
                  onClick={() => {
                    request.current++
                    setSelectedWork(null)
                    setEditionResults([])
                    setError('')
                    setSearching(false)
                    queryInput.current?.focus()
                  }}
                >
                  <ArrowLeft size={15} /> Voltar aos resultados
                </button>
                <h3 ref={editionHeading} tabIndex={-1}>Edições de {selectedWork.title}</h3>
              </div>
            )}
            {searching && (
              <p className="inline-notice" role="status">
                <LoaderCircle className="spin" size={17} />
                {selectedWork ? 'Carregando edições…' : 'Buscando livros…'}
              </p>
            )}
            {searched && !searching && !error && (
              <p className="result-count" role="status">
                {selectedWork
                  ? rows.some(({ book }) => book.editionKey)
                    ? 'Escolha a edição que você quer adicionar.'
                    : 'Nenhuma edição específica encontrada.'
                  : rows.length
                    ? rows.length + ' ' + (rows.length === 1 ? 'resultado' : 'resultados')
                    : unavailable.length
                      ? 'Nenhuma edição encontrada nas fontes que responderam.'
                      : 'Nenhuma edição encontrada. Tente outra busca ou adicione o livro manualmente.'}
              </p>
            )}
            {!selectedWork && unavailable.length > 0 && (
              <p role="status" className="inline-notice">
                Fontes indisponíveis: {unavailable.join(', ')}.
              </p>
            )}
            {rows.length > 0 && (
              <ul className="result-list" aria-label={selectedWork ? 'Edições disponíveis' : googleMode ? 'Resultados da busca no Google Books' : 'Resultados da busca'}>
                {rows.map(({ source, book, matchedIsbn }, i) => {
                  const existing = books.find((saved) => sameCatalogBook(saved, book))
                  const chooseEdition = !matchedIsbn && !selectedWork && source === 'open-library' && book.workKey
                  const action = existing
                    ? 'Abrir ficha'
                    : chooseEdition
                      ? 'Escolher edição'
                      : selectedWork && !book.editionKey
                        ? 'Adicionar sem escolher edição'
                        : 'Adicionar à estante'
                  return (
                    <li key={source + (book.editionKey || book.workKey || book.title) + i}>
                      <div className="catalog-result">
                        <BookCover title={book.title} coverUrl={book.coverUrl} />
                        <div className="result-info">
                          <strong>{book.title}</strong>
                          <span>{book.author}</span>
                          {existing && <small>Já está na sua estante</small>}
                          {matchedIsbn ? (
                            <small className="catalog-exact-isbn">ISBN exato: {matchedIsbn}</small>
                          ) : source !== 'google-books' && book.editionKey?.startsWith('isbn:') && (
                            <small>ISBN {book.editionKey.slice(5)}</small>
                          )}
                          {selectedWork && book.editionKey?.startsWith('/books/') && (
                            <small>Edição {book.editionKey.split('/').at(-1)}</small>
                          )}
                          {source !== 'google-books' && <BookSource book={book} />}
                        </div>
                      </div>
                      <div className="catalog-result-actions">
                        {source === 'google-books' ? (
                          <BookSource book={book} prominent />
                        ) : (
                          <Button
                            type="button"
                            variant={existing ? 'outline' : 'default'}
                            disabled={adding}
                            onClick={() => {
                              if (existing) onOpenBook(existing)
                              else if (chooseEdition) void showEditions(book)
                              else void add(book)
                            }}
                            aria-label={action + ' ' + book.title + ' de ' + book.author +
                              (selectedWork && book.editionKey ? ', ' + book.editionKey.split('/').at(-1) : '')}
                          >
                            {existing ? <LibraryBig /> : chooseEdition ? <Layers /> : <Plus />}
                            {action}
                          </Button>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
            <div className="catalog-alternatives">
              <button
                className="manual-link"
                type="button"
                disabled={adding}
                onClick={googleMode ? emptyManualForm : () => switchMode(true)}
              >
                <Plus size={17} /> Adicionar manualmente
              </button>
              {!googleMode && googleEnabled && (
                <button className="text-action catalog-nav-action" type="button" disabled={adding} onClick={() => changeSource(true)}>
                  <Search size={15} /> Consultar no Google Books
                </button>
              )}
            </div>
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
