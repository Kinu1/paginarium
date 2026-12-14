import { randomUUID } from 'node:crypto'
import { expect, test, type APIRequestContext } from '@playwright/test'
import type { Book, Reading } from '../shared/contracts'
import { api, entrar, leitor } from './helpers/leitor'

function leitura(started: string, finished: string, days: string[]): Reading {
  return {
    id: randomUUID(), started, finished, days, format: 'physical',
    favorite: false, rating: null, review: '', currentPage: null, totalPages: null, progressPercent: null,
  }
}

async function adicionarLido(request: APIRequestContext, headers: Record<string, string>, title: string, readings: Reading[]) {
  const created = await request.post(api + '/books', { headers, data: { title, author: 'Autora de teste' } })
  expect(created.status()).toBe(201)
  const book: Book = await created.json()
  const saved = await request.put(api + '/books/' + book.id, { headers, data: {
    revision: book.revision, status: 'read', tags: [], plannedYears: [], readings,
  } })
  expect(saved.ok()).toBeTruthy()
  return book.id
}

test('sincroniza os dias da releitura na virada do mês só depois de salvar a ficha', async ({ page, request }) => {
  await page.clock.setFixedTime(new Date('2026-10-04T15:00:00Z'))
  const { headers, ...user } = await leitor(request)
  const title = 'As noites do rio'
  const original = leitura('2026-05-01', '2026-05', [])
  const rereading = leitura('2026-09-29', '2026-10-02', ['2026-09-30'])
  const id = await adicionarLido(request, headers, title, [original, rereading])
  await adicionarLido(request, headers, 'Caderno de viagens', [leitura('2026-09-30', '2026-10-01', ['2026-10-01'])])
  await entrar(page, user)

  const week = page.getByRole('region', { name: 'Ritmo semanal' })
  const openBook = page.getByRole('button', { name: /^Abrir As noites do rio/ })
  const dialog = page.getByRole('dialog')
  const showDays = dialog.getByRole('button', { name: 'Registrar dias de leitura', exact: true })
  const month = dialog.getByLabel('Mês do calendário')
  const day = (name: string) => dialog.getByRole('button', { name, exact: true })
  const path = api + '/books/' + id
  await expect(week).toContainText('2 dias de leitura nesta semana')
  await openBook.click()
  await expect(dialog.getByLabel('Ficha da leitura')).toHaveValue(rereading.id)
  await showDays.press('Enter')
  await expect(month).toHaveValue('2026-09')
  await expect(day('28 de setembro de 2026')).toBeDisabled()
  await expect(day('30 de setembro de 2026')).toHaveAttribute('aria-pressed', 'true')
  await day('29 de setembro de 2026').press('Space')
  await dialog.getByRole('button', { name: 'Próximo mês' }).press('Enter')
  await day('1 de outubro de 2026').press('Enter')
  await expect(day('2 de outubro de 2026')).toBeEnabled()
  await expect(day('3 de outubro de 2026')).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Próximo mês' })).toBeDisabled()

  await page.route(path, route => route.fulfill({
    status: 503, json: { message: 'Falha temporária ao salvar.' },
  }), { times: 1 })
  await dialog.getByRole('button', { name: 'Salvar ficha' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Falha temporária')
  await dialog.getByRole('button', { name: 'Fechar', exact: true }).click()
  await expect(week).toContainText('2 dias de leitura nesta semana')
  const calendar = page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('button', { name: 'Dias de leitura' })
  await calendar.click()
  await page.getByLabel('Mês', { exact: true }).selectOption('09')
  await expect(page.getByRole('button', { name: '29 de setembro de 2026', exact: true })).toBeDisabled()
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('button', { name: 'Estante' }).click()

  await openBook.click()
  await showDays.click()
  await expect(month).toHaveValue('2026-10')
  await expect(day('1 de outubro de 2026')).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByRole('button', { name: 'Salvar ficha' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(week).toContainText('3 dias de leitura nesta semana')
  const books: Book[] = await (await request.get(api + '/books', { headers })).json()
  expect(books.find(book => book.id === id)?.readings).toEqual([
    original, { ...rereading, days: ['2026-09-29', '2026-09-30', '2026-10-01'] },
  ])
  await calendar.click()
  await expect(page.getByRole('button', { name: '29 de setembro de 2026, com atividade', exact: true })).toBeEnabled()
  await page.getByLabel('Mês', { exact: true }).selectOption('10')
  const booksOnDay = page.getByRole('region', { name: 'Leituras do dia' })
  await expect(booksOnDay).toContainText('2 leituras registradas')
  await booksOnDay.getByRole('button', { name: /As noites do rio/ }).click()
  await expect(dialog.getByLabel('Ficha da leitura')).toHaveValue(rereading.id)
  await dialog.getByLabel('Ficha da leitura').selectOption(original.id)
  await showDays.click()
  await expect(month).toHaveValue('2026-05')
  await expect(day('31 de maio de 2026')).toBeEnabled()
  await dialog.getByRole('button', { name: 'Iniciar releitura' }).click()
  await showDays.click()
  await expect(month).toHaveValue('2026-10')
  await expect(day('4 de outubro de 2026')).toBeEnabled()
  await expect(day('5 de outubro de 2026')).toBeDisabled()
})
