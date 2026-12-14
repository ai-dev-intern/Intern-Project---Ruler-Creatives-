import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test('creates, exports, reopens, and reuses an attached poster', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/create')
  const linkedin = page.getByRole('checkbox', { name: 'LinkedIn' })
  await linkedin.check()
  const tabs = page.getByRole('group', { name: 'Platform versions' })
  await tabs.getByRole('button', { name: 'LinkedIn' }).click()
  await page.getByLabel('Main post').fill('The post caption stays independent.')
  await page.getByRole('button', { name: 'Create poster' }).click()
  const editor = page.getByRole('dialog', { name: 'Create poster' })
  await editor.getByLabel('Headline').fill('A poster for two platforms')
  await editor.getByLabel('Supporting text (optional)').fill('One editable design')
  await editor.getByLabel('Template').selectOption('gallery')
  await editor.getByLabel('Add photos').setInputFiles({
    name: 'corrupt.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not an image'),
  })
  await expect(editor.getByRole('alert')).toContainText('could not be decoded')
  const photo = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 80
    canvas.height = 40
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'red'
    ctx.fillRect(0, 0, 40, 40)
    ctx.fillStyle = 'blue'
    ctx.fillRect(40, 0, 40, 40)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await editor.getByLabel('Add photos').setInputFiles({
    name: 'wide.png',
    mimeType: 'image/png',
    buffer: Buffer.from(photo, 'base64'),
  })
  await editor.getByText('wide.png').click()
  await editor.getByLabel('Zoom').press('ArrowRight')
  await expect(editor.getByLabel('Zoom')).toHaveValue('1.01')
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(editor.getByText('Discard unsaved changes to this poster?')).toBeVisible()
  await editor.getByRole('button', { name: 'Keep editing' }).click()
  const preview = await editor
    .locator('canvas')
    .evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL().split(',')[1])
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    editor.getByRole('button', { name: 'Download PNG' }).click(),
  ])
  const png = await readFile((await download.path())!)
  expect(png.readUInt32BE(16)).toBe(1080)
  expect(png.readUInt32BE(20)).toBe(1350)
  expect(png.equals(Buffer.from(preview, 'base64'))).toBe(true)
  await editor.getByRole('button', { name: 'Save and attach' }).click()
  await expect(page.getByText('Poster attached to this post')).toBeVisible()
  await expect(page.getByLabel('Main post')).toHaveValue('The post caption stays independent.')

  await page.getByRole('checkbox', { name: 'Blog' }).check()
  await tabs.getByRole('button', { name: 'Blog' }).click()
  await page.getByRole('button', { name: 'Edit poster' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit poster' })
  await edit.getByLabel('Attach poster to this post').check()
  await edit.getByRole('button', { name: 'Save and attach' }).click()
  await expect(page.getByText('Poster attached to this post')).toBeVisible()
  await page.getByRole('button', { name: 'Schedule post' }).click()
  await expect(page.getByRole('dialog').getByText('Blog poster')).toBeVisible()
  await expect(page.getByRole('dialog').getByText('LinkedIn poster')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  await page.goto('/drafts')
  await page.getByRole('link', { name: 'A poster for two platforms' }).click()
  await tabs.getByRole('button', { name: 'LinkedIn' }).click()
  await page.getByRole('button', { name: 'Edit poster' }).click()
  await expect(edit.getByLabel('Headline')).toHaveValue('A poster for two platforms')
  await edit.getByText('wide.png').click()
  await expect(edit.getByLabel('Zoom')).toHaveValue('1.01')
  expect(
    await edit
      .locator('canvas')
      .evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL().split(',')[1]),
  ).toBe(preview)
  await edit.getByRole('button', { name: 'Cancel' }).click()

  await page.goto('/create')
  await page.getByRole('checkbox', { name: 'Reddit' }).check()
  await tabs.getByRole('button', { name: 'Reddit' }).click()
  await page.getByRole('button', { name: 'Create poster' }).click()
  await editor.getByRole('button', { name: 'Use a saved poster' }).click()
  await editor
    .getByLabel('Reuse a poster from a draft')
    .selectOption({ label: 'A poster for two platforms' })
  await expect(editor.getByLabel('Headline')).toHaveValue('A poster for two platforms')
  await expect(editor.getByLabel('Attach poster to this post')).toHaveCount(0)
  await editor.getByRole('button', { name: 'Save poster to draft' }).click()
  await expect(page.getByText('Poster saved with the draft', { exact: true })).toBeVisible()
})
