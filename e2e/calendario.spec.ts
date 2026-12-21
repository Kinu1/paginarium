import { abrirDesafiosDemo, vincularLivro } from './helpers/desafios'
import { expect, test } from '@playwright/test'

for (const width of [390, 1440]) {
  test.describe(`Diário em ${width}px`, () => {
    test.use({ viewport: { width, height: 844 } })
    test('separa as conclusões dos dias e conserva os filtros das duas telas', async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-09-15T12:00:00Z'))
      await page.goto('/app')
      const nav = page.getByRole('navigation', {name: width === 390 ? 'Navegação no celular' : 'Navegação principal'})
      const lidos = nav.getByRole('button', { name: width === 390 ? 'Lidos' : 'Livros lidos', exact: true })
      const calendario = nav.getByRole('button', { name: width === 390 ? 'Calendário' : 'Dias de leitura', exact: true })
      await lidos.click()
      await page.getByLabel('Formato', { exact: true }).selectOption('audio')
      await calendario.click()
      await expect(page.getByLabel('Formato', { exact: true })).toHaveValue('')
      const date = page.getByRole('button', { name: '1 de setembro de 2026, com atividade' })
      await expect(date).toHaveText('1')
      await date.click()
      await expect(page.getByLabel('Mês', { exact: true })).toHaveValue('09')
      await expect(page.getByRole('heading', { name: '1 de setembro de 2026' })).toBeVisible()
      await expect(page.getByRole('button', { name: /O atlas das marés/ })).toBeVisible()
      await expect(page.getByRole('button', { name: /A casa das peônias/ })).toBeVisible()
      await lidos.click()
      await expect(page.getByLabel('Formato', { exact: true })).toHaveValue('audio')
      await expect(page.getByLabel('Mês', { exact: true })).toHaveValue('')
      await calendario.click()
      await expect(page.getByLabel('Mês', { exact: true })).toHaveValue('09')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      await page.getByLabel('Formato', { exact: true }).selectOption('ebook')
      await date.click()
      await page.getByRole('button', { name: /A casa das peônias/ }).click()
      const ficha = page.getByRole('dialog')
      await ficha.getByRole('button', { name: 'Registrar dias de leitura', exact: true }).click()
      await ficha.getByRole('button', { name: '1 de setembro de 2026', exact: true }).click()
      await ficha.getByRole('button', { name: 'Salvar ficha' }).click()
      await expect(page.getByRole('heading', { name: 'Sem atividade neste mês' })).toBeVisible()
    })
    test('mostra o centro livre, as capas vinculadas e a lista do A ao Z', async ({ page }) => {
      await abrirDesafiosDemo(page)
      const first = page.getByRole('button', { name: /^Casa 1, / })
      const views = page.getByRole('group', { name: 'Visualização do bingo' })
      const cartela = views.getByRole('button', { name: 'Cartela' })
      await expect(views.getByRole('button', { name: width === 390 ? 'Lista' : 'Cartela' })).toHaveAttribute('aria-pressed', 'true')
      await cartela.click()
      const center = page.getByRole('img', { name: /casa livre/i })
      await expect(center).toBeVisible()
      await expect(page.getByRole('button', { name: /^Casa 13,/ })).toHaveCount(0)
      const cells = page.getByRole('button', { name: /^Casa [0-9]+,/ })
      await expect(cells).toHaveCount(24)
      const board = cells.or(center)
      await expect(board).toHaveCount(25)
      await expect(board.nth(12)).toHaveAccessibleName(/casa livre/i)
      const points = await board.evaluateAll(nodes => nodes.map(node => {
        const { left, top } = node.getBoundingClientRect()
        return { left, top }
      }))
      for (let i = 0; i < points.length; i++) {
        const col = i % 5, rowStart = i - col
        expect(points[i].top).toBeCloseTo(points[rowStart].top, 0)
        expect(points[i].left).toBeCloseTo(points[col].left, 0)
        if (col > 0) expect(points[i].left).toBeGreaterThan(points[i - 1].left)
        if (i >= 5) expect(points[i].top).toBeGreaterThan(points[i - 5].top)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      await expect(first).toHaveAccessibleName(/autor\(a\) brasileiro\(a\)/i)
      await expect(cells.nth(1)).toHaveAccessibleName(/500\+ páginas/i)
      await expect(cells.last()).toHaveAccessibleName(/ler um livro pela capa/i)
      await vincularLivro(page, first, 'O atlas das marés')
      await expect(first.locator('img')).toHaveAttribute('src', '/capas/atlas.jpg')

      await page.getByRole('button', { name: 'De A a Z', exact: true }).click()
      const letters = page.getByRole('button', { name: /^Letra [A-Z]:/ })
      await expect(letters).toHaveCount(26)
      const rows = await letters.evaluateAll(nodes => nodes.map(node => ({
        name: node.getAttribute('aria-label'),
        y: node.getBoundingClientRect().top,
      })))
      for (const [i, letter] of [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].entries()) {
        expect(rows[i].name).toMatch(new RegExp('^Letra ' + letter + ':'))
        if (i > 0) expect(rows[i].y).toBeGreaterThan(rows[i - 1].y)
      }
      const a = letters.first()
      await vincularLivro(page, a, 'O atlas das marés')
      await expect(a).toHaveAccessibleName(/O atlas das marés/)
      await expect(a.locator('img')).toHaveAttribute('src', '/capas/atlas.jpg')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    })
  })
}
