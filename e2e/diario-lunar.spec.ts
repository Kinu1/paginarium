import { expect, test, type Page } from '@playwright/test'
import type { Book } from '../shared/contracts'
import { api, entrar, leitor, web } from './helpers/leitor'

async function observeSounds(page: Page) {
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
      start.apply(this, args)
      const sounds = Number(document.documentElement.dataset.sounds ?? 0)
      document.documentElement.dataset.sounds = String(sounds + 1)
    }
  })
}

const soundCount = (page: Page) => page.evaluate(() => Number(document.documentElement.dataset.sounds ?? 0))

test('a estante resume a semana e abre diretamente o registro de leitura', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.setFixedTime(new Date('2026-12-02T15:00:00Z'))
  await page.goto('/app')

  const weekly = page.getByRole('region', { name: 'Ritmo semanal' })
  await expect(weekly.getByRole('listitem')).toHaveCount(7)
  await expect(weekly.getByText('1 dia de leitura nesta semana')).toBeVisible()
  await expect(weekly.getByRole('listitem').filter({ hasText: ', com leitura' })).toHaveCount(1)
  await expect(weekly.getByRole('listitem').filter({ hasText: ', hoje' })).toHaveAttribute('aria-current', 'date')
  await page.evaluate(() => {
    const shelfKey = 'paginarium:demo:v1:books'
    const books: Book[] = JSON.parse(localStorage.getItem(shelfKey)!)
    const book = books[0]
    const completed = {
      ...book.readings[0], id: crypto.randomUUID(), started: '2026-10-01', finished: '2026-10-02', days: [],
      currentPage: 210, progressPercent: 100,
    }
    book.status = 'rereading'
    book.readings.unshift(completed)
    localStorage.setItem(shelfKey, JSON.stringify(books))
    const draft = { ...book, readings: [{ ...completed, review: 'Rascunho de uma leitura anterior.' }, ...book.readings.slice(1)] }
    localStorage.setItem('paginarium:rascunho:demo:' + encodeURIComponent(book.id), JSON.stringify({
      base: book, book: draft, readingId: completed.id,
    }))
  })
  await page.reload()

  const register = page.getByRole('button', { name: 'Registrar leitura', exact: true })
  await register.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'O atlas das marés' })
  await expect(dialog.getByLabel('Página atual')).toBeFocused()
  await expect(dialog.getByLabel('Página atual')).toHaveValue('42')
  await expect(dialog.getByText('Rascunho recuperado neste aparelho.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Fechar ficha' }).click()
  await expect(register).toBeFocused()

  await weekly.getByRole('button', { name: 'Ver calendário' }).click()
  await expect(page.getByRole('heading', { name: 'Dias de leitura', level: 1 })).toBeFocused()
})

for (const width of [390, 1440]) {
  test('toca ao trocar de coleção em ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 880 })
    await observeSounds(page)
    await page.goto('/app')
    async function chooseCollection(label: string) {
      if (width === 390) await page.getByLabel('Coleção', { exact: true }).selectOption({ label })
      else await page.getByRole('complementary').getByRole('button', { name: label, exact: true }).click()
    }

    await chooseCollection('Favoritos')
    await expect(page.getByRole('heading', { name: 'Meus favoritos' })).toBeVisible()
    expect(await soundCount(page)).toBe(0)

    await page.getByRole('button', { name: 'Sons do diário' }).click()
    await chooseCollection('Lista do ano')
    await expect(page.getByRole('heading', { name: 'Lista do ano', exact: true, level: 1 })).toBeVisible()
    await expect.poll(() => soundCount(page)).toBe(1)
    await chooseCollection('Lista do ano')
    await chooseCollection('Favoritos')
    await expect.poll(() => soundCount(page)).toBe(2)
    await chooseCollection(width === 390 ? 'Todos os livros' : 'Estante')
    await expect(page.getByRole('heading', { name: 'Meus livros' })).toBeVisible()
    await expect.poll(() => soundCount(page)).toBe(3)
  })
}

test('mantém o foco na navegação e toca apenas os sons escolhidos', async ({ page }) => {
  await observeSounds(page)
  await page.goto('/app')
  const navigation = page.getByRole('navigation', { name: 'Navegação principal' })
  const toggle = page.getByRole('button', { name: 'Sons do diário' })
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await navigation.getByRole('button', { name: 'Livros lidos' }).press('Enter')
  await expect(page.getByRole('heading', { name: 'Livros lidos', level: 1 })).toBeFocused()
  await page.getByRole('combobox', { name: 'Mês', exact: true }).selectOption('01')
  expect(await soundCount(page)).toBe(0)

  await toggle.click()
  await navigation.getByRole('button', { name: 'Dias de leitura' }).click()
  await expect(page.locator('.lunar-view:visible')).toHaveCSS('animation-name', 'lunar-view-enter')
  await expect.poll(() => soundCount(page)).toBe(1)
  await navigation.getByRole('button', { name: 'Livros lidos' }).click()
  await expect(page.getByRole('combobox', { name: 'Mês', exact: true })).toHaveValue('01')
  await expect.poll(() => soundCount(page)).toBe(2)
  await page.reload()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')

  const cover = page.getByRole('button', { name: /^Abrir O atlas das marés/ })
  await cover.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveCSS('animation-name', 'lunar-open-page')
  await expect.poll(() => soundCount(page)).toBe(1)
  await dialog.getByRole('button', { name: 'Fechar ficha' }).click()
  await expect(cover).toBeFocused()
  await toggle.click()
  await navigation.getByRole('button', { name: 'Desafios', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Bingo literário' })).toBeVisible()
  expect(await soundCount(page)).toBe(1)
  await page.reload()
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
})

test('respeita movimento reduzido e mantém as quatro abas acessíveis por toque', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
  try {
    const page = await context.newPage()
    await page.goto(web + '/app')
    const nav = page.getByRole('navigation', { name: 'Navegação no celular' })
    for (const [tab, title] of [
      ['Lidos', 'Livros lidos'], ['Calendário', 'Dias de leitura'],
      ['Desafios', 'Desafios'], ['Estante', 'Minha estante'],
    ]) {
      await nav.getByRole('button', { name: tab, exact: true }).tap()
      await expect(page.getByRole('heading', { name: title, level: 1 })).toBeFocused()
      await expect(page.locator('.lunar-view:visible')).toHaveCSS('animation-name', 'none')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    }
    await page.getByRole('button', { name: 'Registrar leitura', exact: true }).tap()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toHaveCSS('animation-name', 'none')
    await expect(dialog.getByText('Progresso', { exact: true })).toBeFocused()
    await expect(dialog.getByLabel('Página atual')).not.toBeFocused()
    await dialog.getByRole('button', { name: 'Registrar dias de leitura' }).tap()
    await expect(dialog.getByRole('button', { name: 'Registrar dias de leitura' })).toHaveAttribute('aria-expanded', 'true')
  } finally {
    await context.close()
  }
})

test('confirma com som e constelação somente após salvar uma conclusão', async ({ page, request }) => {
  await observeSounds(page)
  const user = await leitor(request)
  const book = await request.post(api + '/books', {
    headers: user.headers, data: { title: 'As noites de papel', author: 'Autoria de teste' },
  })
  expect(book.status()).toBe(201)
  await entrar(page, user)
  await page.getByRole('button', { name: 'Sons do diário' }).click()
  await page.getByRole('button', { name: /^Abrir As noites de papel/ }).click()
  await expect.poll(() => soundCount(page)).toBe(1)
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Situação na estante').selectOption('read')
  await page.route('**/api/books/*', route => route.request().method() === 'PUT'
    ? route.fulfill({ status: 503, json: { message: 'Serviço indisponível para o teste.' } })
    : route.continue())
  await dialog.getByRole('button', { name: 'Salvar ficha' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Serviço indisponível')
  expect(await soundCount(page)).toBe(1)
  await page.unroute('**/api/books/*')
  await dialog.getByRole('button', { name: 'Salvar ficha' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Leitura concluída e registrada.' })).toBeVisible()
  await expect(page.locator('.reading-constellation')).toBeVisible()
  await expect.poll(() => soundCount(page)).toBe(2)
})

test('desfazer uma conclusão antes de salvar não cria histórico e preserva a leitura em andamento', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/app')
  const register = page.getByRole('button', { name: 'Registrar leitura', exact: true })
  const dialog = page.getByRole('dialog')
  const status = dialog.getByLabel('Situação na estante')
  const history = dialog.getByLabel('Ficha da leitura')
  const current = dialog.getByLabel('Página atual')
  const total = dialog.getByLabel('Total de páginas')
  await register.click()
  await expect(status).toHaveValue('reading')
  await expect(current).toHaveValue('42')
  await status.selectOption('read')
  await expect(dialog.getByLabel('Data de conclusão')).toBeVisible()
  await dialog.getByLabel('Sei apenas o mês e o ano').check()
  await expect(dialog.getByLabel('Mês de conclusão')).toBeVisible()
  await dialog.getByLabel('Minha resenha').fill('O texto continua na mesma ficha.')
  await status.selectOption('reading')
  await expect(history).toHaveCount(0)
  await expect(dialog.getByLabel('Mês de conclusão')).toHaveCount(0)
  await expect(dialog.getByLabel('Data de conclusão')).toHaveCount(0)
  await status.selectOption('read')
  await expect(dialog.getByLabel('Data de conclusão')).toHaveValue(/\d{4}-\d{2}-\d{2}/)
  await status.selectOption('reading')
  await expect(history).toHaveCount(0)
  await expect(current).toHaveValue('42')
  await expect(total).toHaveValue('210')
  await dialog.getByRole('button', { name: 'Salvar ficha' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText(/5 livros na estante · 2 livros lidos/)).toBeVisible()

  await page.reload()
  await register.click()
  await expect(status).toHaveValue('reading')
  await expect(history).toHaveCount(0)
  await expect(dialog.getByLabel('Minha resenha')).toHaveValue('O texto continua na mesma ficha.')
  await status.selectOption('read')
  await dialog.getByRole('button', { name: 'Salvar ficha' }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: /^Abrir O atlas das marés/ }).click()
  await expect(status).toHaveValue('read')
  await dialog.getByRole('button', { name: 'Iniciar releitura' }).click()
  await expect(status).toHaveValue('rereading')
  await expect(history.locator('option')).toHaveCount(2)
  await expect(current).toHaveValue('')
  await history.selectOption({ index: 0 })
  await expect(current).toHaveValue('42')
})
