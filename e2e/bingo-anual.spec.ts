import { expect, test } from '@playwright/test'
import { api, entrar, leitor } from './helpers/leitor'
import type { YearState } from '../shared/contracts'

test('edita um bingo antigo na demonstração pelo celular e conserva a casa marcada', async ({ page }) => {
  const year = new Date().getFullYear()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/app')
  await page.evaluate((target) => {
    localStorage.setItem('paginarium:demo:v1:year:' + target, JSON.stringify({
      revision: 1, squares: { '24': '*' }, letters: {}, colors: {}, monthly: {}, rounds: {},
    }))
  }, year)
  const open = async () => page.getByRole('button', { name: 'Desafios', exact: true }).click()
  await open()
  await page.getByRole('button', { name: 'Editar textos' }).click()
  const editor = page.getByRole('dialog')
  const last = editor.getByLabel('Casa 25', { exact: true })
  await last.fill('Leitura em voz alta')
  await editor.getByRole('button', { name: 'Salvar textos' }).click()
  const cell = page.getByRole('button', { name: 'Leitura em voz alta Concluído' })
  await expect(cell).toBeVisible()
  await page.reload()
  await open()
  await expect(cell).toBeVisible()
  await page.getByRole('button', { name: 'Editar textos' }).click()
  await last.fill('Escolhido pela capa')
  await editor.getByRole('button', { name: 'Salvar textos' }).click()
  await expect(page.getByRole('button', { name: 'Escolhido pela capa Concluído' })).toBeVisible()
})

test('confirma o descarte de textos não salvos pelo teclado e por Cancelar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/app')
  await page.getByRole('button', { name: 'Desafios', exact: true }).click()
  const edit = page.getByRole('button', { name: 'Editar textos' })
  const dialog = page.getByRole('dialog')
  const field = dialog.getByLabel('Casa 1', { exact: true })
  const confirm = dialog.getByRole('heading', { name: 'Descartar alterações?' })
  const keep = dialog.getByRole('button', { name: 'Continuar editando' })
  const cancel = dialog.getByRole('button', { name: 'Cancelar' })

  await edit.click()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(edit).toBeFocused()
  await edit.click()
  const original = await field.inputValue()
  await field.fill('Leitura escolhida para março')
  await field.press('Escape')
  await expect(confirm).toBeVisible()
  await expect(keep).toBeFocused()
  await keep.press('Escape')
  await expect(field).toHaveValue('Leitura escolhida para março')
  await expect(field).toBeFocused()

  await cancel.click()
  await expect(confirm).toBeVisible()
  await keep.click()
  await expect(field).toHaveValue('Leitura escolhida para março')
  await expect(cancel).toBeFocused()
  await cancel.click()
  await dialog.getByRole('button', { name: 'Descartar alterações' }).click()
  await expect(dialog).toBeHidden()
  await expect(edit).toBeFocused()
  await edit.click()
  await expect(field).toHaveValue(original)
  await expect(dialog.getByRole('button', { name: 'Salvar textos' })).toBeDisabled()
})

test('reaplica só os textos editados e preserva vínculos, anos, contas e clientes antigos', async ({ page, request }) => {
  const year = new Date().getFullYear()
  const first = await leitor(request)
  const other = await leitor(request)
  const read = async (target: number, user = first): Promise<YearState> => {
    const result = await request.get(api + '/years/' + target, { headers: user.headers })
    expect(result.ok()).toBeTruthy()
    return result.json()
  }
  const write = async (target: number, data: unknown, user = first) =>
    request.put(api + '/years/' + target, { data, headers: user.headers })
  const book = await request.post(api + '/books', {
    data: { title: 'Mar de julho', author: 'Lia' }, headers: first.headers,
  })
  expect(book.ok()).toBeTruthy()
  const { id } = await book.json()
  const empty = await read(year)
  expect((await write(year, { ...empty, squares: { 0: id } })).ok()).toBeTruthy()
  expect((await write(year - 1, { ...empty, squareLabels: { 0: 'Ano anterior' } })).ok()).toBeTruthy()
  expect((await write(year, { ...empty, squareLabels: { 0: 'Outra estante' } }, other)).ok()).toBeTruthy()

  await entrar(page, first)
  await page.getByRole('button', { name: 'Desafios', exact: true }).click()
  await expect(page.getByRole('button', { name: /Autoria brasileira.*Mar de julho/ })).toBeVisible()
  const edit = page.getByRole('button', { name: 'Editar textos' })
  await edit.click()
  const dialog = page.getByRole('dialog', { name: 'Textos do bingo de ' + year })
  await expect(dialog.getByRole('textbox')).toHaveCount(24)
  await expect(dialog.getByLabel('Casa 13', { exact: true })).toHaveCount(0)
  const firstCell = dialog.getByLabel('Casa 1', { exact: true })
  await firstCell.fill('Contos de família')
  await dialog.getByLabel('Casa 25', { exact: true }).fill('Capa ilustrada')

  const current = await read(year)
  expect((await write(year, {
    ...current, squareLabels: { 0: 'Contos do Brasil', 1: 'Autoria indígena' },
    squares: { ...current.squares, 3: '*' }, letters: { M: id },
  })).ok()).toBeTruthy()
  await dialog.getByRole('button', { name: 'Salvar textos' }).click()
  await expect(dialog.getByRole('heading', { name: 'O bingo mudou em outra janela' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Ver versão atual' }).click()
  await expect(dialog.getByText('Atual: Contos do Brasil')).toBeVisible()
  await expect(dialog.getByText('Sua edição: Contos de família')).toBeVisible()
  await dialog.getByRole('button', { name: 'Reaplicar minhas alterações' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(edit).toBeFocused()
  await expect(page.getByRole('button', { name: /Contos de família.*Mar de julho/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Autoria indígena', exact: true })).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Progresso do desafio' })).toHaveAttribute('value', '2')
  const saved = await read(year)
  expect(saved.squareLabels).toEqual({ 0: 'Contos de família', 1: 'Autoria indígena', 24: 'Capa ilustrada' })
  expect(saved.squares).toEqual({ 0: id, 3: '*' })
  expect(saved.letters).toEqual({ M: id })
  const { squareLabels, ...legacy } = saved
  expect((await write(year, { ...legacy, colors: { Azul: id } })).ok()).toBeTruthy()
  expect((await read(year)).squareLabels).toEqual(squareLabels)
  expect((await read(year - 1)).squareLabels).toEqual({ 0: 'Ano anterior' })
  expect((await read(year, other)).squareLabels).toEqual({ 0: 'Outra estante' })

  await page.getByLabel('Diário de').selectOption(String(year - 1))
  await expect(page.getByRole('button', { name: 'Ano anterior', exact: true })).toBeVisible()
  await page.getByLabel('Diário de').selectOption(String(year))
  await expect(page.getByRole('button', { name: /Contos de família.*Mar de julho/ })).toBeVisible()
})
