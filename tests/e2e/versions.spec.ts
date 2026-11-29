import { expect, test, type Page } from '@playwright/test'

const node = (page: Page, text: string) => page.locator('.map-node', { hasText: text })

async function saveVersion(page: Page) {
  await page.keyboard.press('Control+s')
  const dialog = page.getByRole('dialog', { name: 'Enregistrer une version' })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
}

test('versions : enregistrer, prévisualiser, restaurer, annuler', async ({ page }) => {
  await page.goto('/')
  await page.locator('button.new').click()
  await expect(page.locator('textarea')).toBeVisible()
  await page.keyboard.type('Versions e2e')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.type('Première')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status').filter({ hasText: 'Enregistré' })).toBeVisible()
  await saveVersion(page)

  // Modifier : remplace le texte du nœud sélectionné.
  await page.keyboard.type('Seconde')
  await page.keyboard.press('Enter')
  await expect(node(page, 'Seconde')).toHaveCount(1)
  await expect(page.getByRole('status').filter({ hasText: 'Enregistré' })).toBeVisible()
  await saveVersion(page)

  await page.getByRole('button', { name: 'Versions', exact: true }).click()
  const panel = page.getByRole('complementary', { name: 'Versions' })
  const items = panel.locator('li button')
  await expect(items).toHaveCount(2)

  // La plus récente en premier : la version 1 est la seconde ligne.
  await items.nth(1).click()
  await expect(page.locator('.preview-banner')).toBeVisible()
  await expect(node(page, 'Première')).toHaveCount(1)
  await page.getByRole('button', { name: 'Restaurer' }).click()
  await expect(node(page, 'Première')).toHaveCount(1)
  await expect(node(page, 'Seconde')).toHaveCount(0)

  await page.locator('.app').click({ position: { x: 600, y: 400 } })
  await page.keyboard.press('Control+z')
  await expect(node(page, 'Seconde')).toHaveCount(1)
})
