import type { Book, CatalogBook, CatalogGroup, YearState } from '@contracts/contracts'

export type BookMetadata = { title: string; author: string; coverUrl?: string | null }

export interface Journal {
  list(): Promise<Book[]>
  catalogSources(): Promise<{ googleBooks: boolean }>
  search(q: string, source?: 'google-books'): Promise<CatalogGroup[]>
  editions(book: CatalogBook): Promise<CatalogBook[]>
  add(book: CatalogBook, file?: File): Promise<Book>
  edit(book: Book, metadata: BookMetadata, file?: File): Promise<Book>
  remove(book: Book): Promise<void>
  cover(path: string, signal: AbortSignal): Promise<Blob>
  save(book: Book): Promise<Book>
  getYear(year: number): Promise<YearState>
  saveYear(year: number, state: YearState): Promise<YearState>
}
