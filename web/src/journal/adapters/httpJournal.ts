import type { Book, CatalogBook, CatalogGroup, YearState } from '@contracts/contracts'
import type { ApiClient } from '../../shared/http/apiClient'
import type { Journal } from '../Journal'
import { isPrivateCover } from '../coverPath.ts'

function withCoverFile(data: unknown, file?: File) {
  if (!file) return data
  const form = new FormData()
  form.set('data', JSON.stringify(data))
  form.set('file', file)
  return form
}

function coverRevision(book: Book): Book {
  if (!isPrivateCover(book.coverUrl)) return book
  return { ...book, coverUrl: book.coverUrl.split('?')[0] + '?v=' + book.revision }
}

export function createHttpJournal(api: ApiClient): Journal {
  return {
    list: async () => (await api.json<Book[]>('/books')).map(coverRevision),
    catalogSources: () => api.json<{ googleBooks: boolean }>('/catalog/sources'),
    search: (q, source) =>
      api.json<CatalogGroup[]>('/catalog/search?' + new URLSearchParams(source ? { q, source } : { q })),
    editions: (book) =>
      book.workKey?.startsWith('/works/')
        ? api.json<CatalogBook[]>(
            '/catalog/editions?' + new URLSearchParams({ workKey: book.workKey, author: book.author }),
          )
        : Promise.resolve([book]),
    add: async (book, file) =>
      coverRevision(
        await api.json<Book>('/books', {
          method: 'POST',
          data: withCoverFile(book, file),
        }),
      ),
    edit: async ({ id, revision }, metadata, file) =>
      coverRevision(
        await api.json<Book>('/books/' + encodeURIComponent(id), {
          method: 'PATCH',
          data: withCoverFile({ revision, ...metadata }, file),
        }),
      ),
    remove: async ({ id, revision }) => {
      await api.raw('/books/' + encodeURIComponent(id) + '?revision=' + revision, { method: 'DELETE' })
    },
    cover: async (path, signal) => {
      if (!isPrivateCover(path)) throw new Error('Caminho de capa inválido.')
      return (await api.raw(path, { signal })).blob()
    },
    save: async ({ id, revision, status, tags, plannedYears, readings }) =>
      coverRevision(
        await api.json<Book>('/books/' + encodeURIComponent(id), {
          method: 'PUT',
          data: { revision, status, tags, plannedYears, readings },
        }),
      ),
    getYear: (year) => api.json<YearState>('/years/' + year),
    saveYear: (year, state) => api.json<YearState>('/years/' + year, { method: 'PUT', data: state }),
  }
}
