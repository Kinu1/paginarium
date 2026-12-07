import type { Book } from './contracts'

export interface Draft {
  base: Book
  book: Book
  readingId: string
}

export interface DraftVersion {
  revision: number
  draft: Draft | null
}

export interface ImportedReview {
  bookId: string
  readingId: string
  review: string
}
