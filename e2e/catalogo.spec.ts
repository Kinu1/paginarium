import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import type { CatalogBook, Book, CatalogGroup } from '../shared/contracts'

const brazil: CatalogBook = {
  title: 'Assombrando Adeline',
  author: 'Autoria de teste',
  coverUrl: null,
  workKey: null,
  editionKey: 'isbn:9786581238117',
}
const work: CatalogBook = {
  title: 'A casa das marés',
  author: 'Pessoa de teste',
  coverUrl: null,
  workKey: '/works/OL12W',
  editionKey: '/books/OL31M',
}
const selectedEdition: CatalogBook = {
  ...work,
  title: 'A casa das marés: edição especial',
  editionKey: '/books/OL32M',
}
const exactBook: CatalogBook = {
  ...brazil,
  title: 'Assombrando Adeline: edição pelo ISBN',
  workKey: '/works/OL13W',
  editionKey: '/books/OL41M',
}
const google: CatalogBook = {
  title: 'Volume de consulta',
  author: 'Autoria Google',
  coverUrl: null,
  workKey: 'google:volume_1',
  editionKey: null,
}

test('explica o alcance da busca na demonstração', async ({ page }) => {
  await page.route('**/api/auth/session', (route) => route.fulfill({ json: { user: null } }))
  await page.goto('/app')
  await page.getByRole('button', { name: 'Adicionar livro', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(/A demonstração pesquisa livros fictícios/)).toBeVisible()
  await dialog.getByLabel('Título, autor ou ISBN').fill('O jogador')
  await dialog.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect(dialog.getByRole('status')).toContainText('Nenhuma edição encontrada')
  await expect(dialog.getByRole('button', { name: 'Adicionar manualmente', exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Entrar para buscar no catálogo completo' }).click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Entre no Paginarium' })).toBeVisible()
})

for (const width of [390, 1440]) {
  test(`reúne o catálogo, separa o Google Books e preserva o cadastro manual em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const uid = randomUUID()
    const book: Book = {
      ...brazil,
      id: randomUUID(),
      status: 'read',
      revision: 4,
      readings: [],
      tags: ['já salvo'],
      plannedYears: [],
    }
    let retries = 0
    const searches: (string | null)[] = []
    const posts: CatalogBook[] = []
    await page.route('**/api/**', async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname.endsWith('/auth/session'))
        return route.fulfill({
          json: { user: { uid, email: 'leitora@example.test', displayName: null, emailVerified: true } },
        })
      if (url.pathname.endsWith('/catalog/sources')) return route.fulfill({ json: { googleBooks: true } })
      if (url.pathname.endsWith('/catalog/editions')) {
        expect(url.searchParams.get('workKey')).toBe(work.workKey)
        return route.fulfill({ json: [selectedEdition, work] })
      }
      if (url.pathname.endsWith('/catalog/search')) {
        const source = url.searchParams.get('source')
        searches.push(source)
        const q = url.searchParams.get('q')
        if (q === 'Título' && ++retries === 1)
          return route.fulfill({ status: 503, json: { message: 'Os catálogos estão indisponíveis.' } })
        const data: CatalogGroup[] = source === 'google-books'
          ? [{ source: 'google-books', status: 'ok', books: [google] }]
          : q === '9786581238117'
            ? [
                { source: 'brasil-api', status: 'ok', books: [brazil], matchedIsbn: q },
                { source: 'open-library', status: 'ok', books: [exactBook], matchedIsbn: q },
              ]
            : [{ source: 'open-library', status: 'ok', books: q === 'Título' ? [] : [work] }]
        return route.fulfill({ json: data })
      }
      if (url.pathname.endsWith('/books') && route.request().method() === 'POST') {
        const data: CatalogBook = route.request().postDataJSON()
        posts.push(data)
        if ([selectedEdition.editionKey, exactBook.editionKey].includes(data.editionKey))
          return route.fulfill({ json: { ...book, ...data, id: randomUUID(), tags: [] } })
        return route.fulfill({ status: 503, json: { message: 'Falha temporária ao gravar.' } })
      }
      if (url.pathname.endsWith('/books')) return route.fulfill({ json: [book] })
      if (url.pathname.endsWith('/draft')) return route.fulfill({ json: { revision: 0, draft: null } })
      return route.fulfill({ json: [] })
    })
    await page.goto('/app')
    const openCatalog = page.getByRole('button', { name: 'Adicionar livro', exact: true })
    await openCatalog.click()
    const dialog = page.getByRole('dialog')
    const logo = dialog.getByAltText('Powered by Google')
    const manual = dialog.getByRole('button', { name: 'Adicionar manualmente', exact: true })
    const input = dialog.getByLabel('Título, autor ou ISBN')
    const search = dialog.getByRole('button', { name: 'Buscar', exact: true })
    await expect(manual).toBeVisible()
    await expect(logo).toHaveCount(0)
    await input.fill('9786581238117')
    await search.click()
    const list = dialog.getByRole('list', { name: 'Resultados da busca', exact: true })
    await expect(list.getByRole('listitem')).toHaveCount(2)
    await expect(list.getByRole('link', { name: 'BrasilAPI' })).toBeVisible()
    await expect(list.getByRole('link', { name: 'Open Library' })).toBeVisible()
    await expect(logo).toHaveCount(0)
    expect(searches).toEqual([null])
    await expect(list.getByText('ISBN exato: 9786581238117')).toHaveCount(2)
    await expect(list.getByRole('button', { name: /^Escolher edição/ })).toHaveCount(0)
    await list.getByText(exactBook.title, { exact: true }).and(list.getByRole('strong')).click()
    await expect(list).toBeVisible()
    expect(posts).toHaveLength(0)
    await list.getByRole('button', { name: /^Adicionar à estante Assombrando Adeline: edição pelo ISBN/ }).click()
    await expect(dialog.getByRole('heading', { name: exactBook.title, exact: true })).toBeVisible()
    expect(posts).toEqual([exactBook])
    await dialog.getByRole('button', { name: 'Fechar ficha' }).click()

    await openCatalog.click()
    await input.fill('9786581238117')
    await search.click()
    await dialog.getByRole('button', { name: /^Abrir ficha Assombrando Adeline de / }).click()
    await expect(dialog.getByRole('heading', { name: 'Assombrando Adeline', exact: true })).toBeVisible()
    expect(posts).toEqual([exactBook])
    await dialog.getByRole('button', { name: 'Fechar ficha' }).click()

    await openCatalog.click()
    await input.fill(work.title)
    await search.click()
    await dialog.getByRole('button', { name: /^Escolher edição A casa das marés/ }).click()
    await expect(dialog.getByRole('heading', { name: 'Edições de A casa das marés' })).toBeFocused()
    const editions = dialog.getByRole('list', { name: 'Edições disponíveis' })
    await editions.getByText(selectedEdition.title, { exact: true }).and(editions.getByRole('strong')).click()
    expect(posts).toEqual([exactBook])
    await editions.getByRole('button', { name: /^Adicionar à estante A casa das marés: edição especial/ }).click()
    await expect(dialog.getByRole('heading', { name: selectedEdition.title })).toBeVisible()
    expect(posts).toEqual([exactBook, selectedEdition])
    await dialog.getByRole('button', { name: 'Fechar ficha' }).click()

    await openCatalog.click()
    await dialog.getByRole('button', { name: 'Consultar no Google Books' }).click()
    await expect(logo).toBeVisible()
    expect(searches).toEqual([null, null, null])
    await input.fill('Um volume para consultar')
    await search.click()
    const googleList = dialog.getByRole('list', { name: 'Resultados da busca no Google Books' })
    await expect(googleList.getByRole('link', { name: 'Abrir no Google Books' })).toHaveAttribute(
      'href',
      'https://books.google.com/books/about/?id=volume_1',
    )
    await expect(googleList.getByRole('button', { name: /^Adicionar / })).toHaveCount(0)
    await expect(list).toHaveCount(0)
    expect(searches).toEqual([null, null, null, 'google-books'])
    await manual.click()
    await expect(dialog.getByLabel('Título', { exact: true })).toHaveValue('')
    await expect(dialog.getByLabel('Autoria', { exact: true })).toHaveValue('')
    await expect(logo).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Voltar à busca', exact: true }).click()
    await dialog.getByRole('button', { name: 'Voltar à busca principal' }).click()
    await expect(logo).toHaveCount(0)
    await expect(googleList).toHaveCount(0)
    await input.fill('Título')
    await search.click()
    await expect(dialog.getByRole('alert')).toContainText('catálogos estão indisponíveis')
    await search.click()
    await expect(dialog.getByRole('status')).toContainText('Nenhuma edição encontrada.')
    await manual.click()
    await dialog.getByLabel('Título', { exact: true }).fill('Livro manual')
    await dialog.getByLabel('Autoria', { exact: true }).fill('Autoria manual')
    await dialog.getByRole('button', { name: 'Adicionar à estante', exact: true }).click()
    await expect(dialog.getByRole('alert')).toContainText('Não foi possível adicionar o livro à estante.')
    await expect(dialog.getByLabel('Título', { exact: true })).toHaveValue('Livro manual')
    expect(posts).toEqual([
      exactBook,
      selectedEdition,
      { title: 'Livro manual', author: 'Autoria manual', coverUrl: null, workKey: null, editionKey: null },
    ])
  })
}

test('some com o resultado ao editar ou limpar e ignora resposta de busca antiga', async ({ page }) => {
  const uid = randomUUID()
  let releaseOld!: () => void
  const pendingOld = new Promise<void>((resolve) => { releaseOld = resolve })
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/auth/session')) {
      return route.fulfill({ json: { user: { uid, email: 'leitora@example.test', displayName: null, emailVerified: true } } })
    }
    if (url.pathname.endsWith('/catalog/sources')) return route.fulfill({ json: { googleBooks: false } })
    if (url.pathname.endsWith('/catalog/search')) {
      const term = url.searchParams.get('q')
      if (term === 'Busca atrasada') await pendingOld
      return route.fulfill({
        json: [{ source: 'open-library', status: 'ok', books: [term === 'Atual' ? selectedEdition : work] }],
      })
    }
    return route.fulfill({ json: [] })
  })
  try {
    await page.goto('/app')
    await page.getByRole('button', { name: 'Adicionar livro', exact: true }).click()
    const dialog = page.getByRole('dialog')
    const input = dialog.getByLabel('Título, autor ou ISBN')
    const search = dialog.getByRole('button', { name: 'Buscar', exact: true })
    await input.fill('Primeira busca')
    await search.click()
    await expect(dialog.getByText(work.title, { exact: true }).and(dialog.getByRole('strong'))).toBeVisible()
    await input.fill('Busca atrasada')
    await expect(dialog.getByText(work.title, { exact: true }).and(dialog.getByRole('strong'))).toHaveCount(0)
    const oldRequest = page.waitForRequest((request) => request.url().includes('q=Busca+atrasada'))
    await search.click()
    await oldRequest
    await input.fill('')
    await expect(search).toBeDisabled()
    await expect(dialog.getByRole('list')).toHaveCount(0)
    await input.fill('Atual')
    await search.click()
    await expect(dialog.getByText(selectedEdition.title, { exact: true }).and(dialog.getByRole('strong'))).toBeVisible()
    const oldResponse = page.waitForResponse((response) => response.url().includes('q=Busca+atrasada'))
    releaseOld()
    await (await oldResponse).finished()
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    await expect(dialog.getByText(work.title, { exact: true }).and(dialog.getByRole('strong'))).toHaveCount(0)
    await expect(dialog.getByText(selectedEdition.title, { exact: true }).and(dialog.getByRole('strong'))).toBeVisible()
    await input.fill('')
    await expect(dialog.getByRole('list')).toHaveCount(0)
  } finally {
    releaseOld()
  }
})
