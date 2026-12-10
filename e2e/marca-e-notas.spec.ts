import { expect, test } from '@playwright/test'

for (const width of [390, 1440]) {
  test(`mostra a mesma marca no cabeçalho e na aba em ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/')

    const icon = page.locator('link[rel="icon"]')
    const url = await icon.getAttribute('href')
    expect(url).toBe('/marca/paginarium.svg')
    const brand = page.locator(width === 390 ? '.mobile-brand img' : '.wordmark img')
    await expect(brand).toBeVisible()
    await expect(brand).toHaveAttribute('src', url!)
    await expect.poll(() => brand.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
    const image = await page.request.get(url!)
    expect(image.ok()).toBeTruthy()
    expect(image.headers()['content-type']).toContain('image/svg+xml')
  })
}

test('exibe a lua cheia na ficha, nos favoritos e no histórico', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-09T15:00:00Z'))
  await page.goto('/')
  await page.getByRole('button', { name: /^Abrir A casa das peônias/ }).click()
  const sheet = page.getByRole('dialog')
  const rating = sheet.getByRole('slider', { name: 'Avaliação em luas' })
  await expect(rating).toHaveAttribute('aria-valuetext', '4,5 de 5 luas')
  await sheet.getByRole('button', { name: 'Aumentar um quarto de lua' }).click()
  await expect(rating).toHaveAttribute('aria-valuetext', '4,75 de 5 luas')
  await expect(sheet.locator('.jr-luna').last().locator('svg').last()).toHaveCSS('clip-path', 'inset(0px 25% 0px 0px)')
  await expect(sheet.locator('.jr-luna circle')).toHaveCount(10)
  await sheet.getByRole('button', { name: 'Salvar ficha' }).click()

  const sidebar = page.getByRole('complementary')
  await sidebar.getByRole('button', { name: 'Favoritos', exact: true }).click()
  const favorite = page.getByRole('button', { name: /^Abrir A casa das peônias.*4,75 de 5 luas/ })
  await expect(favorite.locator('.jr-luna')).toHaveCount(5)
  await expect(favorite.locator('.jr-luna').last().locator('svg').last()).toHaveCSS('clip-path', 'inset(0px 25% 0px 0px)')

  await sidebar.getByRole('button', { name: 'Livros lidos', exact: true }).click()
  const finished = page.getByRole('button', { name: /A casa das peônias/ })
  await expect(finished.getByLabel('4,75 de 5 luas')).toBeVisible()
  await expect(finished.locator('.jr-luna circle')).toHaveCount(10)
  await finished.click()
  await sheet.getByRole('button', { name: 'Limpar nota' }).click()
  await expect(rating).toHaveAttribute('aria-valuetext', 'Sem nota')
  await sheet.getByRole('button', { name: 'Dar nota zero' }).click()
  await expect(rating).toHaveAttribute('aria-valuetext', '0 de 5 luas')
  await rating.press('End')
  await expect(rating).toHaveAttribute('aria-valuetext', '5 de 5 luas')
})
