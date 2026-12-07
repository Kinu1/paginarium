import type { Book, Reading } from '@contracts/contracts'
import type { Draft } from '@contracts/drafts'
import { hasReadingPages, withReadingDefaults, pageProgress } from '../../journal/reading.ts'
export type { Draft } from '@contracts/drafts'

export interface StoredDraft {
  draft: Draft | null
  revision: number | null
  pending: boolean
}

export function draftKey(owner: string, bookId: string) {
  return 'paginarium:rascunho:' + encodeURIComponent(owner) + ':' + encodeURIComponent(bookId)
}

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const textOrNull = (value: unknown) => value == null || typeof value === 'string'
const numberOrNull = (value: unknown) => value == null || (typeof value === 'number' && Number.isFinite(value))
const strings = (value: unknown) => Array.isArray(value) && value.every(item => typeof item === 'string')
function snapshot(value: unknown, bookId: string): value is Book {
  return object(value) && value.id === bookId && Number.isInteger(value.revision) && Number(value.revision) >= 1 &&
    typeof value.title === 'string' && typeof value.author === 'string' && textOrNull(value.coverUrl) &&
    textOrNull(value.workKey) && textOrNull(value.editionKey) &&
    ['want', 'reading', 'rereading', 'read', 'abandoned'].includes(String(value.status)) &&
    strings(value.tags) && Array.isArray(value.plannedYears) && value.plannedYears.every(Number.isInteger) &&
    Array.isArray(value.readings) && value.readings.every(r => object(r) && typeof r.id === 'string' &&
      ['physical', 'ebook', 'audio'].includes(String(r.format)) && typeof r.review === 'string' &&
      typeof r.favorite === 'boolean' && (r.finished === null || typeof r.finished === 'string') &&
      (r.rating === null || (typeof r.rating === 'number' && r.rating >= 0 && r.rating <= 5 && Number.isInteger(r.rating * 4))) &&
      strings(r.days) && textOrNull(r.started) && [r.currentPage, r.totalPages, r.progressPercent].every(numberOrNull))
}

export function parseDraft(value: unknown, bookId: string): Draft | null {
  if (!object(value) || typeof value.readingId !== 'string' || !snapshot(value.base, bookId) ||
    !snapshot(value.book, bookId) || value.base.revision !== value.book.revision) return null
  function normalize(book: Book) {
    return withReadingDefaults({ ...book, coverUrl: book.coverUrl ?? null, workKey: book.workKey ?? null, editionKey: book.editionKey ?? null })
  }
  return { base: normalize(value.base), book: normalize(value.book), readingId: value.readingId }
}

export function readDraftState(key: string, bookId: string): StoredDraft {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (object(stored)) {
      const draft = parseDraft(stored, bookId)
      if (draft || stored.cleared === true) {
        const revision = Number.isInteger(stored.cloudRevision) ? Number(stored.cloudRevision) : null
        return { draft, revision, pending: stored.pending !== false }
      }
    }
  } catch { /* O editor também funciona quando o armazenamento está indisponível. */ }
  return { draft: null, revision: null, pending: false }
}

export function readDraft(key: string, bookId: string) {
  return readDraftState(key, bookId).draft
}

export function pendingDraftIds(owner: string) {
  const ids: string[] = []
  const prefix = draftKey(owner, '')
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index)
      if (!key?.startsWith(prefix)) continue
      const id = key.slice(prefix.length)
      if (/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) && readDraftState(key, id).pending) ids.push(id)
    }
  } catch { /* A cópia em memória da ficha aberta permanece disponível. */ }
  return ids
}

function changed<T>(base: T, local: T, remote: T): T {
  return JSON.stringify(base) === JSON.stringify(local) ? remote : local
}

export function saveDraft(key: string, draft: Draft): boolean {
  return storeDraftState(key, { draft, revision: null, pending: true })
}

export function storeDraftState(key: string, { draft, revision, pending }: StoredDraft): boolean {
  try {
    if (!draft && !pending) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify({ ...(draft ?? { cleared: true }), cloudRevision: revision, pending }))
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
    const latest = readings[index]
    if (!original) {
      readings[index] = { ...latest, review: combineReviews(latest.review, edited.review) }
      continue
    }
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
