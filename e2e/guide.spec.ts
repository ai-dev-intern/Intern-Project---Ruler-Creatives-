import { expect, test } from '@playwright/test'
for (const width of [390, 1280]) {
  test('spotlight follows navigation at width ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(page.locator('.metrics-grid')).toBeVisible()
    await page.getByRole('button', { name: 'Navigation guide' }).click()
    const guide = page.getByRole('dialog', { name: 'Navigation guide' })
    const titles = []
    for (let i = 0; i < 45; i++) {
      const title = await guide.locator('h3').innerText()
      titles.push(title)
      await expect(guide.locator('.guide-card')).toBeInViewport({ ratio: 0.99 })
      await expect(guide.locator('.guide-ring')).toBeInViewport()
      if (title === 'Workspace') {
        await expect(guide.locator('li')).toHaveCount(5)
        await expect(guide).toContainText('Smart Studio')
        const target = await page.locator('[data-guide-group="Workspace"]').boundingBox()
        const ring = await guide.locator('.guide-ring').boundingBox()
        expect(ring!.x).toBeCloseTo(target!.x - 4, 0)
        expect(ring!.y).toBeCloseTo(target!.y - 4, 0)
      }
      if (title === 'Manage') await expect(guide.locator('li')).toHaveCount(4)
      if (await guide.getByText('Finish', { exact: true }).count()) break
      await page.keyboard.press('ArrowRight')
    }
    expect(titles).toEqual([
      'Search workspace',
      'Workspace overview',
      'Quick actions',
      'Publishing Activity & Platform Distribution',
      'Performance & Goals',
      'Workspace',
      'Manage',
      'Settings',
      'Developer Tools',
      'Information',
    ])
    await guide.getByText('Finish', { exact: true }).click()
    await expect(guide).toHaveCount(0)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })
}
