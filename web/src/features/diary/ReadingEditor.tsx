import { useId, useState } from 'react'
import { Bookmark, CalendarDays, Feather } from 'lucide-react'
import type { Reading } from '@contracts/contracts'
import { formats } from '@/journal/readingLabels'
import { hasReadingPages, pageProgress } from '@/journal/reading'
import { Calendar } from './Calendar'
import { MoonRating } from './MoonRating'
import { dateKey, formattedDate } from './model'

export function ReadingEditor({ reading, update }: { reading: Reading; update: (patch: Partial<Reading>) => void }) {
  const today = dateKey()
  const [month, setMonth] = useState<string | null>(null)
  const calendarId = useId()
  const [monthOnly, setMonthOnly] = useState(reading.finished?.length === 7)
  const [emptyEbookMode, setEmptyEbookMode] = useState<'pages' | 'percentage'>('pages')
  const ebookMode = hasReadingPages(reading) ? 'pages' : reading.progressPercent !== null ? 'percentage' : emptyEbookMode
  const directProgress = reading.format === 'audio' || (reading.format === 'ebook' && ebookMode === 'percentage')
  const progress = reading.progressPercent
  const days = new Set(reading.days)
  const lastActiveDay = [...days].sort().at(-1)
  const isComplete = reading.finished !== null
  const finishLimit = reading.finished?.length === 7
    ? dateKey(new Date(Number(reading.finished.slice(0, 4)), Number(reading.finished.slice(5)), 0))
    : reading.finished
  const latestDay = finishLimit && finishLimit < today ? finishLimit : today
  const firstMonth = (lastActiveDay || reading.finished || today).slice(0, 7)
  const countLabel = days.size === 0 ? 'Dias não registrados' : days.size + (days.size === 1 ? ' dia registrado' : ' dias registrados')
  function changeFormat(format: Reading['format']) {
    setEmptyEbookMode('pages')
    const keepPages = format !== 'audio' && !directProgress
    const keepPercentage = format === 'ebook' && directProgress
    update({
      format,
      currentPage: keepPages ? reading.currentPage : null,
      totalPages: keepPages ? reading.totalPages : null,
      progressPercent: keepPages || keepPercentage ? reading.progressPercent : null,
    })
  }

  function changeEbookMode(mode: 'pages' | 'percentage') {
    setEmptyEbookMode(mode)
    update({
      currentPage: null,
      totalPages: null,
      progressPercent: mode === 'percentage' ? reading.progressPercent : null,
    })
  }

  function changePercentage(value: number | null) {
    if (reading.format === 'ebook') setEmptyEbookMode('percentage')
    update({ progressPercent: value })
  }
  function toggleDay(day: string) {
    if (days.has(day)) days.delete(day)
    else days.add(day)
    update({ days: [...days].sort() })
  }
  function togglePrecision(checked: boolean) {
    setMonthOnly(checked)
    if (!reading.finished) return
    const prefix = reading.finished.slice(0, 7)
    const defaultDay = [...reading.days].sort().reverse().find(day => day.startsWith(prefix))
    update({ finished: checked ? prefix : defaultDay ?? (prefix === today.slice(0, 7) ? today : prefix + '-01') })
  }
  return <div className="jr-reading">
    <section className="stitch-card stitch-activity" aria-labelledby="jr-activity-title">
      <h4 className="stitch-card-title" id="jr-activity-title"><CalendarDays size={18} aria-hidden="true" />Atividade</h4>
      {lastActiveDay && <p className="stitch-last-entry">Último registro em <time dateTime={lastActiveDay}>{formattedDate(lastActiveDay)}</time></p>}
      <div className="jr-two">
        <label>Formato da leitura<select data-reading-start value={reading.format} onChange={e => changeFormat(e.target.value as Reading['format'])}>
          {Object.entries(formats).map(([key, text]) => <option value={key} key={key}>{text}</option>)}
        </select></label>
        <div className="jr-field"><span id={calendarId + '-count'}>{countLabel}</span>
          <button className="jr-calendar-toggle" type="button" aria-expanded={month !== null} aria-controls={calendarId}
            aria-describedby={calendarId + '-count'} onClick={() => setMonth(month ? null : firstMonth)}>
            Registrar dias de leitura
            <span aria-hidden="true">{month ? '−' : '+'}</span>
          </button>
        </div>
      </div>
      <label>Data de início<input type="date" min="1000-01-01" max={latestDay} value={reading.started ?? ''}
        onChange={e=>update({started:e.target.value || null})}/></label>
      <div id={calendarId} hidden={!month}>
        {month && <Calendar month={month} onMonth={setMonth} selected={days} onDay={toggleDay}
          earliestDay={reading.started ?? undefined} latestDay={latestDay} />}
      </div>
    </section>
    <fieldset className="lunar-progress-block">
      <legend><Bookmark size={15} aria-hidden="true" />Progresso</legend>
      <div className="jr-progress">
        {reading.format === 'ebook' && <label>Como registrar o progresso
          <select value={ebookMode} onChange={e => changeEbookMode(e.target.value as typeof ebookMode)}>
            <option value="pages">Por páginas</option>
            <option value="percentage">Por porcentagem</option>
          </select>
        </label>}
        {directProgress ?
          <label>{reading.format === 'audio' ? 'Progresso do audiobook (%)' : 'Progresso do e-book (%)'}
            <input type="number" min={0} max={100} step={reading.format === 'audio' ? 1 : 'any'} value={progress ?? ''}
              onChange={e => changePercentage(e.target.value === '' ? null : e.target.valueAsNumber)} />
          </label> : <div className="jr-two">
            <label>Página atual<input type="number" min={0} max={reading.totalPages ?? undefined} value={reading.currentPage ?? ''} onChange={e => {
              const currentPage = e.target.value === '' ? null : e.target.valueAsNumber
              update({ currentPage, progressPercent: pageProgress(currentPage, reading.totalPages) })
            }} /></label>
            <label>Total de páginas<input type="number" min={1} value={reading.totalPages ?? ''} onChange={e => {
              const totalPages = e.target.value === '' ? null : e.target.valueAsNumber
              update({ totalPages, progressPercent: pageProgress(reading.currentPage, totalPages) })
            }} /></label>
          </div>}
        {progress !== null && progress >= 0 && progress <= 100 && <p aria-live="polite">
          Progresso da leitura · {progress.toLocaleString('pt-BR')}%
        </p>}
      </div>
    </fieldset>
    {isComplete && <div className="jr-completion">
      <label>{monthOnly ? 'Mês de conclusão' : 'Data de conclusão'}
        <input type={monthOnly ? 'month' : 'date'} required value={reading.finished ?? ''}
          min={monthOnly ? '1000-01' : '1000-01-01'} max={monthOnly ? today.slice(0, 7) : today}
          onChange={event => update({ finished: event.target.value })} />
      </label>
      <label className="jr-check"><input type="checkbox" checked={monthOnly} onChange={e => togglePrecision(e.target.checked)} />Sei apenas o mês e o ano</label>
      <div className="lunar-rating-block">
        <MoonRating value={reading.rating} onChange={rating => update({ rating })} />
        <button type="button" className="jr-favorite" aria-pressed={reading.favorite} onClick={() => update({ favorite: !reading.favorite })}>
          <span aria-hidden="true">{reading.favorite ? '♥' : '♡'}</span>{reading.favorite ? 'Leitura favorita' : 'Marcar como favorita'}
        </button>
      </div>
    </div>}
    <label className="lunar-review stitch-card"><span><Feather size={18} aria-hidden="true"/>Minha resenha</span><textarea maxLength={30000} rows={5} placeholder="O que ficou com você depois da leitura?"
      value={reading.review} onChange={e => update({ review: e.target.value })} /></label>
  </div>
}
