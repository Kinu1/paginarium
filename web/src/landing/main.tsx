import { lazy, Suspense, useEffect, useRef, useState, type MouseEvent } from 'react'
import { accountEntry, publicAccountUrl, withoutAccountQuery, type PublicAccountMode } from '../features/account/accountRoutes'
import { createRoot } from 'react-dom/client'
import { ArrowRight, BookMarked, CalendarDays, Eye, LibraryBig, MoonStar, Trophy } from 'lucide-react'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/dm-sans/latin-700.css'
import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import '../styles.css'
import '../app/lunar.css'
import { Moons } from '../features/diary/MoonRating'
import './landing.css'

const PublicAccount = lazy(() => import('./PublicAccount'))
const accountHistoryKey = 'paginarium:landing-account'

const features = [
  { id: 'estante', number: '01', icon: LibraryBig, title: 'Estante e coleções', text: 'Separe os livros entre Quero ler, Lendo e Lidos. Encontre novas edições por título, autor ou ISBN e organize favoritos e a lista do ano.' },
  { id: 'calendario', number: '02', icon: CalendarDays, title: 'Ritmo e calendário', text: 'Registre páginas, porcentagem e dias de leitura. Veja no calendário quando leu e retome seu livro físico, e-book ou audiolivro.' },
  { id: 'resenhas', number: '03', icon: MoonStar, title: 'Resenhas e avaliação lunar', text: 'Dê notas em luas, escreva suas resenhas e volte ao histórico para rever suas impressões, inclusive nas releituras.' },
]

function Brand() {
  return <a className="lp-brand" href="#inicio" aria-label="Paginarium, início da página">
    <span className="lp-brand-icon"><img src="/marca/paginarium.svg" width="34" height="36" alt="" /></span>
    <span>Paginarium</span>
  </a>
}

const week = [
  { day: 2, read: true }, { day: 3, read: false }, { day: 4, read: true },
  { day: 5, read: false }, { day: 6, read: false }, { day: 7, read: true }, { day: 8, read: true },
]

function ReadingPreview() {
  return <figure className="lp-preview" aria-labelledby="preview-caption">
    <div className="lp-preview-card lp-preview-current">
      <div className="lp-preview-reading">
        <div className="lp-preview-top">
          <p><BookMarked size={15} aria-hidden="true" /> Lendo agora</p>
          <span className="lp-preview-percent">20%</span>
        </div>
        <strong>O atlas das marés</strong>
        <p>Helena Valença <span aria-hidden="true">·</span> 42 de 210 páginas</p>
        <div className="lp-preview-progress" role="meter" aria-label="Progresso de O atlas das marés" aria-valuemin={0} aria-valuemax={100} aria-valuenow={20}><span /></div>
      </div>
      <img className="lp-preview-cover" src="/capas/atlas.jpg" width="220" height="330" alt="" fetchPriority="high" />
    </div>
    <div className="lp-preview-details">
      <div className="lp-preview-card lp-preview-week">
        <div className="lp-preview-top"><p><CalendarDays size={15} aria-hidden="true" /> Ritmo da semana</p></div>
        <ol className="lp-week" aria-label="Dias de exemplo no calendário">
          {week.map(({ day, read }) => <li key={day} className={read ? 'lp-week-read' : undefined}><span className="lp-visually-hidden">{read ? 'Leitura registrada no dia ' : 'Sem registro no dia '}</span>{day}</li>)}
        </ol>
        <p>4 dias com leitura registrada</p>
      </div>
      <div className="lp-preview-card lp-preview-rating">
        <div className="lp-preview-top"><p><MoonStar size={15} aria-hidden="true" /> Última avaliação</p></div>
        <strong>A casa das peônias</strong>
        <div className="lp-preview-score"><span role="img" aria-label="4,5 de 5 luas"><Moons value={4.5} /></span><span aria-hidden="true">4,5</span></div>
      </div>
    </div>
    <figcaption id="preview-caption">Exemplos com livros da estante de demonstração.</figcaption>
  </figure>
}

function Landing() {
  const [mode, setMode] = useState(() => accountEntry(new URL(location.href)))
  const trigger = useRef<HTMLAnchorElement | null>(null)
  const wasOpen = useRef(Boolean(mode))

  useEffect(() => {
    function syncUrl() { setMode(accountEntry(new URL(location.href))) }
    window.addEventListener('popstate', syncUrl)
    return () => window.removeEventListener('popstate', syncUrl)
  }, [])
  useEffect(() => {
    if (!mode && wasOpen.current) {
      requestAnimationFrame(() => (trigger.current || document.querySelector<HTMLElement>('.lp-header-login'))?.focus({ preventScroll: true }))
    }
    wasOpen.current = Boolean(mode)
  }, [mode])

  function accountLink(next: PublicAccountMode) {
    return {
      href: publicAccountUrl(next),
      'aria-haspopup': 'dialog' as const,
      onClick(event: MouseEvent<HTMLAnchorElement>) {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        trigger.current = event.currentTarget
        history.pushState({ [accountHistoryKey]: true }, '', publicAccountUrl(next))
        setMode(next)
      },
    }
  }

  function closeAccount() {
    if (history.state?.[accountHistoryKey]) history.back()
    else {
      history.replaceState(history.state, '', withoutAccountQuery(location.pathname))
      setMode(null)
    }
  }

  return <div className="lp" id="inicio">
    <a className="lp-skip" href="#conteudo">Ir para o conteúdo</a>
    <header className="lp-header">
      <div className="lp-wrap lp-nav">
        <Brand />
        <nav className="lp-account-links" aria-label="Conta">
          <a className="lp-header-login" {...accountLink('entrar')}>Entrar</a>
          <a className="lp-button lp-button-gold" {...accountLink('criar')}>Criar conta</a>
        </nav>
      </div>
    </header>
    <main id="conteudo" tabIndex={-1}>
      <section className="lp-hero" aria-labelledby="landing-title">
        <div className="lp-wrap lp-hero-grid">
          <div className="lp-intro">
            <p className="lp-kicker"><MoonStar size={17} aria-hidden="true" /> Diário de leitura noturno</p>
            <h1 id="landing-title">Um lugar tranquilo <em>para ler e lembrar.</em></h1>
            <p className="lp-description">Organize sua estante, veja seu ritmo no calendário e guarde o que ficou de cada livro.</p>
            <div className="lp-actions">
              <a className="lp-button lp-button-primary" {...accountLink('criar')}><BookMarked size={18} aria-hidden="true" /> Começar meu diário</a>
              <a className="lp-button lp-button-outline" href="/app?modo=demo"><Eye size={18} aria-hidden="true" /> Explorar demonstração</a>
            </div>
            <p className="lp-note">A demonstração não exige conta.</p>
          </div>
          <ReadingPreview />
        </div>
      </section>
      <section className="lp-wrap lp-resources" id="recursos" aria-labelledby="features-title">
        <div className="lp-section-heading">
          <div><p className="lp-kicker">Seu diário, de ponta a ponta</p><h2 id="features-title">O essencial para o seu diário</h2></div>
          <p className="lp-section-intro">Encontre o próximo livro e volte às histórias que marcaram o seu ano.</p>
        </div>
        <div className="lp-features">
          {features.map(({ id, number, icon: Icon, title, text }) => <article key={id} id={id} className="lp-feature">
            <div className="lp-feature-top"><Icon size={23} strokeWidth={1.6} aria-hidden="true" /><span aria-hidden="true">{number}</span></div>
            <h3>{title}</h3>
            <p>{text}</p>
          </article>)}
        </div>
        <p className="lp-challenges"><Trophy size={19} aria-hidden="true" /><span><strong>Desafios literários</strong> <span className="lp-challenges-text">Experimente o bingo, o desafio de A a Z e o arco-íris de capas.</span></span></p>
      </section>
      <section className="lp-wrap lp-manifesto" id="diario" aria-labelledby="diary-title">
        <div className="lp-manifesto-content">
          <div><p className="lp-kicker">Feito para ler com calma</p><h2 id="diary-title">O livro acaba. <em>O que ele deixou fica.</em></h2></div>
          <p>Volte às leituras anteriores e às resenhas que você escreveu. Seu diário guarda o percurso, não só os títulos.</p>
        </div>
      </section>
      <section className="lp-wrap lp-start" aria-labelledby="start-title">
        <div className="lp-start-content">
          <div><h2 id="start-title">Pronto para abrir a primeira página?</h2><p>Crie sua conta para guardar suas leituras, ou explore a estante de demonstração.</p></div>
          <div className="lp-start-actions">
            <a className="lp-button lp-button-outline" {...accountLink('entrar')}>Já tenho conta</a>
            <a className="lp-button lp-button-primary" {...accountLink('criar')}>Criar minha conta <ArrowRight size={17} aria-hidden="true" /></a>
          </div>
        </div>
      </section>
    </main>
    <footer className="lp-wrap lp-footer"><Brand /><a href="/app?modo=demo">Modo demonstração</a></footer>
    {mode && <Suspense fallback={null}><PublicAccount mode={mode} onClose={closeAccount} /></Suspense>}
  </div>
}

// Compatibility for links shared before the diary moved from / to /app.
const entry = new URLSearchParams(location.search)
const legacyAppLink = location.pathname === '/' && !accountEntry(new URL(location.href)) && (
  entry.get('modo') === 'demo' || entry.get('colecao') === 'favoritos' || entry.get('colecao') === 'lista-do-ano'
)
if (legacyAppLink) {
  location.replace(`/app${location.search}${location.hash}`)
} else {
  createRoot(document.getElementById('root')!).render(<Landing />)
}
