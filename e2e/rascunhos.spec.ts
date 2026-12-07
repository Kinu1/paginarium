import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { api, entrar, leitor } from './helpers/leitor'

test('recupera a resenha offline, sincroniza entre aparelhos e reúne os textos antes de salvar', async ({ browser, page, request }) => {
  const user = await leitor(request)
  const other = await leitor(request)
  const added = await request.post(api + '/books', { headers: user.headers, data: { title: 'A lua e o rio', author: 'Autora fictícia' } })
  expect(added.ok()).toBeTruthy()
  const book = await added.json()
  const reading = { id: randomUUID(), format: 'ebook', started: null, currentPage: null, totalPages: null,
    progressPercent: null, days: [], finished: '2026-01', rating: 4.5, favorite: true, review: 'Resenha concluída' }
  const resource = api + '/books/' + book.id
  const saved = await request.put(resource, { headers: user.headers,
    data: { revision: book.revision, status: 'read', tags: [], plannedYears: [], readings: [reading] } })
  expect(saved.ok()).toBeTruthy()
  const official = await saved.json()
  const draftUrl = resource + '/draft'
  const revision = async () => (await (await request.get(draftUrl, { headers: user.headers })).json()).revision
  const second = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR' })
  try {
    await entrar(page, user)
    const firstBook = page.getByRole('button', { name: /Abrir A lua e o rio/ })
    await firstBook.click()
    const editor = page.getByRole('dialog')
    const firstReview = editor.getByLabel('Minha resenha')
    await expect(firstReview).toHaveValue('Resenha concluída')
    await page.context().setOffline(true)
    await firstReview.fill('Trecho escrito sem conexão')
    await editor.getByRole('button', { name: 'Fechar ficha' }).click()
    await expect(editor).toHaveCount(0)
    await firstBook.click()
    await expect(firstReview).toHaveValue('Trecho escrito sem conexão')
    await page.context().setOffline(false)
    await expect.poll(revision).toBe(1)

    const mobile = await second.newPage()
    await entrar(mobile, user)
    await mobile.getByRole('button', { name: /Abrir A lua e o rio/ }).click()
    const secondEditor = mobile.getByRole('dialog')
    const secondReview = secondEditor.getByLabel('Minha resenha')
    await expect(secondReview).toHaveValue('Trecho escrito sem conexão')
    await firstReview.fill('Texto do computador')
    await expect.poll(revision).toBe(2)
    await secondReview.fill('Texto do celular')
    await secondEditor.getByRole('button', { name: 'Reunir as duas versões' }).click()
    await expect(secondReview).toHaveValue('Texto do computador\n\nTexto do celular')
    await expect.poll(revision).toBe(3)
    const [before] = await (await request.get(api + '/books', { headers: user.headers })).json()
    expect(before).toEqual(official)

    expect((await request.get(draftUrl, { headers: other.headers })).status()).toBe(404)
    await secondEditor.getByRole('button', { name: 'Salvar ficha' }).click()
    await expect(secondEditor).toHaveCount(0)
    const [updated] = await (await request.get(api + '/books', { headers: user.headers })).json()
    expect(updated.readings[0]).toEqual({ ...reading, review: 'Texto do computador\n\nTexto do celular' })
    await expect.poll(async () => (await (await request.get(draftUrl, { headers: user.headers })).json()).draft).toBeNull()
  } finally {
    await second.close()
  }
})
