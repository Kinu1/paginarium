import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, BookOpen, ChevronLeft, ListChecks, Plus, Users } from 'lucide-react'
import type { Book } from '@contracts/contracts'
import type { ChallengeFormat, ChallengeRules, PersonalChallenge, TemplatePage } from '@contracts/challenges'
import type { Journal } from '@/journal/Journal'
import { Annual } from './Annual'
import { CompetitionPanel } from './Competition'
import type { ChallengesApi } from './challengesApi'
import { ChallengeEditor, formatNames, itemName } from './ChallengeEditor'
import { BookCover } from '@/components/books/BookCover'
import './community.css'
import './lunar-challenges.css'

type Tab = 'mine' | 'community' | 'create'
type Props = { books: Book[]; journal: Journal; api: ChallengesApi | null; onAccount: () => void }

function PersonalChallenges({ challenges, onOpen }: { challenges: PersonalChallenge[]; onOpen: (id: string) => void }) {
  const entries = challenges.map(challenge => {
    const { items, format } = challenge.rules
    const done = items.filter(item => Boolean(challenge.progress[item.key])).length
    const group = format === 'competition' ? 'Competições' : done === items.length && done > 0 ? 'Concluídos' : 'Em andamento'
    return { challenge, done, total: items.length, group }
  })
  return <section className="personal-challenges" aria-label="Desafios pessoais">
    <h2>Desafios pessoais</h2>
    {['Em andamento', 'Concluídos', 'Competições'].map(group => {
      const rows = entries.filter(entry => entry.group === group)
      if (!rows.length) return null
      return <section className="personal-group" key={group}>
        <h3>{group}</h3>
        <div className="challenge-cards">{rows.map(({ challenge, done, total }) =>
          <button type="button" className="challenge-card personal-card" key={challenge.id} id={'personal-challenge-' + challenge.id} onClick={() => onOpen(challenge.id)}>
            <span className="personal-card-heading"><strong>{challenge.rules.name}</strong><ArrowUpRight aria-hidden="true" size={17}/></span>
            <small>{formatNames[challenge.rules.format]} · {challenge.published ? 'Modelo publicado' : 'Privado'}</small>
            {total > 0 && <span className="personal-card-progress">
              <progress aria-label={'Progresso de ' + challenge.rules.name} value={done} max={total}/><span>{done}/{total}</span>
            </span>}
          </button>)}</div>
      </section>
    })}
  </section>
}

export function Challenges({ books, journal, api, onAccount }: Props) {
  const [tab, setTab] = useState<Tab>('mine')
  const [mine, setMine] = useState<PersonalChallenge[]>([])
  const [active, setActive] = useState('')
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const [format, setFormat] = useState<ChallengeFormat | ''>('')
  const [page, setPage] = useState(1)
  const [catalog, setCatalog] = useState<TemplatePage | null>(null)
  const detailTitle = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!api || tab !== 'mine') return
    let active = true
    api.listMine()
      .then(items => { if (active) setMine(items) }).catch(reason => { if (active) setError(reason.message) })
    return () => { active = false }
  }, [api, tab, reload])
  useEffect(() => {
    if (!api || tab !== 'community') return
    let active = true
    setCatalog(null)
    api.listTemplates(page, format)
      .then(result => { if (active) setCatalog(result) }).catch(reason => { if (active) setError(reason.message) })
    return () => { active = false }
  }, [api, tab, format, page, reload])
  const current = mine.find(c => c.id === active)
  useEffect(() => {
    if (active && !editing) detailTitle.current?.focus()
  }, [active, editing])
  function navigate(next: Tab) {
    setTab(next); setActive(''); setEditing(false); setError('')
  }
  async function save(operation: (gateway: ChallengesApi) => Promise<PersonalChallenge>) {
    if (!api) return
    setError(''); setBusy(true)
    try {
      const saved = await operation(api)
      setMine(items => [saved, ...items.filter(c => c.id !== saved.id)])
      setActive(saved.id); setEditing(false); setTab('mine')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível salvar o desafio.') }
    finally { setBusy(false) }
  }
  function saveRules(rules: ChallengeRules) {
    if (!current) return void save(gateway => gateway.create(rules))
    const keys = new Set(rules.items.map(i => i.key))
    const progress = Object.fromEntries(Object.entries(current.progress).filter(([k]) => keys.has(k)))
    void save(gateway => gateway.update(current, rules, progress))
  }
  function setItem(key: string, value: string) {
    if (!current) return
    const progress = { ...current.progress }
    if (value) progress[key] = value
    else delete progress[key]
    void save(gateway => gateway.update(current, current.rules, progress))
  }
  return <section className="annual community lunar-challenges"><nav className="an-tabs challenge-navigation" aria-label="Área de desafios">
    {([['mine','Meus desafios',ListChecks],['community','Comunidade',Users],['create','Criar desafio',Plus]] as const).map(([id, text, Icon]) =>
      <button type="button" key={id} disabled={busy} aria-pressed={tab === id} onClick={() => navigate(id)}><Icon aria-hidden="true" size={16}/>{text}</button>)}
  </nav>
    {error && <p role="alert">{error} <button onClick={() => {
      setEditing(false); setError(''); setReload(n => n + 1)
    }}>{editing ? 'Descartar minhas alterações e carregar a versão atual' : 'Atualizar desafios'}</button></p>}
    {!api && tab !== 'mine' ? <div className="challenge-card challenge-account"><BookOpen aria-hidden="true" size={24}/><p>Entre na sua conta para criar e copiar desafios.</p><button onClick={onAccount}>Entrar na minha conta</button></div>
      : tab === 'create' || editing ? <ChallengeEditor key={current?.id ?? 'new'} initial={current} busy={busy} onSave={saveRules} cancel={() => { setEditing(false); setTab('mine') }}/>
      : tab === 'community' ? <>
        <label className="challenge-filter">Filtrar por formato<select value={format} onChange={e => {setFormat(e.target.value as typeof format); setPage(1)}}>
          <option value="">Todos os formatos</option>{Object.entries(formatNames).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select></label>
        {!catalog ? !error && <p role="status">Abrindo comunidade…</p> : <>
          {catalog.items.length === 0 && <p>Nenhum modelo publicado para este filtro.</p>}
          <div className="challenge-cards">{catalog.items.map(t => <article className="challenge-card" key={t.id}>
            <small>{formatNames[t.rules.format]}</small><h2>{t.rules.name}</h2><p>{t.rules.description}</p>
            <details><summary>Ver regras</summary><p>{t.rules.instructions}</p>
              <ol>{t.rules.items.map(i => <li key={i.key}>{i.label}</li>)}</ol>
            </details><button disabled={busy} onClick={() => void save(gateway => gateway.copyTemplate(t.id))}>Copiar desafio</button>
          </article>)}</div>
          {catalog.total > catalog.pageSize && <nav className="challenge-actions" aria-label="Páginas da comunidade">
            <button disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</button>
            <span>Página {page} de {Math.ceil(catalog.total / catalog.pageSize)}</span>
            <button disabled={page * catalog.pageSize >= catalog.total} onClick={() => setPage(page + 1)}>Próxima</button>
          </nav>}
        </>}
      </> : current ? <article className="challenge-detail">
        <button className="challenge-back" onClick={() => {
          navigate('mine')
          requestAnimationFrame(() => document.getElementById('personal-challenge-' + current.id)?.focus())
        }} disabled={busy}><ChevronLeft size={16} aria-hidden="true"/> Voltar aos meus desafios</button>
        <h2 tabIndex={-1} ref={detailTitle}>{current.rules.name}</h2><p>{formatNames[current.rules.format]} · {current.published ? 'Modelo publicado' : 'Privado'}</p>
        <p>{current.rules.description}</p><p>{current.rules.instructions}</p>
        <div className="challenge-actions"><button disabled={busy} onClick={() => setEditing(true)}>Editar desafio</button>
          <button disabled={busy} onClick={() => void save(gateway => gateway.setPublished(current, !current.published))}>
            {current.published ? 'Retirar da comunidade' : 'Publicar modelo na comunidade'}
          </button></div>
        <small>A comunidade vê o modelo e as regras. Suas escolhas de livros e seu progresso são privados.</small>
        {current.rules.format === 'competition' ? <CompetitionPanel key={current.id} books={books} api={api} challenge={{ id: current.id, revision: current.revision, name: current.rules.name }} onStarted={() => setReload(n=>n+1)}/>
          : <div className={'challenge-progress format-' + current.rules.format}>{current.rules.items.map((item, i) => {
            const value = current.progress[item.key] ?? ''
            const book = books.find(b => b.id === value)
            return <div className={'challenge-progress-item' + (value ? ' is-complete' : '')} key={item.key}><small>{itemName(current.rules.format, item.key, i)}</small>
              <label>{item.label}<select value={value} disabled={busy} onChange={e => setItem(item.key, e.target.value)}>
                <option value="">Pendente</option><option value="*">Concluído</option>
                {books.map(b => <option key={b.id} value={b.id}>{b.title}</option>)}
              </select></label>{book && <span className="an-book"><span className="an-cover" aria-hidden="true"><BookCover title={book.title} coverUrl={book.coverUrl}/></span>{book.title}</span>}
            </div>
          })}{current.rules.format === 'bingo' && <div className="an-free community-free" aria-label="Casa livre"><img src="/marca/paginarium.svg" alt=""/>Paginarium</div>}</div>}
      </article> : <Annual books={books} journal={journal} api={api}>
        {mine.length > 0 && <PersonalChallenges challenges={mine} onOpen={setActive}/>}
      </Annual>}
  </section>
}
