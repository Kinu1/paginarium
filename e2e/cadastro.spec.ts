import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { api, emailCodes } from './helpers/leitor'

for (const width of [390, 1440]) {
  test.describe(`Cadastro em ${width}px`, () => {
    test.use({ viewport: { width, height: 844 } })
    test('confere as senhas e abre a primeira estante após confirmar o e-mail', async ({ page, request }) => {
      await page.goto('/app')
      await page.getByRole('button', { name: 'Entrar na minha conta', exact: true }).click()
      const dialog = page.getByRole('dialog')
      await dialog.getByRole('button', { name: 'Criar uma conta' }).click()
      const password = randomUUID()
      const email = randomUUID() + '@example.test'
      const attempts: string[] = []
      page.on('request', req => { if (req.url().endsWith('/api/auth/register')) attempts.push(req.method()) })
      await dialog.getByLabel('E-mail', { exact: true }).fill(email)
      await dialog.getByLabel('Senha', { exact: true }).fill(password)
      const confirmation = dialog.getByLabel('Confirmar senha')
      await confirmation.fill(password + 'x')
      await dialog.getByRole('button', { name: 'Criar conta', exact: true }).click()
      await expect(confirmation).toBeFocused()
      await expect(confirmation).toHaveAccessibleDescription('As senhas precisam ser iguais.')
      expect(attempts).toHaveLength(0)
      await confirmation.fill(password)
      await dialog.getByRole('button', { name: 'Criar conta', exact: true }).click()
      await expect(dialog.getByRole('status')).toContainText('Entre para continuar')
      await dialog.getByLabel('Senha', { exact: true }).fill(password)
      await dialog.getByRole('button', { name: 'Entrar', exact: true }).click()
      await expect(dialog.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeVisible()
      expect((await page.request.get(api + '/books')).status()).toBe(403)
      await dialog.getByRole('button', { name: 'Reenviar confirmação' }).click()
      await expect(dialog.getByRole('status')).toContainText('Solicitação recebida')
      const codes = await emailCodes(request, email, 'VERIFY_EMAIL')
      expect(codes.length).toBeGreaterThanOrEqual(2)
      await page.goto('/conta/acao?mode=verifyEmail&oobCode=' + encodeURIComponent(codes.at(-1)!))
      await expect(page).toHaveURL(/\/conta\/acao$/)
      await page.getByRole('button', { name: 'Confirmar e-mail' }).click()
      await expect(page.getByRole('status')).toHaveText('E-mail confirmado.')
      await page.getByRole('link', { name: 'Voltar ao Paginarium' }).click()
      await expect(page).toHaveURL(/\/app\/?$/)
      await expect(page.getByText(/^0 livros na estante/)).toBeVisible()
      await page.reload()
      await expect(page.getByRole('button', { name: 'Gerenciar conta', exact: true })).toBeVisible()
      await expect(page.getByText(/^0 livros na estante/)).toBeVisible()
      // Mesmo autenticado, o leitor escolhe entre explorar a demonstração e abrir a própria estante.
      await page.goto('/')
      await expect(page.getByRole('heading', { name: 'Um lugar tranquilo para ler e lembrar.' })).toBeVisible()
      await page.getByRole('link', { name: 'Explorar demonstração' }).click()
      await expect(page.getByRole('button', { name: /^Abrir O atlas das marés/ })).toBeVisible()
      await page.goto('/')
      await page.getByRole('link', { name: 'Entrar', exact: true }).click()
      await expect(page.getByRole('button', { name: 'Gerenciar conta', exact: true })).toBeVisible()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(page.getByText(/^0 livros na estante/)).toBeVisible()
    })
  })
}
