import assert from 'node:assert/strict'
import test from 'node:test'
import { createApiClient } from './apiClient.ts'
import { ConflictError } from '../ConflictError.ts'
import { createHttpJournal } from '../../journal/adapters/httpJournal.ts'
import { createChallengesApi } from '../../features/challenges/challengesApi.ts'

test('livros e desafios usam a mesma base e pedem uma credencial atual a cada requisição', async () => {
  let credential = 0
  const requests = []
  const api = createApiClient(
    'https://example.test/api/',
    async () => 'leitor-' + ++credential,
    async (url, init) => {
      requests.push({ url, ...init })
      return Response.json([])
    },
  )
  await createHttpJournal(api).list()
  await createChallengesApi(api).listMine()
  assert.deepEqual(
    requests.map((r) => r.url),
    ['https://example.test/api/books', 'https://example.test/api/challenges/mine'],
  )
  assert.deepEqual(
    requests.map((r) => r.headers.get('Authorization')),
    ['Bearer leitor-1', 'Bearer leitor-2'],
  )
  assert.ok(requests.every((r) => r.redirect === 'error' && !r.headers.has('Content-Type') && r.signal))
})

test('preserva o contrato JSON, multipart, revisão e exclusão com resposta vazia', async () => {
  const book = { id: 'b', revision: 3, coverUrl: '/books/b/cover', title: 'Livro', author: 'Autoria' }
  const requests = []
  const api = createApiClient(
    '/api',
    async () => 'leitor',
    async (url, init) => {
      requests.push({ url, ...init })
      return init.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json(book)
    },
  )
  const journal = createHttpJournal(api)
  const metadata = { title: 'Edição', author: 'Autoria' }
  const saved = await journal.edit(book, metadata)
  assert.equal(saved.coverUrl, '/books/b/cover?v=3')
  assert.equal(requests[0].headers.get('Content-Type'), 'application/json')
  assert.deepEqual(JSON.parse(requests[0].body), { revision: 3, ...metadata })
  await journal.edit(book, metadata, new File(['capa'], 'capa.jpg', { type: 'image/jpeg' }))
  assert.equal(requests[1].headers.get('Content-Type'), null)
  assert.equal(requests[1].body.get('file').name, 'capa.jpg')
  assert.deepEqual(JSON.parse(requests[1].body.get('data')), { revision: 3, ...metadata })
  await journal.remove(book)
  assert.equal(requests[2].url, '/api/books/b?revision=3')
})

test('encaminha o cancelamento da capa e distingue o conflito de revisão das demais falhas', async () => {
  const controller = new AbortController()
  const journal = createHttpJournal(
    createApiClient(
      '/api',
      async () => 'leitor',
      async (url, init) => {
        if (url === '/api/books/b/cover?v=4') {
          assert.equal(init.signal, controller.signal)
          return new Response('imagem')
        }
        if (url === '/api/books') return Response.json({ message: 'Revisão desatualizada.' }, { status: 409 })
        return Response.json({ message: ['Campo obrigatório.', 'Confira o título.'] }, { status: 400 })
      },
    ),
  )
  assert.equal(await (await journal.cover('/books/b/cover?v=4', controller.signal)).text(), 'imagem')
  await assert.rejects(
    journal.cover('https://example.test/externo', controller.signal),
    /Caminho de capa inválido/,
  )
  await assert.rejects(
    journal.list(),
    (error) => error instanceof ConflictError && error.message === 'Revisão desatualizada.',
  )
  await assert.rejects(journal.search('consulta'), /Campo obrigatório\. Confira o título\./)
})
