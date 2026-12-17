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
  const styles = editor.getByRole('group', { name: 'Poster style' })
  await editor.getByLabel('Headline').fill('A poster for two platforms')
  await editor.getByLabel('Supporting text (optional)').fill('One editable design')
  const thumbnails = styles.locator('canvas')
  const placeholders = await thumbnails.evaluateAll((canvases: HTMLCanvasElement[]) =>
    canvases.map((canvas) => canvas.toDataURL()),
  )
  await editor.getByLabel('Add photos').setInputFiles({
    name: 'corrupt.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not an image'),
  })
  await expect(editor.getByRole('alert')).toContainText('could not be decoded')
  const photos = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 80
    canvas.height = 40
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'red'
    ctx.fillRect(0, 0, 40, 40)
    ctx.fillStyle = 'blue'
    ctx.fillRect(40, 0, 40, 40)
    const wide = canvas.toDataURL('image/png').split(',')[1]
    canvas.width = 40
    canvas.height = 80
    ctx.fillStyle = '#14f544'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    return [
      { name: 'wide.png', data: wide },
      { name: 'portrait.png', data: canvas.toDataURL('image/png').split(',')[1] },
    ]
  })
  await editor.getByLabel('Add photos').setInputFiles(
    photos.map(({ name, data }) => ({
      name,
      mimeType: 'image/png',
      buffer: Buffer.from(data, 'base64'),
    })),
  )
  await editor.getByText('wide.png').click()
  const zoom = editor.getByRole('slider', { name: 'Zoom' })
  await zoom.press('ArrowRight')
  await expect(zoom).toHaveValue('1.01')
  await expect(styles.getByRole('radio')).toHaveCount(5)
  const uploadedPreviews = await thumbnails.evaluateAll((canvases: HTMLCanvasElement[]) =>
    canvases.map((canvas) => canvas.toDataURL()),
  )
  expect(uploadedPreviews.every((image, index) => image !== placeholders[index])).toBe(true)
  const snapshots = new Set<string>()
  const canvas = editor.locator('figure canvas')
  for (const style of ['Editorial', 'Gallery', 'Split', 'Framed', 'Mosaic']) {
    await styles.getByText(style, { exact: true }).click()
    await expect(styles.getByRole('radio', { name: style })).toBeChecked()
    const result = await canvas.evaluate((canvas: HTMLCanvasElement) => {
      const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
      let heroVisible = false
      let supportingVisible = false
      for (let i = 0; i < pixels.length; i += 4) {
        const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]]
        heroVisible ||= r > 200 && g < 40 && b < 40
        supportingVisible ||= r < 50 && g > 200 && b > 40 && b < 100
        if (heroVisible && supportingVisible) break
      }
      return { heroVisible, supportingVisible, preview: canvas.toDataURL() }
    })
    expect(
      result.heroVisible && result.supportingVisible,
      style + ' shows both uploaded photos',
    ).toBe(true)
    snapshots.add(result.preview)
  }
  expect(snapshots.size).toBe(5)
  await expect(zoom).toHaveValue('1.01')
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(editor.getByText('Discard unsaved changes to this poster?')).toBeVisible()
  await editor.getByRole('button', { name: 'Keep editing' }).click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    editor.getByRole('button', { name: 'Download PNG' }).click(),
  ])
  const png = await readFile((await download.path())!)
  expect(png.readUInt32BE(16)).toBe(1080)
  expect(png.readUInt32BE(20)).toBe(1350)
  expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  await editor.getByRole('button', { name: 'Save and attach' }).click()
  await expect(page.getByText('Poster attached to this post')).toBeVisible()
  await expect(page.getByRole('img', { name: /contentstudio-poster\.(png|jpg)/ })).toBeVisible()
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
  await expect(edit.getByRole('radio', { name: 'Mosaic' })).toBeChecked()
  await edit.getByText('wide.png').click()
  await expect(edit.getByRole('slider', { name: 'Zoom' })).toHaveValue('1.01')
  expect(
    await edit.locator('figure canvas').evaluate((canvas: HTMLCanvasElement) => ({
      width: canvas.width,
      height: canvas.height,
      hasRenderedPoster: canvas.toDataURL().length > 1000,
    })),
  ).toEqual({ width: 1080, height: 1350, hasRenderedPoster: true })
  await edit.getByLabel('Supporting text (optional)').fill('Unsaved poster edit')
  await edit.getByRole('button', { name: 'Close dialog' }).click()
  await expect(edit.getByText('Discard unsaved changes to this poster?')).toBeVisible()
  await edit.getByRole('button', { name: 'Close dialog' }).click()
  await expect(edit).toBeHidden()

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
