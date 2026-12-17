import { ArrowRight, BookOpen, Bookmark, CalendarDays, Heart, Quote, Trophy } from 'lucide-react'
import type { Book } from '@contracts/contracts'
import { dateKey, formattedDate } from '@/features/diary/model'
import { CurrentReading } from './CurrentReading'
import { booksInCollection } from './shelfCollection'

interface ShelfOverviewProps {
  books: Book[]
  onOpen: (book: Book, readingId?: string) => void
  onRegister: (book: Book, readingId?: string) => void
  onCalendar: () => void
  onChallenges: () => void
  onCollection: (scope: 'planned' | 'favorites') => void
}

const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' })

export function ShelfOverview({ books, onOpen, onRegister, onCalendar, onChallenges, onCollection }: ShelfOverviewProps) {
  const today = new Date()
  const todayKey = dateKey(today)
  const year = today.getFullYear()
  const firstDay = today.getDate() - ((today.getDay() + 6) % 7)
  const week = Array.from({ length: 7 }, (_, index) => new Date(year, today.getMonth(), firstDay + index))
  const recordedDays = new Set(books.flatMap(book => book.readings.flatMap(reading => reading.days)))
  const activeDays = week.filter(day => recordedDays.has(dateKey(day))).length
  const planned = booksInCollection(books, { scope: 'planned', year })
  const finishedPlanned = planned.filter(book => book.readings.some(reading => reading.finished?.startsWith(`${year}-`))).length
  const favorites = booksInCollection(books, { scope: 'favorites' }).length
  const spotlight = books.find(book => book.status === 'reading' || book.status === 'rereading')
  const review = books.flatMap(book => book.readings.map(reading => ({
    book,
    reading,
    date: reading.finished || reading.days.reduce((last, day) => day > last ? day : last, reading.started || ''),
  }))).filter(entry => entry.reading.review.trim()).sort((a, b) => b.date.localeCompare(a.date))[0]

  return (
    <div className="shelf-overview">
      {spotlight ? <CurrentReading book={spotlight} onOpen={onOpen} onRegister={onRegister} /> : (
        <section className="overview-idle" aria-labelledby="overview-reading-title">
          <BookOpen aria-hidden="true" size={30} />
          <h2 id="overview-reading-title">Lendo agora</h2>
          <p>Ao marcar um livro como Lendo ou Relendo, ele aparece aqui.</p>
        </section>
      )}
      <section className="overview-panel overview-week" aria-labelledby="overview-week-title">
        <div className="overview-panel-heading">
          <div className="overview-symbol"><CalendarDays size={18} aria-hidden="true" /></div>
          <h2 id="overview-week-title">Ritmo semanal</h2>
        </div>
        <p className="overview-week-description">{activeDays} {activeDays === 1 ? 'dia de leitura' : 'dias de leitura'} nesta semana</p>
        <ol className="overview-week-days" role="list" aria-label="Dias da semana">
          {week.map(day => {
            const key = dateKey(day)
            const active = recordedDays.has(key)
            const isToday = key === todayKey
            return (
              <li key={key} data-active={active} aria-current={isToday ? 'date' : undefined}>
                <span className="sr-only">{formattedDate(key)}{isToday && ', hoje'}{active ? ', com leitura' : ', sem leitura registrada'}</span>
                <span aria-hidden="true" className="overview-day-weekday">{weekday.format(day).replace('.', '').slice(0, 3)}</span>
                <span aria-hidden="true" className="overview-day-number">{day.getDate()}</span>
              </li>
            )
          })}
        </ol>
        <button type="button" className="overview-link" onClick={onCalendar}>Ver calendário <ArrowRight aria-hidden="true" size={16} /></button>
      </section>
      <section className="overview-panel" aria-labelledby="overview-year-title">
        <div className="overview-panel-heading">
          <div className="overview-symbol"><Trophy size={18} aria-hidden="true" /></div>
          <h2 id="overview-year-title">Leituras de {year}</h2>
        </div>
        {planned.length > 0 ? (
          <div className="overview-year-progress">
            <p><strong>{finishedPlanned} de {planned.length}</strong> livros da lista anual concluídos</p>
            <progress max={planned.length} value={finishedPlanned} aria-label="Conclusões da lista anual" />
          </div>
        ) : <p>Sua lista de leitura deste ano está vazia.</p>}
        <button type="button" className="overview-link" onClick={onChallenges}>Ver desafios <ArrowRight aria-hidden="true" size={16} /></button>
      </section>
      <section className="overview-panel" aria-labelledby="overview-collections-title">
        <h2 id="overview-collections-title">Coleções</h2>
        <div className="overview-collections">
          <button type="button" onClick={() => onCollection('favorites')}>
            <Heart size={18} aria-hidden="true" /> <span>Meus favoritos</span> <strong>{favorites}</strong>
          </button>
          <button type="button" onClick={() => onCollection('planned')}>
            <Bookmark size={18} aria-hidden="true" /> <span>Leituras planejadas</span> <strong>{planned.length}</strong>
          </button>
        </div>
      </section>
      {review && (
        <section className="overview-panel overview-review" aria-labelledby="overview-review-title">
          <div className="overview-panel-heading">
            <div className="overview-symbol"><Quote size={18} aria-hidden="true" /></div>
            <h2 id="overview-review-title">Resenha do diário</h2>
          </div>
          <blockquote>{review.reading.review.trim()}</blockquote>
          <button type="button" className="overview-link" onClick={() => onOpen(review.book, review.reading.id)}>
            <span>{review.book.title}</span> <ArrowRight aria-hidden="true" size={16} />
          </button>
        </section>
      )}
    </div>
  )
}
