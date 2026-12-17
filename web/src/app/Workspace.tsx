import { createWorkspaceServices } from './createWorkspaceServices'
import { useLunarSounds } from './useLunarSounds'
import { useLibrary } from '@/features/library/useLibrary'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import type { AccountUser } from '@/features/account/accountApi'
import {
  BookMarked,
  Bookmark,
  CalendarDays,
  CircleHelp,
  CircleUserRound,
  Heart,
  History as HistoryIcon,
  LibraryBig,
  LoaderCircle,
  LogIn,
  MoonStar,
  Plus,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react'
import type { Book } from '@contracts/contracts'
import { CoverContext } from '@/components/books/BookCover'
import { BookDialog, History } from '@/features/diary'
import { ReadingConstellation } from '@/features/diary/ReadingConstellation'
import { usePendingDrafts } from '@/features/diary/usePendingDrafts'
import { CatalogDialog } from '@/features/catalog/CatalogDialog'
import { Shelf } from '@/features/library/Shelf'
import { booksInCollection, collectionYear, readShelfCollection, writeShelfCollection, type ShelfCollection, type ShelfScope } from '@/features/library/shelfCollection'
import { Button } from '@/components/ui/button'

const Challenges = lazy(async () => {
  const module = await import('@/features/challenges/Challenges')
  return { default: module.Challenges }
})

const pages = [
  { id: 'shelf', label: 'Estante', short: 'Estante', icon: LibraryBig },
  { id: 'history', label: 'Livros lidos', short: 'Lidos', icon: HistoryIcon },
  { id: 'activity', label: 'Dias de leitura', short: 'Calendário', icon: CalendarDays },
  { id: 'annual', label: 'Desafios', short: 'Desafios', icon: Trophy },
] as const
type Page = (typeof pages)[number]['id']
const titles: Record<Page, string> = { shelf: 'Minha estante', history: 'Livros lidos', activity: 'Dias de leitura', annual: 'Desafios' }
const dateLabel = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
}).format(new Date())

export function Workspace({ user, onAccount }: { user: AccountUser | null; onAccount: () => void }) {
  const owner = user?.uid
  const {journal, challenges, drafts} = useMemo(() => createWorkspaceServices(owner), [owner])
  const [page, setPage] = useState<Page>('shelf')
  const [collection, setCollection] = useState(() => readShelfCollection(window.location.search))
  const { scope } = collection
  const [dialog, setDialog] = useState<'catalog' | null>(null)
  const [selected, setSelected] = useState<{ id: string; readingId?: string; section?: 'reading' } | null>(null)
  usePendingDrafts(owner, drafts, selected?.id)
  const [toast, setToast] = useState('')
  const [showConstellation, setShowConstellation] = useState(false)
  const {books, loading, error, reload, add, save, editBook, deleteBook} = useLibrary(journal, message => {
    setShowConstellation(false)
    setToast(message)
  })
  const {enabled: soundsEnabled, toggleSounds, playSound} = useLunarSounds()
  const titleRef = useRef<HTMLHeadingElement>(null)
  const modalTrigger = useRef<HTMLElement | null>(null)
  const title = page === 'shelf' && scope !== 'all'
    ? (scope === 'favorites' ? 'Favoritos' : 'Lista do ano')
    : titles[page]
  useEffect(() => {
    document.title = title + ' · Paginarium'
  }, [title])
  useEffect(() => {
    function restoreCollection() {
      const next = readShelfCollection(window.location.search)
      if (next.scope === scope && collectionYear(next) === collectionYear(collection)) return
      setPage('shelf')
      setCollection(next)
      requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }))
    }
    window.addEventListener('popstate', restoreCollection)
    return () => window.removeEventListener('popstate', restoreCollection)
  }, [collection, scope])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 4500)
    return () => clearTimeout(timer)
  }, [toast])
  function navigate(target: Page, nextScope: ShelfScope = 'all') {
    if (target !== page || nextScope !== scope) void playSound('page')
    const next: ShelfCollection = nextScope === 'planned'
      ? { scope: nextScope, year: collectionYear(collection) }
      : { scope: nextScope }
    writeShelfCollection(next, 'pushState')
    setPage(target)
    setCollection(next)
    window.scrollTo(0, 0)
    requestAnimationFrame(() => titleRef.current?.focus())
  }
  function changePlannedYear(year: number) {
    const next: ShelfCollection = { scope: 'planned', year }
    writeShelfCollection(next, 'replaceState')
    setCollection(next)
  }
  function openCatalog() {
    modalTrigger.current = document.activeElement as HTMLElement
    setDialog('catalog')
  }
  function openBook(book: Book, readingId?: string, section?: 'reading') {
    void playSound('book')
    if (!dialog) modalTrigger.current = document.activeElement as HTMLElement
    setDialog(null)
    setSelected({ id: book.id, readingId, section })
  }
  async function saveReading(book: Book) {
    const prior = books.find(item => item.id === book.id)
    const completedIds = new Set(prior?.readings.filter(reading => reading.finished).map(reading => reading.id))
    const saved = await save(book)
    if (saved.readings.some(reading => reading.finished && !completedIds.has(reading.id))) {
      setShowConstellation(true)
      setToast('Leitura concluída e registrada.')
    }
    void playSound('saved')
    return saved
  }
  function closeModal() {
    setDialog(null)
    setSelected(null)
    requestAnimationFrame(() => {
      if (modalTrigger.current?.isConnected) modalTrigger.current.focus()
      else titleRef.current?.focus()
    })
  }
  const current = books.find((item) => item.id === selected?.id)
  const collectionBooks = booksInCollection(books, collection)
  const countRead = scope === 'all' ? books.filter(book => book.readings.some(reading => reading.finished)).length : 0
  const count = collectionBooks.length
  const countLabel = count + (count === 1 ? ' livro' : ' livros')
  const currentUser = user?.displayName || user?.email || 'Sua conta'
  return (
    <CoverContext.Provider value={journal}><div className="app-shell lunar-shell">
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <aside className="side">
        <button
          type="button"
          className="wordmark"
          onClick={() => navigate('shelf')}
          aria-label="Paginarium, abrir minha estante"
        >
          <img src="/marca/paginarium.svg" alt="" />
          <span>Paginarium</span>
        </button>
        <nav aria-label="Navegação principal" className="side-nav">
          {pages.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              key={id}
              aria-current={page === id && (id !== 'shelf' || scope === 'all') ? 'page' : undefined}
              onClick={() => navigate(id)}
            >
              <Icon size={20} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="side-collections">
          <h2>Coleções</h2>
          <button
            type="button"
            aria-pressed={scope === 'favorites' && page === 'shelf'}
            onClick={() => navigate('shelf', 'favorites')}
          >
            <Heart size={18} /> Favoritos
          </button>
          <button
            type="button"
            aria-pressed={scope === 'planned' && page === 'shelf'}
            onClick={() => navigate('shelf', 'planned')}
          >
            <Bookmark size={18} /> Lista do ano
          </button>
        </div>
        <div className="sidebar-account">
          <span className="account-avatar">{user ? <CircleUserRound /> : <MoonStar />}</span>
          <button type="button" onClick={onAccount}>
            <strong>{user ? currentUser : 'Demonstração'}</strong>
            <span>{user ? 'Gerenciar conta' : 'Entrar na minha conta'}</span>
          </button>
          <LogIn size={16} />
        </div>
      </aside>
      <main className="workspace" id="conteudo">
        <div className="utility-bar">
          <span className="mobile-brand">
            <img src="/marca/paginarium.svg" alt="" />
            Paginarium
          </span>
          <span className="journal-label">
            <BookMarked size={16} /> Meu diário de leitura
          </span>
          <div className="utility-right">
            <a className="lunar-about-link" href="/" aria-label="Conheça o Paginarium" title="Conheça o Paginarium">
              <CircleHelp size={20} aria-hidden="true" />
            </a>
            <time>
              <CalendarDays size={15} />
              {dateLabel}
            </time>
            <button className="lunar-sound-toggle" type="button" onClick={toggleSounds}
              aria-label="Sons do diário" aria-pressed={soundsEnabled} title={soundsEnabled ? 'Silenciar sons' : 'Ativar sons'}>
              {soundsEnabled ? <Volume2 size={19} aria-hidden="true" /> : <VolumeX size={19} aria-hidden="true" />}
              <span aria-hidden="true">Sons</span>
            </button>
            <button
              type="button"
              onClick={onAccount}
              aria-label={user ? 'Gerenciar conta' : 'Entrar na minha conta'}
            >
              <CircleUserRound size={22} />
            </button>
          </div>
        </div>
        <div className="page-body">
          <header className="page-header">
            <div>
              <h1 tabIndex={-1} ref={titleRef}>
                {title}
              </h1>
              {page === 'shelf' && (
                <p>
                  {loading
                    ? 'Carregando livros…'
                    : scope === 'all'
                      ? countLabel + ' na estante · ' + countRead + (countRead === 1 ? ' livro lido' : ' livros lidos')
                      : countLabel + ' na coleção'}
                </p>
              )}
            </div>
            <Button className="add-button" onClick={openCatalog}>
              <Plus /> Adicionar livro
            </Button>
          </header>
          {!user && (
            <button type="button" className="mobile-demo" onClick={onAccount}>
              <MoonStar size={14} /> Demonstração · Entrar na minha conta
            </button>
          )}
          {page === 'shelf' && (
            <div className="mobile-collections">
              <label htmlFor="collection-scope">Coleção</label>
              <select
                id="collection-scope"
                value={scope}
                onChange={(e) => navigate('shelf', e.target.value as ShelfScope)}
              >
                <option value="all">Todos os livros</option>
                <option value="favorites">Favoritos</option>
                <option value="planned">Lista do ano</option>
              </select>
            </div>
          )}
          {loading ? (
            <div className="workspace-notice" role="status">
              <LoaderCircle className="spin" /> Abrindo sua estante…
            </div>
          ) : error ? (
            <div className="workspace-notice" role="alert">
              <p>{error}</p>
              <Button variant="outline" onClick={reload}>
                Tentar novamente
              </Button>
            </div>
          ) : page === 'shelf' ? (
            <div key="shelf" className="lunar-view">
              <Shelf key={scope} books={books} inScope={collectionBooks} collection={collection}
                onYearChange={changePlannedYear} onOpen={openBook} onAdd={openCatalog}
                onRegister={(book, readingId) => openBook(book, readingId, 'reading')}
                onCalendar={() => navigate('activity')} onChallenges={() => navigate('annual')}
                onCollection={nextScope => navigate('shelf', nextScope)} />
            </div>
          ) : page === 'annual' ? (
            <div key="annual" className="lunar-view">
              <Suspense fallback={<div className="workspace-notice" role="status">Abrindo desafios…</div>}>
                <Challenges books={books} journal={journal} api={challenges} onAccount={onAccount} />
              </Suspense>
            </div>
          ) : null}
          {!loading && !error && <>
            <div className="lunar-view" hidden={page !== 'history'}><History mode="finished" books={books} onOpen={openBook} visible={page === 'history'} /></div>
            <div className="lunar-view" hidden={page !== 'activity'}><History mode="activity" books={books} onOpen={openBook} visible={page === 'activity'} /></div>
          </>}
        </div>
      </main>
      <nav className="mobile-nav" aria-label="Navegação no celular">
        {pages.map(({ id, short, icon: Icon }) => (
          <button
            type="button"
            key={id}
            aria-current={page === id ? 'page' : undefined}
            onClick={() => navigate(id)}
          >
            <Icon size={20} />
            {short}
          </button>
        ))}
      </nav>
      {dialog === 'catalog' && (
        <CatalogDialog books={books} journal={journal} onClose={closeModal} onOpenBook={openBook} onAdd={add}
          onSignIn={user ? undefined : () => { setDialog(null); onAccount() }} />
      )}
      {current && (
        <BookDialog
          key={(user?.uid || 'demo') + ':' + current.id}
          book={current}
          initialReadingId={selected?.readingId}
          initialSection={selected?.section}
          ownerKey={user?.uid || 'demo'}
          drafts={drafts}
          onClose={closeModal}
          onSave={saveReading}
          onEdit={editBook}
          onDelete={async book => { await deleteBook(book); closeModal() }}
        />
      )}
      {toast && (
        <div className={'toast' + (showConstellation ? ' lunar-completion-toast' : '')} role="status">
          {showConstellation && <ReadingConstellation />}
          {toast}
        </div>
      )}
    </div></CoverContext.Provider>
  )
}
