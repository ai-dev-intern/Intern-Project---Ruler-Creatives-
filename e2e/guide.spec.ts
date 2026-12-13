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
      await page.keyboard.press('ArrowRight')
      const title = await guide.locator('h3').innerText()
      titles.push(title)
      await expect(guide.locator('.guide-card')).toBeInViewport({ ratio: 0.99 })
      await expect(guide.locator('.guide-ring')).toBeInViewport()
      if (title === 'Smart Studio') {
        const target = await page.locator('.sidebar-nav a[aria-label="Smart Studio"]').boundingBox()
        const ring = await guide.locator('.guide-ring').boundingBox()
        expect(ring!.x).toBeCloseTo(target!.x - 4, 0)
        expect(ring!.y).toBeCloseTo(target!.y - 4, 0)
      }
      if (await guide.getByText('Finish', { exact: true }).count()) break
    }
    expect(titles).toEqual(
      expect.arrayContaining([
        'Smart Studio',
        'Feedback Inbox',
        'Search workspace',
        'Quick actions',
        'Profile',
      ]),
    )
    await guide.getByText('Finish', { exact: true }).click()
    await expect(guide).toHaveCount(0)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })
}
