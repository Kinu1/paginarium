import type { Book } from '@contracts/contracts'

export type ShelfScope = 'all' | 'favorites' | 'planned'
export type ShelfCollection = { scope: 'all' | 'favorites' } | { scope: 'planned'; year: number }

export function isFavoriteBook(book: Book): boolean {
  return book.readings.some(reading => reading.favorite)
}

export function booksInCollection(books: Book[], collection: ShelfCollection): Book[] {
  if (collection.scope === 'planned') return books.filter(book => book.plannedYears.includes(collection.year))
  if (collection.scope === 'favorites') return books.filter(isFavoriteBook)
  return books
}

export function readShelfCollection(search: string): ShelfCollection {
  const params = new URLSearchParams(search)
  if (params.get('colecao') === 'favoritos') return { scope: 'favorites' }
  if (params.get('colecao') === 'lista-do-ano') {
    const year = Number(params.get('ano'))
    return { scope: 'planned', year: Number.isInteger(year) && year >= 1000 && year <= 9999 ? year : new Date().getFullYear() }
  }
  return { scope: 'all' }
}

export function writeShelfCollection(collection: ShelfCollection, mode: 'pushState' | 'replaceState') {
  const url = new URL(window.location.href)
  if (collection.scope === 'all') url.searchParams.delete('colecao')
  else url.searchParams.set('colecao', collection.scope === 'favorites' ? 'favoritos' : 'lista-do-ano')
  if (collection.scope === 'planned' && collection.year !== new Date().getFullYear()) {
    url.searchParams.set('ano', String(collection.year))
  } else {
    url.searchParams.delete('ano')
  }
  if (url.search !== window.location.search) {
    url.hash = ''
    window.history[mode](window.history.state, '', url)
  }
}

export function collectionYear(collection: ShelfCollection) {
  return collection.scope === 'planned' ? collection.year : new Date().getFullYear()
}
