import { useEffect, useRef, useState } from 'react'
import { BookOpen, BookOpenCheck, CalendarDays, ChevronRight, Circle, Flame, Heart, Layers, TrendingUp, type LucideIcon } from 'lucide-react'
import type { Book, Reading } from '@contracts/contracts'
import { BookCover } from '@/components/books/BookCover'
import { formats } from '@/journal/readingLabels'
import { Calendar } from './Calendar'
import { Moons } from './MoonRating'
import { activityByDay, completedByWork, dateKey, formattedDate, formattedMonth, ratingText, type HistoryFilter } from './model'
import { activitySummary, annualSummary } from './historySummary'
import './activity.css'
import './history.css'

const monthNames = Array.from({ length: 12 }, (_, index) =>
  new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(new Date(2020, index, 1)))
const ratings = Array.from({ length: 21 }, (_, index) => index / 4)
const weekdays = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
type OpenBook = (book: Book, readingId?: string) => void
type Activity = ReturnType<typeof activityByDay>

function initialFilter(): HistoryFilter {
  return { year: new Date().getFullYear(), month: '', format: '', tags: [], rating: '', favorite: false }
}

const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

function Metric({ label, value, icon: Icon }: { label: string; value: string | number; icon: LucideIcon }) {
  return <div className="jr-metric">
    <dt><Icon aria-hidden="true" size={18} strokeWidth={1.5} /><span>{label}</span></dt>
    <dd>{value}</dd>
  </div>
}

function AnnualActivity({ year, months, selectedDay, chooseDay }: { year: number; months: Activity[]; selectedDay: string; chooseDay: (day: string) => void }) {
  const today = dateKey()
  return <div className="jr-year-activity">{months.map((days, index) => {
    const prefix = year + '-' + String(index + 1).padStart(2, '0')
    const total = new Date(year, index + 1, 0).getDate()
    return <section key={prefix} className="jr-mini-month" aria-label={monthNames[index]}>
      <div className="jr-mini-head">
        <h3 className="jr-mini-title">{monthNames[index]}</h3>
        <small>{days.size} {days.size === 1 ? 'dia' : 'dias'}</small>
      </div>
      <div className="jr-mini-grid">
        {weekdays.map((letter, weekday) => <span key={'w' + weekday} aria-hidden="true">{letter}</span>)}
        {Array.from({ length: new Date(year, index, 1).getDay() }, (_, pad) => <span key={'pad' + pad} />)}
        {Array.from({ length: total }, (_, offset) => {
          const date = prefix + '-' + String(offset + 1).padStart(2, '0')
          return days.has(date)
            ? <button key={date} type="button" aria-label={formattedDate(date) + ', com atividade'}
                aria-current={date === today ? 'date' : undefined}
                className={date === selectedDay ? 'jr-mini-selected' : undefined} onClick={() => chooseDay(date)}>{offset + 1}</button>
            : <span key={date} aria-current={date === today ? 'date' : undefined}>{offset + 1}</span>
        })}
      </div>
    </section>
  })}</div>
}

function DayReadings({ day, entries, onOpen, monthly }: {
  day: string
  entries: { book: Book; reading: Reading }[]
  onOpen: OpenBook
  monthly: boolean
}) {
  return <section className="jr-day-readings" aria-label="Leituras do dia">
    <header aria-live="polite">
      {day && <span className="jr-day-label">Leituras do dia</span>}
      <h2 className="jr-results">{day ? formattedDate(day) : 'Sem atividade neste ' + (monthly ? 'mês' : 'ano')}</h2>
      {day && <p>{entries.length} {entries.length === 1 ? 'leitura registrada' : 'leituras registradas'}</p>}
    </header>
    {entries.map(({ book, reading }) => <button className="jr-day-book" key={reading.id} type="button"
      onClick={() => onOpen(book, reading.id)}>
      <span aria-hidden="true" className="jr-day-cover"><BookCover title={book.title} coverUrl={book.coverUrl} /></span>
      <span className="jr-day-book-info">
        <strong>{book.title}</strong>
        <span>{book.author}</span>
        <small>{formats[reading.format]}</small>
      </span>
      <ChevronRight aria-hidden="true" size={16} />
    </button>)}
    {!day && <p className="jr-day-empty">Os dias marcados na ficha de cada leitura aparecem aqui.</p>}
  </section>
}

function reviewExcerpt(review: string) {
  const text = review.trim().replace(/\s+/g, ' ')
  if (text.length <= 180) return text
  return text.slice(0, 180).replace(/\s+\S*$/, '') + '…'
}

export function History({ books, onOpen, mode, visible }: {
  books: Book[]
  onOpen: OpenBook
  mode: 'finished' | 'activity'
  visible: boolean
}) {
  const [filter, setFilter] = useState<HistoryFilter>(initialFilter)
  const [activeDay, setActiveDay] = useState('')
  const monthView = useRef<HTMLDivElement>(null)
  const focusChosenDay = useRef(false)
  useEffect(() => {
    if (visible && focusChosenDay.current) {
      monthView.current?.querySelector<HTMLButtonElement>('.jr-day.current')?.focus()
      focusChosenDay.current = false
    }
  }, [visible, filter.month, activeDay])
  if (!visible) return null

  const tags = [...new Set(books.flatMap(book => book.tags))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const years = new Set([new Date().getFullYear(), filter.year])
  for (const book of books) {
    for (const reading of book.readings) {
      if (reading.finished) years.add(Number(reading.finished.slice(0, 4)))
      for (const day of reading.days) years.add(Number(day.slice(0, 4)))
    }
  }

  const finished = mode === 'finished'
  const monthKey = filter.year + '-' + filter.month
  const groups = finished ? completedByWork(books, filter) : []
  const months = !finished && !filter.month
    ? monthNames.map((_, index) => activityByDay(books, filter, filter.year + '-' + String(index + 1).padStart(2, '0')))
    : []
  const activities = !finished && filter.month ? activityByDay(books, filter, monthKey) : new Map(months.flatMap(month => [...month]))
  const activity = activitySummary(activities)
  const yearSummary = finished ? annualSummary(books, filter.year) : null
  const selectedDay = activities.has(activeDay) ? activeDay : activity.dates.at(-1) ?? ''
  const today = dateKey()
  const calendarMonth = filter.month ? monthKey : selectedDay ? selectedDay.slice(0,7)
    : filter.year === Number(today.slice(0,4)) ? today.slice(0,7) : filter.year + '-01'
  const filtered = Boolean(filter.tags.length || filter.rating || filter.format || filter.favorite || filter.month)

  function update(patch: Partial<HistoryFilter>) {
    setFilter(previous => ({ ...previous, ...patch }))
    setActiveDay('')
  }
  function chooseDay(day: string) {
    if (activeDay === day && filter.month === day.slice(5, 7)) {
      monthView.current?.querySelector<HTMLButtonElement>('.jr-day.current')?.focus()
      return
    }
    focusChosenDay.current = true
    update({ month: day.slice(5, 7) })
    setActiveDay(day)
  }

  return <section className="jr-history jr-lunar-history" aria-label={finished ? 'Conclusões' : 'Atividade de leitura'}>
    <section className="jr-summary" aria-label={finished ? 'Resumo anual' : 'Resumo da atividade'}>
      <h2>{finished ? 'Resumo de ' + filter.year : 'Ritmo de leitura'}
        {!finished && <small>{filter.month ? formattedMonth(monthKey) : filter.year}</small>}
      </h2>
      <dl className="jr-metrics">{yearSummary ? <>
        <Metric icon={BookOpenCheck} label="Livros distintos" value={yearSummary.works} />
        <Metric icon={Layers} label="Leituras concluídas" value={yearSummary.readings} />
        <Metric icon={Circle} label="Média em luas" value={yearSummary.averageRating === null ? '—' : decimal.format(yearSummary.averageRating)} />
      </> : <>
        <Metric icon={CalendarDays} label="Dias com leitura" value={activity.dates.length} />
        <Metric icon={Flame} label="Maior sequência" value={activity.longest + (activity.longest === 1 ? ' dia' : ' dias')} />
        <Metric icon={TrendingUp} label="Leituras por dia ativo" value={activity.average === null ? '—' : decimal.format(activity.average)} />
      </>}</dl>
    </section>
    <div className="jr-filter-panel" role="group" aria-label="Filtros">
      <div className="jr-filters">
        <label>Ano<select aria-label="Ano" value={filter.year} onChange={event => update({ year: Number(event.target.value) })}>
          {[...years].sort((a, b) => b - a).map(year => <option key={year}>{year}</option>)}
        </select></label>
        <label>Mês<select aria-label="Mês" value={filter.month} onChange={event => update({ month: event.target.value })}>
          <option value="">Ano inteiro</option>{monthNames.map((name, index) => <option key={name} value={String(index + 1).padStart(2, '0')}>{name}</option>)}
        </select></label>
        <label>Formato<select aria-label="Formato" value={filter.format} onChange={event => update({ format: event.target.value })}>
          <option value="">Todos</option>{Object.entries(formats).map(([key, text]) => <option value={key} key={key}>{text}</option>)}
        </select></label>
        <label>Avaliação<select aria-label="Avaliação" value={filter.rating} onChange={event => update({ rating: event.target.value })}>
          <option value="">Todas</option><option value="none">Sem nota</option>
          {ratings.map(rating => <option value={rating} key={rating}>{ratingText(rating)}</option>)}
        </select></label>
      </div>
      <div className="jr-filter-options">
        <label className="jr-check"><input type="checkbox" checked={filter.favorite}
          onChange={event => update({ favorite: event.target.checked })} />Apenas favoritos</label>
        {tags.length > 0 && <details className="jr-filter-tags">
          <summary>Filtrar por tags{filter.tags.length ? ' (' + filter.tags.length + ')' : ''}</summary>
          <div className="jr-chips">{tags.map(tag => <button type="button" key={tag} aria-pressed={filter.tags.includes(tag)}
            onClick={() => update({ tags: filter.tags.includes(tag) ? filter.tags.filter(item => item !== tag) : [...filter.tags, tag] })}>{tag}</button>)}</div>
        </details>}
        {filtered && <button type="button" className="jr-link jr-clear" onClick={() => update({ ...initialFilter(), year: filter.year })}>Limpar filtros</button>}
      </div>
    </div>
    {finished ? <>
      <h2 className="jr-results jr-period-heading" aria-live="polite">{groups.length} {groups.length === 1 ? 'livro lido' : 'livros lidos'}</h2>
      {groups.length === 0 ? <div className="jr-empty"><BookOpen aria-hidden="true" size={25} strokeWidth={1.3} /><p>{filtered
        ? 'Nenhuma leitura concluída corresponde a esses filtros.'
        : 'Suas leituras concluídas neste ano aparecerão aqui.'}</p></div>
        : <div className="jr-history-grid">{groups.map(entries => {
          const { book, reading } = entries[0]
          return <button type="button" className="jr-history-card" key={book.id} onClick={() => onOpen(book, reading.id)}>
            <span className="jr-history-cover">
              <span className="jr-cover-art" aria-hidden="true"><BookCover title={book.title} coverUrl={book.coverUrl} /></span>
              {reading.favorite && <span className="jr-cover-favorite" role="img" aria-label="Favorito"><Heart aria-hidden="true" size={15} fill="currentColor" /></span>}
            </span>
            <span className="jr-history-content">
            <span className="jr-history-date"><CalendarDays size={13} aria-hidden="true" />{formattedDate(reading.finished!)}</span>
            <strong>{book.title}</strong><span className="jr-history-author">{book.author}</span>
            <span className="jr-history-rating" role="img" aria-label={ratingText(reading.rating)}>
              {reading.rating === null ? 'Sem nota' : <><Moons value={reading.rating} /><span aria-hidden="true">{reading.rating.toLocaleString('pt-BR')}</span></>}
            </span>
            <small className="jr-history-format">{formats[reading.format]}</small>
            {entries.length > 1 && <small>{entries.length} leituras no período</small>}
            {reading.review.trim() && <span className="jr-history-excerpt">{reviewExcerpt(reading.review)}</span>}
            </span>
          </button>
        })}</div>}
    </> : <>
      <h2 className="jr-results jr-period-heading">{filter.month
        ? activities.size + (activities.size === 1 ? ' dia com leitura' : ' dias com leitura')
        : 'Atividade em ' + filter.year}</h2>
      <div className={'jr-activity-layout' + (filter.month ? ' jr-month-activity' : '')} ref={monthView}>
        <Calendar activity month={calendarMonth} selected={new Set(activities.keys())} activeDay={selectedDay}
          onDay={filter.month ? setActiveDay : chooseDay}
          onMonth={month => update({ year: Number(month.slice(0, 4)), month: month.slice(5) })} />
        <div className="jr-activity-sidebar">
          <DayReadings day={selectedDay} entries={activities.get(selectedDay) ?? []} onOpen={onOpen} monthly={Boolean(filter.month)} />
          {activity.dates.length > 1 && <section className="jr-recent">
            <h3>Últimos dias de leitura</h3>
            <ol>{activity.dates.slice(-4).reverse().map(day => {
              const count = activities.get(day)!.length
              return <li key={day}><button type="button" onClick={() => chooseDay(day)} aria-label={'Ver leituras de ' + formattedDate(day)}>
                <time dateTime={day}>{formattedDate(day)}</time><span>{count} {count === 1 ? 'leitura' : 'leituras'}</span>
              </button></li>
            })}</ol>
          </section>}
        </div>
      </div>
      {!filter.month && <details className="jr-year-overview">
        <summary>Calendário anual de {filter.year}</summary>
        <AnnualActivity year={filter.year} months={months} selectedDay={selectedDay} chooseDay={chooseDay}/>
      </details>}
    </>}
  </section>
}
