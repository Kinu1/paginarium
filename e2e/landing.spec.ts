import { expect, test } from '@playwright/test'
import { conferirLuasDeObservatorio } from './helpers/lua'

for (const width of [320, 390, 480, 768, 1440]) {
  test(`apresenta o Paginarium sem conta em ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const apiRequests: string[] = []
    page.on('request', request => {
      if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url())
    })
    await page.goto('/')
    await expect(page).toHaveTitle('Paginarium · Seu diário de leitura')
    await expect(page.getByRole('heading', { name: 'Um lugar tranquilo para ler e lembrar.' })).toBeVisible()
    await expect(page.locator('.lp-header img')).toHaveAttribute('src', '/marca/paginarium.svg')
    await expect(page.getByRole('meter')).toHaveAttribute('aria-valuenow', '20')
    const cover = page.locator('.lp-preview-cover')
    await expect(cover).toBeVisible()
    await expect.poll(() => cover.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
    if (width === 1440) {
      await expect(page.getByRole('list', { name: 'Dias de exemplo no calendário' }).locator('.lp-week-read')).toHaveCount(4)
      await conferirLuasDeObservatorio(page.getByRole('img', { name: '4,5 de 5 luas' }), 50)
    } else if (width <= 560) {
      await expect(page.locator('.lp-preview-details')).toBeHidden()
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await expect(page.getByRole('heading', { name: 'O essencial para o seu diário' })).toBeVisible()
    const header = page.getByRole('banner')
    await expect(header.getByRole('link')).toHaveCount(3)
    await expect(header.getByRole('link', { name: 'Entrar', exact: true })).toBeVisible()
    await expect(header.getByRole('link', { name: 'Criar conta', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Ritmo e calendário' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'O livro acaba. O que ele deixou fica.' })).toBeVisible()
    expect(apiRequests).toEqual([])
    await expect(page.getByRole('link', { name: 'Começar meu diário' })).toHaveAttribute('href', '/app?conta=criar')
    await expect(page.getByRole('link', { name: 'Explorar demonstração' })).toHaveAttribute('href', '/app?modo=demo')
  })
}

test('vai da apresentação para a estante e volta pelo atalho', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({ json: { user: null } }))
  await page.goto('/')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Ir para o conteúdo' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  await page.getByRole('link', { name: 'Explorar demonstração' }).click()
  await expect(page).toHaveURL(/\/app\/?\?modo=demo$/)
  await expect(page.getByRole('heading', { name: 'Minha estante' })).toBeVisible()
  await page.getByRole('link', { name: 'Conheça o Paginarium' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('abre o cadastro e o login pelos atalhos da apresentação', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({ json: { user: null } }))
  await page.goto('/')
  await page.getByRole('link', { name: 'Criar conta', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Crie sua estante' })).toBeVisible()
  await expect(page).toHaveURL(/\/app\/?$/)
  await expect(dialog.locator('input[autocomplete="new-password"]').first()).toBeVisible()
  await page.goto('/')
  await page.getByRole('link', { name: 'Entrar', exact: true }).click()
  await expect(dialog.getByRole('heading', { name: 'Entre no Paginarium' })).toBeVisible()
  await expect(page).toHaveURL(/\/app\/?$/)
})

test('a demonstração não consulta a sessão e permite abrir o login', async ({ page }) => {
  let sessionCalls = 0
  await page.route('**/api/auth/session', route => {
    sessionCalls++
    return route.fulfill({ json: { user: null } })
  })
  await page.goto('/')
  await page.getByRole('link', { name: 'Explorar demonstração' }).click()
  await expect(page.getByRole('heading', { name: 'Minha estante' })).toBeVisible()
  expect(sessionCalls).toBe(0)
  await page.getByRole('button', { name: 'Entrar na minha conta', exact: true }).first().click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Entre no Paginarium' })).toBeVisible()
  expect(sessionCalls).toBeGreaterThan(0)
})

for (const path of ['/sobre', '/sobre/', '/?utm_source=teste']) {
  test(`preserva a apresentação pública em ${path}`, async ({ page }) => {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: 'Um lugar tranquilo para ler e lembrar.' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Explorar demonstração' })).toHaveAttribute('href', '/app?modo=demo')
  })
}

test('preserva links de acesso e demonstração do endereço antigo', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({ json: { user: null } }))
  await page.goto('/?conta=entrar')
  await expect(page.getByRole('dialog', { name: 'Entre no Paginarium' })).toBeVisible()
  await expect(page).toHaveURL(/\/app\/?$/)
  await page.goto('/?auth=google-error')
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Não foi possível entrar com Google')
  await expect(page).toHaveURL(/\/app\/?$/)
  await page.goto('/?modo=demo')
  await expect(page.getByRole('heading', { name: 'Minha estante' })).toBeVisible()
  await expect(page).toHaveURL(/\/app\/?\?modo=demo$/)
})

test('o endereço de ação de e-mail com barra final continua independente da apresentação', async ({ page }) => {
  await page.goto('/conta/acao/?mode=resetPassword&oobCode=ficticio')
  await expect(page.getByRole('heading', { name: 'Redefina sua senha' })).toBeVisible()
  await expect(page).toHaveURL(/\/conta\/acao\/$/)
  await expect(page.getByRole('link', { name: 'Voltar ao Paginarium' })).toHaveAttribute('href', '/app')
})
