import { useState } from 'react'
import { Bookmark, Feather } from 'lucide-react'
import type { Reading } from '@contracts/contracts'
import { formats } from '@/journal/readingLabels'
import { pageProgress } from '@/journal/reading'
import { Calendar } from './Calendar'
import { MoonRating } from './MoonRating'
import { dateKey } from './model'

export function ReadingEditor({ reading, update }: { reading: Reading; update: (patch: Partial<Reading>) => void }) {
  const today = dateKey()
  const [month, setMonth] = useState(() => (reading.finished || reading.days.at(-1) || today).slice(0, 7))
  const [calendarShown, setCalendarShown] = useState(false)
  const [monthOnly, setMonthOnly] = useState(reading.finished?.length === 7)
  const days = new Set(reading.days)
  const isComplete = reading.finished !== null
  const finishLimit = reading.finished?.length === 7
    ? dateKey(new Date(Number(reading.finished.slice(0, 4)), Number(reading.finished.slice(5)), 0))
    : reading.finished
  const latestDay = finishLimit && finishLimit < today ? finishLimit : today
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
    <div className="jr-two">
      <label>Formato da leitura<select value={reading.format} onChange={e => {
        const format = e.target.value as Reading['format']
        update(format === 'audio' || reading.format === 'audio' ?
          {format, currentPage:null, totalPages:null, progressPercent:null} : {format})
      }}>
        {Object.entries(formats).map(([key, text]) => <option value={key} key={key}>{text}</option>)}
      </select></label>
      <div className="jr-field"><span>Dias de leitura</span>
        <button className="jr-calendar-toggle" type="button" aria-expanded={calendarShown} onClick={() => setCalendarShown(!calendarShown)}>
          {reading.days.length === 0 ? 'Dias não registrados' : reading.days.length + (reading.days.length === 1 ? ' dia registrado' : ' dias registrados')}
          <span aria-hidden="true">{calendarShown ? '−' : '+'}</span>
        </button>
      </div>
    </div>
    <label>Data de início<input type="date" min="1000-01-01" max={latestDay} value={reading.started ?? ''}
      onChange={e=>update({started:e.target.value || null})}/></label>
    <fieldset className="lunar-progress-block">
      <legend><Bookmark size={15} aria-hidden="true"/>Progresso</legend>
      {reading.format === 'audio' ?
      <label>Progresso do audiobook (%)<input type="number" min={0} max={100} step={1} value={reading.progressPercent ?? ''}
        onChange={e=>update({progressPercent:e.target.value === '' ? null : e.target.valueAsNumber})}/></label> :
      <div className="jr-progress">
        <div className="jr-two">
          <label>Página atual<input type="number" min={0} max={reading.totalPages ?? undefined} value={reading.currentPage ?? ''} onChange={e=>{
            const currentPage = e.target.value === '' ? null : e.target.valueAsNumber
            update({currentPage, progressPercent:pageProgress(currentPage,reading.totalPages)})
          }}/></label>
          <label>Total de páginas<input type="number" min={1} value={reading.totalPages ?? ''} onChange={e=>{
            const totalPages = e.target.value === '' ? null : e.target.valueAsNumber
            update({totalPages, progressPercent:pageProgress(reading.currentPage,totalPages)})
          }}/></label>
        </div>
        {reading.progressPercent != null && <p aria-live="polite">Progresso da leitura · {reading.progressPercent}%</p>}
      </div>}
    </fieldset>
    {calendarShown && <Calendar month={month} onMonth={setMonth} selected={days} onDay={toggleDay}
      latestDay={latestDay} />}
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
    <label className="lunar-review"><span><Feather size={17} aria-hidden="true"/>Minha resenha</span><textarea maxLength={30000} rows={6} placeholder="O que ficou com você depois da leitura?"
      value={reading.review} onChange={e => update({ review: e.target.value })} /></label>
  </div>
}
