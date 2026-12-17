import type { Reading } from '@contracts/contracts'
import { hasReadingPages } from '../../journal/reading.ts'

export type EbookProgressMode = 'pages' | 'percentage'
type Progress = Pick<Reading, 'currentPage' | 'totalPages' | 'progressPercent'>
type Choice = 'physical' | 'audio' | `ebook-${EbookProgressMode}`

export interface ProgressChoices {
  ebookMode?: EbookProgressMode
  values: Partial<Record<Choice, Progress>>
}

const empty: Progress = { currentPage: null, totalPages: null, progressPercent: null }
const valuesOf = ({ currentPage, totalPages, progressPercent }: Progress): Progress =>
  ({ currentPage, totalPages, progressPercent })
const choice = (format: Reading['format'], mode: EbookProgressMode): Choice =>
  format === 'ebook' ? `ebook-${mode}` : format

export function ebookProgressMode(reading: Reading, fallback: EbookProgressMode = 'pages'): EbookProgressMode {
  return hasReadingPages(reading) ? 'pages' : reading.progressPercent !== null ? 'percentage' : fallback
}

export function initialProgressChoices(saved?: Reading): ProgressChoices {
  if (!saved) return { values: {} }
  const ebookMode = saved.format === 'ebook' ? ebookProgressMode(saved) : undefined
  return { ebookMode, values: { [choice(saved.format, ebookMode ?? 'pages')]: valuesOf(saved) } }
}

export function changeProgressChoice(
  reading: Reading, previous: ProgressChoices, format: Reading['format'], mode?: EbookProgressMode,
) {
  const currentMode = reading.format === 'ebook' ? ebookProgressMode(reading, previous.ebookMode) : undefined
  const nextMode = mode ?? currentMode ?? previous.ebookMode ?? 'pages'
  const from = choice(reading.format, currentMode ?? 'pages')
  const to = choice(format, nextMode)
  const current = valuesOf(reading)
  const values = { ...previous.values, [from]: current }
  let next = values[to]
  if (!next) {
    if ((from === 'physical' || from === 'ebook-pages') && (to === 'physical' || to === 'ebook-pages')) next = current
    else if (from === 'ebook-pages' && to === 'ebook-percentage') next = { ...empty, progressPercent: current.progressPercent }
    else next = empty
  }
  return {
    progress: { format, ...next },
    // Só os valores do formato ativo entram no livro e no rascunho sincronizado.
    choices: { ebookMode: format === 'ebook' ? nextMode : currentMode ?? previous.ebookMode, values },
  }
}
