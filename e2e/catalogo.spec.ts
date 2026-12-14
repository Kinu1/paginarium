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
const google: CatalogBook = {
  title: 'Volume de consulta',
  author: 'Autoria Google',
  coverUrl: null,
  workKey: 'google:volume_1',
  editionKey: null,
}

test('explica o alcance da busca na demonstração', async ({ page }) => {
  await page.route('**/api/auth/session', (route) => route.fulfill({ json: { user: null } }))
  await page.goto('/')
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
  test(`consulta por fonte, abre livro repetido e recupera falhas em ${width}px`, async ({ page }) => {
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
    let searches = 0
    const posts: unknown[] = []
    await page.route('**/api/**', async (route) => {
      const path = new URL(route.request().url()).pathname
      if (path.endsWith('/auth/session'))
        return route.fulfill({
          json: { user: { uid, email: 'leitora@example.test', displayName: null, emailVerified: true } },
        })
      if (path.endsWith('/catalog/sources')) return route.fulfill({ json: { googleBooks: true } })
      if (path.endsWith('/catalog/search')) {
        searches++
        if (searches === 2)
          return route.fulfill({ status: 503, json: { message: 'Os catálogos estão indisponíveis.' } })
        const data: CatalogGroup[] =
          searches === 1
            ? [
                { source: 'brasil-api', status: 'ok', books: [brazil] },
                { source: 'open-library', status: 'unavailable', books: [] },
                { source: 'google-books', status: 'ok', books: [google] },
              ]
            : [{ source: 'open-library', status: 'ok', books: [] }]
        return route.fulfill({ json: data })
      }
      if (path.endsWith('/books') && route.request().method() === 'POST') {
        posts.push(route.request().postDataJSON())
        return route.fulfill({ status: 503, json: { message: 'Falha temporária ao gravar.' } })
      }
      if (path.endsWith('/books')) return route.fulfill({ json: [book] })
      if (path.endsWith('/draft')) return route.fulfill({ json: { revision: 0, draft: null } })
      return route.fulfill({ json: [] })
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'Adicionar livro', exact: true }).click()
    const dialog = page.getByRole('dialog')
    const manual = dialog.getByRole('button', { name: 'Adicionar manualmente', exact: true })
    await expect(manual).toBeVisible()
    await expect(dialog.getByAltText('Powered by Google')).toBeVisible()
    const input = dialog.getByLabel('Título, autor ou ISBN')
    await input.fill('9786581238117')
    const search = dialog.getByRole('button', { name: 'Buscar', exact: true })
    await search.click()
    await expect(dialog.getByText('Fontes indisponíveis: Open Library.')).toBeVisible()
    const googleGroup = dialog.getByRole('region', { name: 'Google Books' })
    await dialog.getByRole('button', { name: 'Google Books (1)', exact: true }).click()
    await expect(googleGroup).toBeFocused()
    await expect(googleGroup.getByRole('link', { name: 'Google Books' })).toHaveAttribute(
      'href',
      'https://books.google.com/books/about/?id=volume_1',
    )
    await expect(googleGroup.getByRole('button', { name: /^Adicionar / })).toHaveCount(0)
    await googleGroup.getByRole('button', { name: 'Cadastrar minha edição manualmente' }).click()
    await expect(dialog.getByLabel('Título', { exact: true })).toHaveValue('')
    await expect(dialog.getByLabel('Autoria', { exact: true })).toHaveValue('')
    await dialog.getByRole('button', { name: 'Voltar à busca' }).click()
    await dialog.getByRole('button', { name: /Abrir ficha de Assombrando Adeline/ }).click()
    await expect(dialog.getByRole('heading', { name: 'Assombrando Adeline' })).toBeVisible()
    expect(posts).toHaveLength(0)
    await dialog.getByRole('button', { name: 'Fechar ficha' }).click()
    await page.getByRole('button', { name: 'Adicionar livro', exact: true }).click()
    await input.fill('Título')
    await search.click()
    await expect(dialog.getByRole('alert')).toContainText('catálogos estão indisponíveis')
    await search.click()
    await expect(dialog.getByRole('status')).toContainText('Nenhuma edição encontrada.')
    await manual.click()
    await dialog.getByLabel('Título', { exact: true }).fill('Livro manual')
    await dialog.getByLabel('Autoria', { exact: true }).fill('Autoria manual')
    await dialog.getByRole('button', { name: 'Adicionar à estante' }).click()
    await expect(dialog.getByRole('alert')).toContainText('Não foi possível adicionar o livro à estante.')
    await expect(dialog.getByLabel('Título', { exact: true })).toHaveValue('Livro manual')
    expect(posts).toEqual([
      { title: 'Livro manual', author: 'Autoria manual', coverUrl: null, workKey: null, editionKey: null },
    ])
  })
}
