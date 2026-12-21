import { abrirDesafiosDemo, vincularLivro } from './helpers/desafios'
import { expect, test } from '@playwright/test'

for (const width of [390, 1440]) {
  test.describe(`Coleções em ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } })

    test('reencontra o livro na lista de outro ano', async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-09-15T12:00:00Z'))
      await page.goto('/app')
      await page.getByRole('button', { name: /^Abrir O atlas das marés/ }).click()
      const ficha = page.getByRole('dialog')
      await ficha.getByLabel('Lista anual').fill('2024')
      await ficha.getByRole('button', { name: 'Incluir', exact: true }).click()
      await ficha.getByRole('button', { name: 'Salvar ficha' }).click()
      await expect(ficha).toHaveCount(0)
      await page.reload()
      if (width === 390) {
        await page.getByLabel('Coleção', { exact: true }).selectOption('planned')
      } else {
        await page.getByRole('button', { name: 'Lista do ano' }).click()
      }
      const year = page.getByLabel('Ano da lista de leitura')
      await expect(year).toHaveValue('2026')
      await year.selectOption('2024')
      const shelf = page.getByRole('region', { name: 'Livros planejados' })
      await expect(shelf.getByRole('button', { name: /^Abrir / })).toHaveCount(1)
      await expect(shelf.getByRole('button', { name: /^Abrir O atlas das marés/ })).toBeVisible()
      await year.selectOption('2026')
      await expect(shelf.getByRole('button', { name: /^Abrir / })).toHaveCount(5)
    })

    test('mostra as capas no arco-íris e na votação do favorito do ano', async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-09-15T12:00:00Z'))
      await abrirDesafiosDemo(page)
      await page.getByRole('button', { name: 'Arco-íris', exact: true }).click()
      await vincularLivro(page, page.getByRole('button', { name: /^Capa em azul claro:/i }), 'O atlas das marés')
      const covers = page.getByRole('button', { name: /^Capa em (amarelo|laranja|vermelho|verde|azul claro|azul escuro|roxo):/i })
      await expect(covers).toHaveCount(7)
      const palette = ['Amarelo', 'Laranja', 'Vermelho', 'Verde', 'Azul claro', 'Azul escuro', 'Roxo']
      const boxes = await covers.evaluateAll(nodes => nodes.map(n => {
        const { x, y, width } = n.getBoundingClientRect()
        return { name: n.getAttribute('aria-label'), x: x + width / 2, y }
      }))
      for (const [i, color] of palette.entries()) expect(boxes[i].name).toMatch(new RegExp('^Capa em ' + color + ':', 'i'))
      expect(boxes[0].y).toBeCloseTo(boxes[1].y, 0)
      expect(boxes[1].y).toBeCloseTo(boxes[2].y, 0)
      expect(boxes[3].y).toBeGreaterThan(boxes[0].y)
      expect(boxes[3].y).toBeCloseTo(boxes[4].y, 0)
      expect(boxes[4].y).toBeCloseTo(boxes[5].y, 0)
      expect(boxes[6].y).toBeGreaterThan(boxes[3].y)
      expect(boxes[6].x).toBeCloseTo(boxes[1].x, 0)
      const slot = page.getByRole('button', { name: /Capa em azul claro:.*O atlas das marés/i })
      await expect(slot.locator('img')).toHaveAttribute('src', '/capas/atlas.jpg')
      await expect(slot).toBeFocused()
      await page.getByRole('navigation', { name: 'Desafios anuais' }).getByRole('button', { name: 'Favoritos' }).click()
      await page.getByLabel(/^agosto/i).selectOption({ label: 'O lado azul da montanha' })
      await page.getByLabel(/^setembro/i).selectOption({ label: 'A casa das peônias' })
      const candidate = page.getByRole('button', { name: 'A casa das peônias', exact: true })
      await expect(candidate.locator('img')).toHaveAttribute('src', '/capas/peonias.jpg')
      await expect(page.getByRole('button', { name: 'O lado azul da montanha', exact: true }).locator('img')).toBeVisible()
      await candidate.press('Space')
      await expect(candidate).toHaveAttribute('aria-pressed', 'true')
      const winner = page.getByRole('status').filter({ hasText: 'A casa das peônias' })
      await expect(winner.locator('img')).toHaveAttribute('src', '/capas/peonias.jpg')
    })

    test('troca o ano sem sair da categoria e explica que o A a Z é livre', async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-09-15T12:00:00Z'))
      await abrirDesafiosDemo(page)
      const rainbow = page.getByRole('button', { name: 'Arco-íris', exact: true })
      const year = page.getByLabel('Diário de')
      await rainbow.click()
      await vincularLivro(page, page.getByRole('button', { name: /^Capa em azul claro:/i }), 'O atlas das marés')
      await expect(page.getByRole('button', { name: /Capa em azul claro:.*O atlas das marés/i })).toBeVisible()
      await year.selectOption('2025')
      await expect(rainbow).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByRole('heading', { name: 'Arco-íris de capas' })).toBeVisible()
      await expect(page.getByRole('button', { name: /^Capa em azul claro: Escolher livro/i })).toBeVisible()
      await year.selectOption('2026')
      await expect(page.getByRole('button', { name: /Capa em azul claro:.*O atlas das marés/i })).toBeVisible()

      await page.getByRole('button', { name: 'De A a Z', exact: true }).click()
      await expect(page.getByText(/Use a primeira letra do título como guia.*A escolha do livro é livre/)).toBeVisible()
      await vincularLivro(page, page.getByRole('button', { name: /^Letra Z:/ }), 'O atlas das marés')
      await expect(page.getByRole('button', { name: /Z.*O atlas das marés/ })).toBeVisible()
    })
  })
}
