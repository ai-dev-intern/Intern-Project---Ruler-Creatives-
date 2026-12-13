import { expect, test } from '@playwright/test'

test('description controls default to Generate and Normal and apply only to the active platform', async ({
  page,
}) => {
  await page.goto('/create')
  await page
    .getByLabel('Paste your content or idea')
    .fill('We reduced review time with a smaller pull request checklist.')
  await page.getByRole('checkbox', { name: 'LinkedIn' }).check()
  await page.getByRole('checkbox', { name: 'Blog' }).check()
  const versions = page.getByRole('group', { name: 'Platform versions' })
  await versions.getByRole('button', { name: 'LinkedIn' }).click()
  await page.getByLabel('Main post').fill('Original LinkedIn copy')
  await versions.getByRole('button', { name: 'Blog' }).click()
  await expect(page.getByRole('radio', { name: 'Generate', exact: true })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'Normal', exact: true })).toBeChecked()

  await page.getByText('Refine existing', { exact: true }).click()
  await page.getByText('Human', { exact: true }).click()
  await expect(page.getByRole('radio', { name: 'Human' })).toBeChecked()
  await page.getByRole('button', { name: 'Refine Description' }).click()
  await expect(page.getByRole('alert')).toContainText('Enter a description')
  await expect(page.getByLabel('Meta description')).toHaveValue('')
  await page.getByLabel('Meta description').fill('Original  meta description')
  await page.getByRole('button', { name: 'Refine Description' }).click()
  const suggestion = page.getByLabel('Description suggestion')
  await expect(suggestion).toHaveValue('Original meta description')
  await page.getByRole('button', { name: 'Dismiss suggestion' }).click()
  await expect(page.getByLabel('Meta description')).toHaveValue('Original  meta description')

  await page.getByText('Generate', { exact: true }).click()
  await page.getByRole('button', { name: 'Generate Description', exact: true }).click()
  await expect(suggestion).toHaveValue(/reduced review time/)
  await expect(page.getByLabel('Meta description')).toHaveValue('Original  meta description')
  await suggestion.fill('We made pull request reviews quicker.')
  await page.getByRole('button', { name: 'Apply suggestion' }).click()
  await expect(page.getByLabel('Meta description')).toHaveValue(
    'We made pull request reviews quicker.',
  )
  await versions.getByRole('button', { name: 'LinkedIn' }).click()
  await expect(page.getByLabel('Main post')).toHaveValue('Original LinkedIn copy')
})

test('mobile Help fits the viewport and respects reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/create')
  await expect(page.locator('.help-speech-bubble')).toContainText('Need Help?')
  await expect(page.locator('.help-speech-bubble')).toContainText('Ask me')
  await expect(page.locator('.mascot-head')).toHaveCSS('animation-name', 'none')
  await page.getByRole('button', { name: 'Open help' }).click()
  const panel = page.getByRole('dialog', { name: 'ContentStudio help' })
  await expect(panel).toBeInViewport()
  const panelBox = (await panel.boundingBox())!
  expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(390)
  expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(720)
  await page.getByRole('button', { name: 'Close help' }).click()
  await expect(panel).toBeHidden()
  await expect(page.getByLabel('Paste your content or idea')).toBeEditable()
})
