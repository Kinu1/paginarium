import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { fixture } from './fixtures/challenge-db.mjs'
import { PrismaDraftsStore } from '../dist/modules/drafts/prisma-drafts.store.js'
import { bookView } from '../dist/modules/library/persistence/prisma-library.repository.js'
import { draftInput, importInput } from '../dist/modules/drafts/draft.schema.js'
import { DraftsController } from '../dist/modules/drafts/drafts.controller.js'

test('isola rascunhos, detecta disputa e mantém o descarte versionado por livro', async () => {
  const { db, owner, other, foreign, books, close } = await fixture()
  const store = new PrismaDraftsStore(db)
  const id = books[0]
  try {
    const base = await db.book.findUnique({ where: { id }, select: bookView })
    const draft = { base, book: { ...base, tags: ['pendente'] }, readingId: '' }
    assert.deepEqual(await store.read(owner, id), { revision: 0, draft: null })
    await assert.rejects(store.read(other, id), { kind: 'not-found' })
    await assert.rejects(store.write(other, id, { revision: 0, draft }), { kind: 'not-found' })
    assert.equal(draftInput(foreign.id).safeParse({ revision: 0, draft }).success, false)
    const writes = await Promise.allSettled([
      store.write(owner, id, { revision: 0, draft }), store.write(owner, id, { revision: 0, draft }),
    ])
    assert.equal(writes.filter(item => item.status === 'fulfilled').length, 1)
    assert.equal(writes.find(item => item.status === 'rejected').reason.kind, 'conflict')
    assert.deepEqual((await store.read(owner, id)).draft, draft)
    const cleared = await store.write(owner, id, { revision: 1, draft: null })
    assert.deepEqual(cleared, { revision: 2, draft: null })
    await assert.rejects(store.write(owner, id, { revision: 0, draft }), { kind: 'conflict' })
    const saved = await db.book.findUnique({ where:{ id }, select: bookView })
    assert.deepEqual(saved, base)
    await db.book.delete({ where:{ id } })
    assert.equal(await db.bookDraft.findUnique({ where:{ bookId:id } }), null)
  } finally { await close() }
})

test('a ponte importa várias resenhas, recupera leitura apenas local e conserva o livro salvo', async () => {
  const { db, owner, other, foreign, books, close } = await fixture()
  const store = new PrismaDraftsStore(db)
  const controller = new DraftsController(store)
  const id = books[0]
  const done = randomUUID()
  const local = randomUUID()
  try {
    await db.book.update({ where: { id }, data: { status: 'read' } })
    await db.reading.create({ data: { id: done, bookId: id, position: 0, format: 'ebook', days: ['2026-01-02'],
      finished: '2026-01', favorite: true, rating: 4.5, progressPercent: 100, review: 'Resenha original' } })
    const entries = [
      { bookId: id, readingId: done, review: 'Alternativa do aparelho' },
      { bookId: id, readingId: local, review: 'Uma releitura apenas local' },
      { bookId: id, readingId: local, review: 'Uma releitura apenas local' },
      { bookId: foreign.id, readingId: randomUUID(), review: 'Outro livro' },
    ]
    const file = { version:1, owner, entries }
    assert.equal(importInput.safeParse({...file, entries:[{...entries[0],review:' '}]}).success, false)
    assert.throws(() => controller.importReviews(other, file), error => error.getStatus() === 403)
    assert.deepEqual(await controller.importReviews(owner, file), { imported:2, skipped:2 })
    const { draft } = await store.read(owner,id)
    assert.equal(draft.base.readings.length, 1)
    assert.equal(draft.book.readings.length, 2)
    assert.equal(draft.book.status, 'rereading')
    assert.equal(draft.book.readings[0].review, 'Resenha original\n\nAlternativa do aparelho')
    assert.equal(draft.book.readings[1].review, 'Uma releitura apenas local')
    assert.equal(draft.book.readings[0].rating, 4.5)
    assert.deepEqual(await controller.importReviews(owner, file), { imported:0, skipped:4 })
    assert.deepEqual((await store.read(other, foreign.id)).draft, null)
    const saved = await db.book.findUnique({ where:{ id }, select: bookView })
    assert.deepEqual(saved, draft.base)
  } finally { await close() }
})
