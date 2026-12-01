import type { Book, Reading } from '@contracts/contracts'
import { hasReadingPages, withReadingDefaults, pageProgress } from '../../journal/reading.ts'

export interface Draft {
  base: Book
  book: Book
  readingId: string
}

export function draftKey(owner: string, bookId: string) {
  return 'paginarium:rascunho:' + encodeURIComponent(owner) + ':' + encodeURIComponent(bookId)
}

export function readDraft(key: string, bookId: string): Draft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (draft?.base?.id === bookId && draft.book?.id === bookId && Array.isArray(draft.book.readings)
      && Array.isArray(draft.base.readings) && typeof draft.readingId === 'string')
      return { ...draft, base: withReadingDefaults(draft.base), book: withReadingDefaults(draft.book) }
  } catch { /* O editor também funciona quando o armazenamento está indisponível. */ }
  return null
}

function changed<T>(base: T, local: T, remote: T): T {
  return JSON.stringify(base) === JSON.stringify(local) ? remote : local
}

export function saveDraft(key: string, draft: Draft): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(draft))
    return true
  } catch {
    return false
  }
}

export function clearDraft(key: string) {
  try { localStorage.removeItem(key) } catch { /* O editor funciona com armazenamento indisponível. */ }
}

function combineReviews(first: string, second: string) {
  return [...new Set([first, second].filter(Boolean))].join('\n\n')
}

function progressOf({ format, currentPage, totalPages, progressPercent }: Reading) {
  return { format, currentPage, totalPages, progressPercent }
}

function progressUnit(reading: Reading) {
  return reading.format === 'physical' || (reading.format === 'ebook' && hasReadingPages(reading))
    ? 'pages' : 'percentage'
}

function mergeProgress(base: Reading, local: Reading, remote: Reading) {
  if (base.format !== local.format || base.format !== remote.format ||
    progressUnit(base) !== progressUnit(local) || progressUnit(base) !== progressUnit(remote)) {
    return changed(progressOf(base), progressOf(local), progressOf(remote))
  }
  const currentPage = changed(base.currentPage, local.currentPage, remote.currentPage)
  const totalPages = changed(base.totalPages, local.totalPages, remote.totalPages)
  return {
    format: local.format, currentPage, totalPages,
    progressPercent: progressUnit(local) === 'pages'
      ? pageProgress(currentPage, totalPages)
      : changed(base.progressPercent, local.progressPercent, remote.progressPercent),
  }
}

// Aplicado somente após a escolha explícita de restaurar sobre uma versão mais recente.
export function recoverDraft(draft: Draft, remote: Book): Book {
  const { base, book: local } = draft
  const readings = [...remote.readings]
  for (const edited of local.readings) {
    const original = base.readings.find(reading => reading.id === edited.id)
    if (JSON.stringify(original) === JSON.stringify(edited)) continue
    const index = readings.findIndex(reading => reading.id === edited.id)
    if (index === -1) {
      readings.push(edited)
      continue
    }
    if (!original) continue
    const latest = readings[index]
    const merged: Reading = {
      ...latest, ...mergeProgress(original, edited, latest),
      started: changed(original.started, edited.started, latest.started),
      finished: changed(original.finished, edited.finished, latest.finished),
      days: changed(original.days, edited.days, latest.days),
      favorite: changed(original.favorite, edited.favorite, latest.favorite),
      rating: changed(original.rating, edited.rating, latest.rating),
      review: latest.review !== original.review && edited.review !== original.review
        ? combineReviews(latest.review, edited.review) : changed(original.review, edited.review, latest.review),
    }
    readings[index] = merged
  }
  // Duas releituras iniciadas em paralelo recebem IDs diferentes. A ficha ativa
  // do servidor permanece como referência e recebe os dias e textos das duas.
  const open = readings.filter(r => !r.finished)
  let reconciled = readings
  if (open.length > 1) {
    const originalId = remote.readings.find(r => !r.finished)?.id
    const active = open.find(r => r.id === originalId) ?? open[0]
    const localActive = local.readings.find(r => !r.finished)
    const combined: Reading = { ...active,
      started: [active.started, localActive?.started].filter((day):day is string=>!!day).sort()[0] ?? null,
      review: [...new Set(open.map(r => r.review).filter(Boolean))].join('\n\n'),
      days: [...new Set(open.flatMap(r => r.days))].sort() }
    if (localActive) {
      if (localActive.format !== active.format || progressUnit(localActive) !== progressUnit(active)) {
        Object.assign(combined, progressOf(localActive))
      } else {
        combined.currentPage = localActive.currentPage ?? active.currentPage
        combined.totalPages = localActive.totalPages ?? active.totalPages
        combined.progressPercent = progressUnit(active) === 'pages'
          ? pageProgress(combined.currentPage, combined.totalPages)
          : localActive.progressPercent ?? active.progressPercent
      }
    }
    reconciled = readings.filter(r => r.finished || r.id === active.id)
      .map(r => r.id === active.id ? combined : r)
  }
  let status = changed(base.status, local.status, remote.status)
  if (status === 'read' && open.length) status = reconciled.some(r => r.finished) ? 'rereading' : 'reading'
  return { ...remote, readings: reconciled, status,
    plannedYears: changed(base.plannedYears, local.plannedYears, remote.plannedYears),
    tags: changed(base.tags, local.tags, remote.tags) }
}
