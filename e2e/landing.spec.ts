import { expect, test, type Page } from '@playwright/test'
import { conferirLuasDeObservatorio } from './helpers/lua'

async function conferirFundoPublico(page: Page) {
  // O diálogo torna o fundo inacessível aos leitores de tela, mas ele continua visível.
  await expect(page.locator('#landing-title')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Minha estante', includeHidden: true })).toHaveCount(0)
  expect(new URL(page.url()).pathname).toBe('/')
}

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
    await expect(page.getByRole('link', { name: 'Começar meu diário' })).toHaveAttribute('href', '/?conta=criar')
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

for (const width of [390, 1440]) {
  test(`mantém a apresentação ao entrar, criar conta, recuperar a senha ou cancelar em ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.route('**/api/auth/session', route => route.fulfill({ json: { user: null } }))
    await page.route('**/api/auth/login', route => route.fulfill({ status: 401, json: { message: 'E-mail ou senha incorretos.' } }))
    const entradasNoApp: string[] = []
    page.on('request', request => {
      const url = new URL(request.url())
      if ((request.isNavigationRequest() && /^\/app\/?$/.test(url.pathname)) ||
        (url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/auth/'))) entradasNoApp.push(url.pathname)
    })
    await page.goto('/')
    const dialog = page.getByRole('dialog')
    const login = page.getByRole('link', { name: 'Entrar', exact: true })
    await login.click()
    await expect(dialog).toHaveAccessibleName('Entre no Paginarium')
    await conferirFundoPublico(page)
    await dialog.getByLabel('E-mail', { exact: true }).fill('leitor@example.test')
    await dialog.getByLabel('Senha', { exact: true }).fill('senha-de-teste')
    await dialog.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(dialog.getByRole('alert')).toContainText('E-mail ou senha incorretos.')
    await conferirFundoPublico(page)
    await dialog.getByRole('button', { name: 'Esqueci minha senha' }).click()
    await expect(dialog).toHaveAccessibleName('Recupere sua senha')
    await conferirFundoPublico(page)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(login).toBeFocused()
    const cadastro = page.getByRole('link', { name: 'Criar conta', exact: true })
    await cadastro.click()
    await expect(dialog).toHaveAccessibleName('Crie sua estante')
    await expect(dialog.getByLabel('Confirmar senha')).toBeVisible()
    await conferirFundoPublico(page)
    await dialog.getByRole('button', { name: 'Voltar para entrar' }).click()
    await expect(dialog).toHaveAccessibleName('Entre no Paginarium')
    await dialog.getByRole('button', { name: 'Fechar' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(cadastro).toBeFocused()
    await conferirFundoPublico(page)
    expect(entradasNoApp).toEqual([])
  })
}

test('voltar e avançar preservam a apresentação e o acesso em links compartilhados', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({ json: { user: null } }))
  await page.goto('/?utm_source=clube#diario')
  const atalho = page.getByRole('link', { name: 'Já tenho conta' })
  await atalho.click()
  const dialog = page.getByRole('dialog', { name: 'Entre no Paginarium' })
  await expect(dialog).toBeVisible()
  await page.goBack()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL('/?utm_source=clube#diario')
  await expect(atalho).toBeFocused()
  await page.goForward()
  await expect(dialog).toBeVisible()
  await conferirFundoPublico(page)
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
  await conferirFundoPublico(page)
  expect(sessionCalls).toBeGreaterThan(0)
})

for (const path of ['/sobre', '/sobre/', '/?utm_source=teste']) {
  test(`preserva a apresentação pública em ${path}`, async ({ page }) => {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: 'Um lugar tranquilo para ler e lembrar.' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Explorar demonstração' })).toHaveAttribute('href', '/app?modo=demo')
  })
}

test('abre os antigos links de autenticação sobre a apresentação e mantém a demonstração separada', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({ json: { user: null } }))
  await page.goto('/?conta=entrar')
  await expect(page.getByRole('dialog', { name: 'Entre no Paginarium' })).toBeVisible()
  await conferirFundoPublico(page)
  for (const path of ['/?auth=google-error', '/app?auth=google-error']) {
    await page.goto(path)
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Não foi possível entrar com Google')
    await conferirFundoPublico(page)
  }
  await page.goto('/app?conta=criar')
  await expect(page.getByRole('dialog', { name: 'Crie sua estante' })).toBeVisible()
  await conferirFundoPublico(page)
  await page.goto('/?modo=demo')
  await expect(page.getByRole('heading', { name: 'Minha estante' })).toBeVisible()
  await expect(page).toHaveURL(/\/app\/?\?modo=demo$/)
})

test('o endereço de ação de e-mail com barra final continua independente da apresentação', async ({ page }) => {
  await page.goto('/conta/acao/?mode=resetPassword&oobCode=ficticio')
  await expect(page.getByRole('heading', { name: 'Redefina sua senha' })).toBeVisible()
  await expect(page).toHaveURL(/\/conta\/acao\/$/)
  await expect(page.getByRole('link', { name: 'Voltar ao Paginarium' })).toHaveAttribute('href', '/?conta=entrar')
})
