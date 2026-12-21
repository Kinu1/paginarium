import { expect, type Locator, type Page } from '@playwright/test'

export async function abrirDesafiosDemo(page: Page) {
  await page.goto('/')
  await page.getByRole('link', { name: 'Explorar demonstração' }).click()
  await page.getByRole('button', { name: 'Desafios', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Bingo literário' })).toBeVisible()
}

export async function vincularLivro(page: Page, slot: Locator, livro: string) {
  await slot.click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Vincular um livro da estante').selectOption({ label: livro })
  await dialogo.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(dialogo).toHaveCount(0)
}
