import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-15T12:00:00Z'))
  await page.route('**/api/auth/session', route => route.fulfill({ json: { user: null } }))
})

test('encontra livros por título, autoria e tag sem acentos', async ({ page }) => {
  await page.goto('/app')
  const shelf = page.getByRole('region', { name: 'Meus livros' })
  const search = shelf.getByRole('searchbox')
  for (const term of ['  MARES  ', 'marés', 'valenca', 'ficcao', 'FICÇÃO']) {
    await search.fill(term)
    await expect(shelf.getByRole('button', { name: /^Abrir / })).toHaveCount(1)
    await expect(shelf.getByRole('button', { name: /^Abrir O atlas das marés/ })).toBeVisible()
    await expect(shelf.getByText('1 de 5 livros')).toBeVisible()
  }
})

test('mantém o título, o total e a coleção ao navegar, recarregar e voltar', async ({ page }) => {
  await page.goto('/app?origem=demo')
  const header = page.locator('.page-header')
  const collections = page.getByRole('complementary')
  await page.getByRole('button', { name: /Meus favoritos 1/ }).click()
  await expect(header.getByRole('heading', { name: 'Favoritos', exact: true })).toBeFocused()
  await expect(header.getByText('1 livro na coleção')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Meus favoritos' }).getByRole('button', { name: /^Abrir / })).toHaveCount(1)
  await expect(page).toHaveURL(/\?origem=demo&colecao=favoritos$/)
  await expect(page).toHaveTitle('Favoritos · Paginarium')
  await page.reload()
  await expect(header.getByRole('heading', { name: 'Favoritos', exact: true })).toBeVisible()
  await expect(collections.getByRole('button', { name: 'Favoritos', exact: true })).toHaveAttribute('aria-pressed', 'true')

  await collections.getByRole('button', { name: 'Lista do ano', exact: true }).click()
  await expect(header.getByRole('heading', { name: 'Lista do ano' })).toBeFocused()
  await expect(header.getByText('5 livros na coleção')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Livros planejados' }).getByRole('button', { name: /^Abrir / })).toHaveCount(5)
  await expect(page).toHaveURL(/\?origem=demo&colecao=lista-do-ano$/)

  await page.goBack()
  await expect(header.getByRole('heading', { name: 'Favoritos', exact: true })).toBeFocused()
  await expect(header.getByText('1 livro na coleção')).toBeVisible()
  await page.goBack()
  await expect(header.getByRole('heading', { name: 'Minha estante' })).toBeFocused()
  await expect(header.getByText('5 livros na estante · 2 livros lidos')).toBeVisible()
  await page.goForward()
  await expect(header.getByRole('heading', { name: 'Favoritos', exact: true })).toBeFocused()
})

test('a lista de outro ano abre com o total correspondente', async ({ page }) => {
  await page.goto('/?colecao=lista-do-ano&ano=2024')
  await expect(page).toHaveURL(/\/app\/?\?colecao=lista-do-ano&ano=2024$/)
  const year = page.getByLabel('Ano da lista de leitura')
  const header = page.locator('.page-header')
  await expect(year).toHaveValue('2024')
  await expect(header.getByText('0 livros na coleção')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sua lista do ano está vazia' })).toBeVisible()
  await year.selectOption('2026')
  await expect(header.getByText('5 livros na coleção')).toBeVisible()
  await expect(page).toHaveURL(/\?colecao=lista-do-ano$/)
  await page.reload()
  await expect(year).toHaveValue('2026')
  await expect(header.getByText('5 livros na coleção')).toBeVisible()
})

for (const width of [320, 390]) {
  test('atalho para os livros funciona com teclado em ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 667 })
    await page.goto('/app')
    const jump = page.getByRole('button', { name: 'Ver meus livros' })
    await expect(jump).toBeInViewport()
    await jump.press('Enter')
    const heading = page.getByRole('heading', { name: 'Meus livros', exact: true })
    await expect(heading).toBeFocused()
    await expect(heading).toBeInViewport()
    await expect(page).toHaveURL(/\/app\/?$/)
    await page.getByLabel('Coleção', { exact: true }).selectOption('favorites')
    await expect(page.getByRole('heading', { name: 'Favoritos', exact: true, level: 1 })).toBeFocused()
    await expect(jump).toHaveCount(0)
  })
}
