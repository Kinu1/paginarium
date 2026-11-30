import type { BookStatus, ReadingFormat } from '@contracts/contracts'

export const formats: Record<ReadingFormat, string> = {
  physical: 'Livro físico',
  ebook: 'E-book',
  audio: 'Audiobook',
}

export const statusLabels: Record<BookStatus, string> = {
  want: 'Quero ler',
  reading: 'Lendo',
  rereading: 'Relendo',
  read: 'Lido',
  abandoned: 'Abandonado',
}
