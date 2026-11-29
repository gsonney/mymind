import { expect, test, type Page } from '@playwright/test'

const node = (page: Page, text: string) => page.locator('.map-node', { hasText: text })

async function newMap(page: Page) {
  await page.goto('/')
  await page.locator('button.new').click()
  await expect(page.locator('textarea')).toBeVisible()
}

test('parcours d’édition au clavier, annuler/rétablir, rechargement', async ({ page }) => {
  await newMap(page)

  // La racine s'ouvre en édition (remplacement) : le texte devient le titre.
  await page.keyboard.type('Projet e2e')
  await page.keyboard.press('Enter')
  await expect(node(page, 'Projet e2e')).toHaveCount(1)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Projet e2e')

  // Tab -> enfant « Design », Entrée valide, Entrée -> frère « Édition ».
  await page.keyboard.press('Tab')
  await page.keyboard.type('Design')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Édition')
  await page.keyboard.press('Enter')
  // Flèche gauche : retour au parent, puis Tab crée un autre enfant.
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Tab')
  await page.keyboard.type('Dernier')
  await page.keyboard.press('Enter')

  await expect(page.locator('.map-node')).toHaveText(['Projet e2e', 'Design', 'Édition', 'Dernier'])

  await page.keyboard.press('Control+z')
  await expect(page.locator('.map-node')).toHaveCount(3)
  await expect(node(page, 'Dernier')).toHaveCount(0)
  await page.keyboard.press('Control+y')
  await expect(node(page, 'Dernier')).toHaveCount(1)

  // Sauvegarde automatique puis rechargement.
  await expect(page.getByRole('status').filter({ hasText: 'Enregistré' })).toBeVisible()
  await page.reload()
  await expect(page.locator('.map-node')).toHaveCount(4)
  await expect(node(page, 'Édition')).toHaveCount(1)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Projet e2e')
})

// Clavier français : « É » arrive en keydown (key = « É », Maj) puis s'insère. `keyboard.type('É')` de
// Playwright n'émet PAS de keydown pour un caractère hors disposition US (insertText seul) : on passe
// donc par CDP pour reproduire une vraie frappe.
async function pressCapitalE(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  const base = { key: 'É', code: 'KeyE', windowsVirtualKeyCode: 69, modifiers: 8 }
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', text: 'É', ...base })
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
}

test('(a) le premier caractère tapé vite sur un nœud sélectionné n’est pas perdu', async ({
  page,
}) => {
  await newMap(page)
  await page.keyboard.type('Racine')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.type('x')
  await page.keyboard.press('Enter')
  await expect(page.locator('.map-node')).toHaveCount(2)

  // Caractère ASCII, sans aucune attente.
  await node(page, 'Racine').click()
  await page.keyboard.type('Editer', { delay: 0 })
  await expect(page.locator('textarea')).toHaveValue('Editer')
  await page.keyboard.press('Escape')

  // Majuscule accentuée, sans aucune attente.
  await pressCapitalE(page)
  await page.keyboard.type('diter', { delay: 0 })
  await expect(page.locator('textarea')).toHaveValue('Éditer')
  await page.keyboard.press('Enter')
  await expect(node(page, 'Éditer')).toHaveCount(1)
})

test('(b)(c) thème : Tab crée encore un enfant après le clic ; thème persistant', async ({
  page,
}) => {
  await newMap(page)
  await page.keyboard.type('Thème')
  await page.keyboard.press('Enter')

  const root = page.locator('.app')
  const before = await root.getAttribute('data-theme')
  await page.getByRole('button', { name: /Passer au thème/ }).click()
  const after = await root.getAttribute('data-theme')
  expect(after).not.toBe(before)
  await expect(page.locator('html')).toHaveAttribute('data-theme', after!)

  await page.keyboard.press('Tab')
  await expect(page.locator('textarea')).toBeVisible()
  await page.keyboard.type('Enfant')
  await page.keyboard.press('Enter')
  await expect(page.locator('.map-node')).toHaveCount(2)

  await expect(page.getByRole('status').filter({ hasText: 'Enregistré' })).toBeVisible()
  await page.reload()
  await expect(page.locator('.app')).toHaveAttribute('data-theme', after!)
  await expect(page.locator('.map-node')).toHaveCount(2)
})
