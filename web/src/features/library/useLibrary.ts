import { useEffect, useState } from 'react'
import type { Book, CatalogBook } from '@contracts/contracts'
import type { BookMetadata, Journal } from '@/journal/Journal'
import { ConflictError } from '@/shared/ConflictError'

export function useLibrary(journal: Journal, notify: (message: string) => void) {
  const [books, setBooks] = useState<Book[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    journal
      .list()
      .then((items) => {
        if (active) setBooks(items)
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Não foi possível abrir a estante.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [journal, retry])

  function replace(book: Book) {
    setBooks((items) =>
      items.some((item) => item.id === book.id)
        ? items.map((item) => (item.id === book.id ? book : item))
        : [book, ...items],
    )
  }

  async function refreshAfterConflict<T>(operation: () => Promise<T>) {
    try {
      return await operation()
    } catch (reason) {
      if (reason instanceof ConflictError) {
        try {
          setBooks(await journal.list())
        } catch {
          /* O rascunho permanece no diálogo durante a indisponibilidade. */
        }
      }
      throw reason
    }
  }

  async function save(book: Book) {
    const saved = await refreshAfterConflict(() => journal.save(book))
    replace(saved)
    notify('Leitura salva na sua estante.')
    return saved
  }
  async function add(book: CatalogBook, file?: File) {
    const saved = await journal.add(book, file)
    replace(saved)
    notify(books.some(item => item.id === saved.id) ? 'Este livro já está na sua estante. Ficha aberta.' : 'Livro na sua estante.')
    return saved
  }
  async function editBook(book: Book, metadata: BookMetadata, file?: File) {
    const saved = await refreshAfterConflict(() => journal.edit(book, metadata, file))
    replace(saved)
    notify('Dados do livro atualizados.')
    return saved
  }
  async function deleteBook(book: Book) {
    await refreshAfterConflict(() => journal.remove(book))
    setBooks((items) => items.filter((item) => item.id !== book.id))
    notify('Livro excluído da estante.')
  }
  return { books, loading, error, reload: () => setRetry((n) => n + 1), add, save, editBook, deleteBook }
}
