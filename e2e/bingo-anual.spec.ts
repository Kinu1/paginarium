import { abrirDesafiosDemo } from './helpers/desafios'
import { expect, test } from '@playwright/test'
import { api, entrar, leitor } from './helpers/leitor'
import type { YearState } from '../shared/contracts'

test('edita um bingo antigo na demonstração pelo celular e conserva a casa marcada', async ({ page }) => {
  const year = new Date().getFullYear()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/app?modo=demo')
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
  const cell = page.getByRole('button', { name: /Leitura em voz alta.*Concluído/i })
  await expect(cell).toBeVisible()
  await page.reload()
  await open()
  await expect(cell).toBeVisible()
  await page.getByRole('button', { name: 'Editar textos' }).click()
  await last.fill('Escolhido pela capa')
  await editor.getByRole('button', { name: 'Salvar textos' }).click()
  await expect(page.getByRole('button', { name: /Escolhido pela capa.*Concluído/i })).toBeVisible()
})

test('recupera um diário antigo com letras, cores e enunciados personalizados sem alterar os vínculos', async ({ page }) => {
  await abrirDesafiosDemo(page)
  const anoAntigo = new Date().getFullYear() - 6
  const chave = 'paginarium:demo:v1:year:' + anoAntigo
  const anterior = await page.evaluate(key => {
    const livros = JSON.parse(localStorage.getItem('paginarium:demo:v1:books')!) as { id: string }[]
    const dados = {
      revision: 5, squares: { 24: '*' }, squareLabels: { 24: 'Meta guardada' },
      letters: { Z: livros[0].id }, colors: { Azul: livros[1].id, Anil: livros[2].id, Violeta: livros[3].id },
      monthly: {}, rounds: {},
    }
    localStorage.setItem(key, JSON.stringify(dados))
    return dados
  }, chave)
  await page.getByLabel('Diário de').selectOption({ label: 'Outro ano…' })
  await page.getByRole('spinbutton', { name: 'Outro ano' }).fill(String(anoAntigo))
  await page.getByRole('button', { name: 'Abrir ano' }).click()
  await expect(page.getByRole('button', { name: /Casa 25, Meta guardada: Concluído/ })).toBeVisible()
  await page.getByRole('button', { name: 'De A a Z', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Letra Z: O atlas das marés' })).toBeVisible()
  await page.getByRole('button', { name: 'Arco-íris', exact: true }).click()
  for (const item of [
    'Capa em azul claro: A casa das peônias',
    'Capa em azul escuro: O silêncio das garças',
    'Capa em roxo: O lado azul da montanha',
  ]) await expect(page.getByRole('button', { name: item, exact: true })).toBeVisible()
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), chave)).toEqual(anterior)
})

test('confirma o descarte de textos não salvos pelo teclado e por Cancelar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await abrirDesafiosDemo(page)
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

test('concilia duas abas sem perder o vínculo salvo nem confirmar a seleção pendente', async ({ page, context }) => {
  await abrirDesafiosDemo(page)
  const outraAba = await context.newPage()
  await abrirDesafiosDemo(outraAba)
  const primeira = page.getByRole('button', { name: /^Casa 1, / })
  await primeira.click()
  const dialogo = page.getByRole('dialog')
  const filtro = dialogo.getByRole('searchbox', { name: 'Buscar na estante' })
  const escolha = dialogo.getByLabel('Vincular um livro da estante')
  await filtro.fill('mares')
  await escolha.selectOption({ label: 'O atlas das marés' })
  await filtro.fill('nenhum título correspondente')
  await expect(dialogo.getByRole('status')).toContainText('Nenhum livro encontrado')
  await expect(escolha.locator('option:checked')).toHaveText('O atlas das marés')

  const segunda = outraAba.getByRole('button', { name: /^Casa 2, / })
  await segunda.click()
  const dialogo2 = outraAba.getByRole('dialog')
  await dialogo2.getByLabel('Vincular um livro da estante').selectOption('*')
  await dialogo2.getByRole('button', { name: 'Confirmar' }).click()
  await expect(segunda).toHaveAccessibleName(/Concluído/)
  const confirmar = dialogo.getByRole('button', { name: 'Confirmar' })
  await confirmar.click()
  await expect(dialogo.getByRole('alert')).toContainText('outra janela')
  await expect(confirmar).toBeDisabled()
  await dialogo.getByRole('button', { name: 'Ver versão atual' }).click()
  await expect(dialogo.getByRole('alert')).toContainText('Pendente')
  await expect(escolha.locator('option:checked')).toHaveText('O atlas das marés')
  await confirmar.click()
  await expect(primeira).toHaveAccessibleName(/O atlas das marés/)
  await expect(page.getByRole('button', { name: /^Casa 2, / })).toHaveAccessibleName(/Concluído/)
  await expect(page.getByRole('progressbar', { name: 'Progresso do desafio' })).toHaveAttribute('value', '2')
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
  await expect(page.getByRole('button', { name: /^Casa 1, .*brasileiro.*Mar de julho/i })).toBeVisible()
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
  await expect(page.getByRole('button', { name: /^Casa 2, Autoria indígena:/ })).toBeVisible()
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
  await expect(page.getByRole('button', { name: /^Casa 1, Ano anterior:/ })).toBeVisible()
  await page.getByLabel('Diário de').selectOption(String(year))
  await expect(page.getByRole('button', { name: /Contos de família.*Mar de julho/ })).toBeVisible()
})
