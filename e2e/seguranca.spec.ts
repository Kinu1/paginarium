import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { api, emailCodes, entrar, formHeaders, leitor, sessionHeaders, web } from './helpers/leitor'

test('a recuperação troca a senha e revoga as sessões antigas', async ({ page, request }) => {
  const user = await leitor(request)
  expect(user.cookie).toMatch(/; HttpOnly/i)
  expect(user.cookie).toMatch(/; SameSite=Lax/i)
  const secondSession = await sessionHeaders(user.email, user.password)
  await entrar(page, user)
  expect(await page.evaluate(() => document.cookie.includes('paginarium-session'))).toBe(false)

  const recovery = await request.post(api + '/auth/recovery', {
    headers: formHeaders, data: { email: user.email },
  })
  const noAccount = await request.post(api + '/auth/recovery', {
    headers: formHeaders, data: { email: randomUUID() + '@example.test' },
  })
  expect(recovery.status()).toBe(204)
  expect(noAccount.status()).toBe(recovery.status())
  expect(await noAccount.text()).toBe(await recovery.text())

  const [code] = await emailCodes(request, user.email, 'PASSWORD_RESET')
  expect(code).toBeTruthy()
  await page.goto('/conta/acao?mode=resetPassword&oobCode=' + encodeURIComponent(code))
  await expect(page).toHaveURL(/\/conta\/acao$/)
  const password = randomUUID()
  await page.getByLabel('Nova senha', { exact: true }).fill(password)
  await page.getByLabel('Confirmar nova senha').fill(password)
  await page.getByRole('button', { name: 'Salvar nova senha' }).click()
  await expect(page.getByRole('status')).toContainText('Senha redefinida.')
  expect((await request.get(api + '/books', { headers: user.headers })).status()).toBe(401)
  expect((await request.get(api + '/books', { headers: secondSession.headers })).status()).toBe(401)
  await entrar(page, { email: user.email, password })
  const session = await sessionHeaders(user.email, password)
  const cookieOnly = { Cookie: session.headers.Cookie }
  expect((await request.post(api + '/auth/logout', { headers: cookieOnly })).status()).toBe(403)
  expect((await request.get(api + '/books', { headers: cookieOnly })).status()).toBe(200)
  expect((await request.post(api + '/auth/logout', { headers: session.headers })).status()).toBe(204)
  expect((await request.get(api + '/books', { headers: cookieOnly })).status()).toBe(401)
})

test('aguarda a sessão e impede que uma aba antiga grave na conta recém-aberta', async ({ page, request }) => {
  await page.route('**/api/auth/session', route => route.fulfill({
    status: 503, json: { message: 'Serviço temporariamente indisponível.' },
  }))
  await page.goto('/app')
  await expect(page.getByRole('alert')).toContainText('Serviço temporariamente indisponível.')
  await expect(page.getByRole('button', { name: 'Adicionar livro' })).toHaveCount(0)
  await page.unroute('**/api/auth/session')
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(page.getByRole('heading', { name: 'Minha estante' })).toBeVisible()

  const previous = await leitor(request)
  const current = await leitor(request)
  const denied = await request.post(api + '/books', {
    headers: { ...current.headers, 'X-Paginarium-Account': previous.uid },
    data: { title: 'Caderno de outra sessão', author: 'Autoria de teste' },
  })
  expect(denied.status()).toBe(401)
  const list = await request.get(api + '/books', { headers: current.headers })
  expect(await list.json()).toEqual([])
})

test('exporta só rascunhos da conta verificada e preserva a resenha salva ao importar', async ({
  page, context, request,
}) => {
  const owner = await leitor(request)
  const other = await leitor(request)
  const created = await request.post(api + '/books', {
    headers: owner.headers, data: { title: 'Caderno do endereço anterior', author: 'Autora de teste' },
  })
  expect(created.status()).toBe(201)
  const book = await created.json()
  const readingId = randomUUID()

  const legacyOrigin = 'https://paginarium-kinu1.web.app'
  const source = 'infra/legado/recuperar-rascunhos/'
  await context.route(legacyOrigin + '/recuperar-rascunhos/**', async (route) => {
    const file = new URL(route.request().url()).pathname.split('/').pop() || 'index.html'
    const base = await readFile(source + file, 'utf8')
    await route.fulfill({
      status: 200, contentType: file.endsWith('.mjs') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html',
      body: base.replace('__PAGINARIUM_NEW_ORIGIN__', web),
    })
  })
  const legacyPreview = await context.newPage()
  await legacyPreview.goto(legacyOrigin + '/recuperar-rascunhos/')
  await legacyPreview.evaluate(({ uid, otherUid, bookId, readingId }) => {
    for (const [key, review] of [[uid, 'Texto recuperado do endereço antigo.'], [otherUid, 'Texto de outra conta.']]) {
      localStorage.setItem('paginarium:rascunho:' + encodeURIComponent(key) + ':' + bookId, JSON.stringify({
        base: { id: bookId, readings: [] },
        book: { id: bookId, readings: [{ id: readingId, review }] },
        readingId,
      }))
    }
  }, { uid: owner.uid, otherUid: other.uid, bookId: book.id, readingId })
  await legacyPreview.close()

  await entrar(page, owner)
  await page.getByRole('button', { name: 'Gerenciar conta', exact: true }).click()
  const [popup] = await Promise.all([
    page.waitForEvent('popup'), page.getByRole('button', { name: 'Exportar do endereço anterior' }).click(),
  ])
  await popup.getByRole('button', { name: 'Identificar minha conta' }).click()
  const [download] = await Promise.all([
    popup.waitForEvent('download'), popup.getByRole('button', { name: 'Baixar rascunhos' }).click(),
  ])
  const buffer = await readFile((await download.path())!)
  expect(JSON.parse(buffer.toString())).toEqual({
    version: 1, owner: owner.uid,
    entries: [{ bookId: book.id, readingId, review: 'Texto recuperado do endereço antigo.' }],
  })
  const forbidden = await request.post(api + '/drafts/import', {
    headers: other.headers, data: JSON.parse(buffer.toString()),
  })
  expect(forbidden.status()).toBe(403)

  await page.locator('input[type=file]').setInputFiles({
    name: download.suggestedFilename(), mimeType: 'application/json', buffer,
  })
  await expect(page.getByRole('status')).toContainText('1 importado(s)')
  const persisted = await request.get(api + '/books', { headers: owner.headers })
  expect((await persisted.json()).find((item: { id: string }) => item.id === book.id).readings).toEqual([])
  expect((await request.get(api + '/books/' + book.id + '/draft', { headers: other.headers })).status()).toBe(404)
  await page.getByRole('button', { name: 'Fechar', exact: true }).click()
  await page.getByRole('button', { name: /Abrir Caderno do endereço anterior/ }).click()
  await expect(page.getByLabel('Minha resenha')).toHaveValue('Texto recuperado do endereço antigo.')
})
