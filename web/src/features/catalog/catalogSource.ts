import type { CatalogBook, CatalogSource } from '@contracts/contracts'

export const sourceNames: Record<CatalogSource, string> = {
  'open-library': 'Open Library',
  'google-books': 'Google Books',
  'brasil-api': 'BrasilAPI',
  demo: 'Demonstração',
}

export function sourceLink(book: CatalogBook) {
  if (book.workKey?.match(/^google:[\w-]{1,80}$/))
    return {
      name: 'Google Books',
      url: 'https://books.google.com/books/about/?id=' + encodeURIComponent(book.workKey.slice(7)),
    }
  if (book.editionKey?.match(/^isbn:97[89]\d{10}$/))
    return {
      name: 'BrasilAPI',
      url:
        'https://brasilapi.com.br/api/isbn/v1/' + book.editionKey.slice(5) + '?providers=cbl,mercado-editorial',
    }
  const key = book.editionKey?.match(/^\/books\/OL\d+M$/)?.[0] ?? book.workKey?.match(/^\/works\/OL\d+W$/)?.[0]
  return key ? { name: 'Open Library', url: 'https://openlibrary.org' + key } : null
}

const normalize = (s: string) => s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR')
export function sameCatalogBook(a: CatalogBook, b: CatalogBook) {
  if (a.workKey || b.workKey) return a.workKey === b.workKey
  if (a.editionKey || b.editionKey) return a.editionKey === b.editionKey
  return normalize(a.title) === normalize(b.title) && normalize(a.author) === normalize(b.author)
}
