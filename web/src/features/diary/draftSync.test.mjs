import assert from 'node:assert/strict'
import test from 'node:test'
import { DraftSync } from './draftSync.ts'
import { draftKey, readDraft } from './draft.ts'
import { ConflictError } from '../../shared/ConflictError.ts'

const book = { id: 'livro', revision: 3, title: 'Um livro', author: 'Autoria', coverUrl: null, workKey: null, editionKey: null,
  status: 'read', tags: [], plannedYears: [], readings: [{ id: 'leitura', format: 'physical', started: null,
    currentPage: null, totalPages: null, progressPercent: null, days: [], finished: '2026-01', favorite: true, rating: 4.5, review: 'Resenha salva' }] }
const draft = review => ({ base: book, book: { ...book, readings: [{ ...book.readings[0], review }] }, readingId: 'leitura' })

function disk() {
  const data = new Map()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  } })
  return data
}
function cloud() {
  let version = { revision: 0, draft: null }
  return {
    read: async () => structuredClone(version),
    write: async (_id, revision, draft) => {
      if (version.revision !== revision) throw new ConflictError()
      version = { revision: revision + 1, draft }
      return structuredClone(version)
    },
  }
}

test('preserva a resenha durante falha e restaura em outro aparelho sem publicar a ficha', async () => {
  disk()
  const api = cloud()
  let online = false
  const connection = {
    read: (...args) => online ? api.read(...args) : Promise.reject(new Error('Offline')),
    write: (...args) => api.write(...args),
  }
  const key = draftKey('primeira-conta', book.id)
  const a = new DraftSync(key, book.id, connection)
  a.start(() => {})
  a.change(draft('Trecho no computador'))
  await a.flush()
  a.stop()
  assert.equal(readDraft(key, book.id).book.readings[0].review, 'Trecho no computador')
  assert.equal(readDraft(draftKey('segunda-conta', book.id), book.id), null)
  assert.equal((await api.read()).draft, null)
  online = true
  const b = new DraftSync(key, book.id, connection)
  b.start(() => {})
  await b.flush()
  b.stop()
  assert.equal((await api.read()).draft.book.readings[0].rating, 4.5)
  disk()
  const mobile = new DraftSync(key, book.id, connection)
  const events = []
  mobile.start(event => events.push(event))
  await mobile.flush()
  assert.equal(events.find(event => event.kind === 'load').draft.book.readings[0].review, 'Trecho no computador')
  assert.equal(book.readings[0].review, 'Resenha salva')
  mobile.change(null)
  await mobile.flush()
  mobile.stop()
  assert.deepEqual(await api.read(), { revision: 2, draft: null })
  assert.equal(readDraft(key, book.id), null)
})

test('versões concorrentes aguardam escolha e a união preserva os textos, a nota e a seleção', async () => {
  disk()
  const api = cloud()
  const key = draftKey('mesma-pessoa', book.id)
  const a = new DraftSync(key, book.id, api)
  const b = new DraftSync(key, book.id, api)
  const conflicts = []
  a.start(() => {})
  b.start(event => { if (event.kind === 'conflict') conflicts.push(event.version) })
  await Promise.all([a.flush(), b.flush()])
  a.change(draft('Frase do computador'))
  await a.flush()
  b.change(draft('Frase do celular'))
  await b.flush()
  assert.equal(conflicts.length, 1)
  assert.equal((await api.read()).draft.book.readings[0].review, 'Frase do computador')
  b.choose(true)
  await b.flush()
  const saved = (await api.read()).draft
  assert.equal(saved.book.readings[0].review, 'Frase do computador\n\nFrase do celular')
  assert.equal(saved.book.readings[0].rating, 4.5)
  assert.equal(saved.readingId, 'leitura')
  a.stop()
  b.stop()
})

test('uma resposta tardia de outra sessão não relê nem grava a cópia da nova conta', async () => {
  disk()
  let finish
  const pending = new Promise(resolve => { finish = resolve })
  const sent = []
  const api = { read: () => pending, write: (...args) => sent.push(args) }
  const old = new DraftSync(draftKey('antiga', book.id), book.id, api)
  old.start(() => {})
  old.change(draft('Só da primeira pessoa'))
  const waiting = old.flush()
  old.stop()
  const nextKey = draftKey('nova', book.id)
  const next = new DraftSync(nextKey, book.id, null)
  next.start(() => {})
  finish({ revision: 0, draft: null })
  await waiting
  assert.deepEqual(sent, [])
  assert.equal(readDraft(nextKey, book.id), null)
  next.stop()
})
