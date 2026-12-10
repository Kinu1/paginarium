import type { Book, YearState } from '@contracts/contracts'
import type { Journal } from '../Journal'
import { ConflictError } from '../../shared/ConflictError'
import { withReadingDefaults } from '../reading.ts'
import { demoCatalog, emptyYear, initialShelf, newShelfBook } from './demoCatalog'

const shelfKey = 'paginarium:demo:v1:books'
const yearKey = (year: number) => 'paginarium:demo:v1:year:' + year
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('pt-BR')
function load<T>(key: string, start: () => T): T {
  const stored = localStorage.getItem(key)
  if (stored !== null) return JSON.parse(stored) as T
  const value = start()
  localStorage.setItem(key, JSON.stringify(value))
  return value
}
function exclusive<T>(key: string, operation: () => T): Promise<T> {
  return navigator.locks ? navigator.locks.request(key, operation) : Promise.resolve().then(operation)
}
const shelf = () => load(shelfKey, initialShelf).map(withReadingDefaults)
function assertRevision(books: Book[], book: Book) {
  const pos = books.findIndex((item) => item.id === book.id)
  if (pos < 0 || books[pos].revision !== book.revision) throw new ConflictError()
  return pos
}
function dataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Não foi possível guardar a imagem neste aparelho.'))
    reader.onload = () => resolve(String(reader.result))
    reader.readAsDataURL(file)
  })
}
function personalYear(year: number): YearState {
  const state = load(yearKey(year), emptyYear)
  state.squareLabels ??= {}
  const ids = new Set(shelf().map((book) => book.id))
  for (const group of ['squares', 'letters', 'colors', 'monthly', 'rounds'] as const) {
    state[group] = Object.fromEntries(
      Object.entries(state[group]).filter(([, id]) => ids.has(id) || (group === 'squares' && id === '*')),
    )
  }
  return state
}
export const demoJournal: Journal = {
  list: async () => shelf(),
  catalogSources: async () => ({ googleBooks: false }),
  search: async (q) => [{ source: 'demo', status: 'ok', books: demoCatalog.filter((b) => fold(b.title + ' ' + b.author).includes(fold(q))) }],
  editions: async (b) => [b],
  add: async (data, file) =>
    exclusive(shelfKey, async () => {
      const books = shelf()
      const existing = books.find((b) =>
        data.workKey
          ? b.workKey === data.workKey
          : !b.workKey && fold(b.title) === fold(data.title) && fold(b.author) === fold(data.author),
      )
      if (existing) return existing
      const book = newShelfBook(file ? { ...data, coverUrl: await dataUrl(file) } : data)
      localStorage.setItem(shelfKey, JSON.stringify([...books, book]))
      return book
    }),
  edit: async (book, metadata, file) =>
    exclusive(shelfKey, async () => {
      const books = shelf()
      const pos = assertRevision(books, book)
      const saved = { ...books[pos], ...metadata, revision: book.revision + 1 }
      if (file) saved.coverUrl = await dataUrl(file)
      if (
        !saved.workKey &&
        books.some(
          (other) =>
            other.id !== saved.id &&
            !other.workKey &&
            fold(other.title) === fold(saved.title) &&
            fold(other.author) === fold(saved.author),
        )
      )
        throw new Error('Já existe um livro manual com este título e autoria na sua estante.')
      books[pos] = saved
      localStorage.setItem(shelfKey, JSON.stringify(books))
      return saved
    }),
  remove: async (book) =>
    exclusive(shelfKey, () => {
      const books = shelf()
      const pos = assertRevision(books, book)
      books.splice(pos, 1)
      localStorage.setItem(shelfKey, JSON.stringify(books))
    }),
  cover: async () => {
    throw new Error('Esta capa exige uma conta.')
  },
  save: async (book) =>
    exclusive(shelfKey, () => {
      const books = shelf()
      const pos = books.findIndex((b) => b.id === book.id)
      if (pos < 0 || book.revision !== books[pos].revision) throw new ConflictError()
      const saved = { ...book, revision: book.revision + 1 }
      books[pos] = saved
      localStorage.setItem(shelfKey, JSON.stringify(books))
      return saved
    }),
  getYear: async (y) => personalYear(y),
  saveYear: async (y, state) =>
    exclusive(yearKey(y), () => {
      const current = personalYear(y)
      if (current.revision !== state.revision) throw new ConflictError()
      const saved = { ...state, squareLabels: state.squareLabels ?? current.squareLabels, revision: state.revision + 1 }
      localStorage.setItem(yearKey(y), JSON.stringify(saved))
      return saved
    }),
}
