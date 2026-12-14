import { dateKey, formattedDate, formattedMonth } from './model'

interface Props {
  month: string
  onMonth: (value: string) => void
  selected: ReadonlySet<string>
  onDay: (value: string) => void
  activeDay?: string
  activity?: boolean
  earliestDay?: string
  latestDay?: string
}

export function Calendar({ month, onMonth, selected, onDay, activeDay, activity = false, earliestDay, latestDay }: Props) {
  const [year, n] = month.split('-').map(Number)
  const first = new Date(year, n - 1, 1)
  const total = new Date(year, n, 0).getDate()
  const shift = (offset: number) => onMonth(dateKey(new Date(year, n - 1 + offset, 1)).slice(0, 7))
  const monthLabel = formattedMonth(month)
  const today = dateKey()
  const maximum = latestDay ?? today
  // Uma data já marcada segue acessível para desmarcar após corrigir o início ou a conclusão.
  const markedDays = [...selected].sort()
  const firstDay = earliestDay && markedDays[0] && markedDays[0] < earliestDay ? markedDays[0] : earliestDay
  const lastDay = markedDays.at(-1)
  const firstMonth = activity ? undefined : firstDay?.slice(0, 7)
  const lastMonth = activity ? undefined : (lastDay && lastDay > maximum ? lastDay : maximum).slice(0, 7)
  const weekdays = activity ? ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] : ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
  return <div className="jr-calendar">
    <div className="jr-calendar-tools">
      <button aria-label="Mês anterior" type="button" disabled={!!firstMonth && month <= firstMonth} onClick={() => shift(-1)}>‹</button>
      <label className={activity ? 'jr-month-picker' : undefined}>
        <span className="jr-sr">Mês do calendário</span>
        <input aria-label="Mês do calendário" type="month" value={month} min={firstMonth} max={lastMonth}
          onChange={event => {
            const input = event.currentTarget
            if (input.validity.valid && /^\d{4}-\d{2}$/.test(input.value)) onMonth(input.value)
          }} />
        {activity && <span className="jr-month-display" aria-hidden="true">{monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1)}</span>}
      </label>
      <button aria-label="Próximo mês" type="button" onClick={() => shift(1)} disabled={!!lastMonth && month >= lastMonth}>›</button>
    </div>
    <div className="jr-calendar-grid" role="group" aria-label={monthLabel}>
      {weekdays.map((name, index) => <span key={index} aria-hidden="true" className="jr-weekday">{name}</span>)}
      {Array.from({ length: first.getDay() }, (_, i) => <span key={'pad' + i} />)}
      {Array.from({ length: total }, (_, i) => {
        const day = month + '-' + String(i + 1).padStart(2, '0')
        const marked = selected.has(day)
        const outsideReading = day > maximum || (earliestDay !== undefined && day < earliestDay)
        return <button key={day} type="button" aria-label={formattedDate(day) + (activity && marked ? ', com atividade' : '')}
          className={'jr-day' + (marked ? ' marked' : '') + (activeDay === day ? ' current' : '')}
          aria-pressed={activity ? activeDay === day : marked}
          aria-current={day === today ? 'date' : undefined}
          disabled={activity ? !marked : outsideReading && !marked} onClick={() => onDay(day)}>{i + 1}</button>
      })}
    </div>
    {activity && <div className="jr-calendar-key">
      <span><i aria-hidden="true" />Dia com leitura</span>
      {month === today.slice(0, 7) && <span><i className="jr-today-swatch" aria-hidden="true" />Hoje</span>}
    </div>}
  </div>
}
