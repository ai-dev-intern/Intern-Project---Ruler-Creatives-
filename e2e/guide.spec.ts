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
    const positions = () =>
      page.locator('.sidebar').evaluate((sidebar) => ({
        dashboard: window.scrollY,
        sidebar: sidebar.scrollTop,
      }))
    let performanceY = 0
    let workspacePosition = await positions()
    for (let i = 0; i < 45; i++) {
      const title = await guide.locator('h3').innerText()
      titles.push(title)
      await expect(guide.locator('.guide-card')).toBeInViewport({ ratio: 0.99 })
      await expect(guide.locator('.guide-ring')).toBeInViewport()
      if (title === 'Performance & Goals') performanceY = (await positions()).dashboard
      if (title === 'Workspace') {
        workspacePosition = await positions()
        expect(workspacePosition.dashboard).toBe(performanceY)
        await expect(guide.locator('li')).toHaveCount(5)
        await expect(guide).toContainText('Smart Studio')
        const target = await page.locator('[data-guide-group="Workspace"]').boundingBox()
        const ring = await guide.locator('.guide-ring').boundingBox()
        expect(ring!.x).toBeCloseTo(target!.x - 4, 0)
        expect(ring!.y).toBeCloseTo(target!.y - 4, 0)
      }
      if (title === 'Manage') {
        await expect(guide.locator('li')).toHaveCount(4)
        const current = await positions()
        expect(current.dashboard).toBe(workspacePosition.dashboard)
        expect(current.sidebar).toBeGreaterThan(workspacePosition.sidebar)
        await expect(page.locator('[data-guide-group="Manage"]')).toBeInViewport({ ratio: 1 })
      }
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

test('Entering Workspace and Manage scrolls the sidebar smoothly without moving the dashboard', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await expect(page.locator('.metrics-grid')).toBeVisible()
  await page.getByRole('button', { name: 'Navigation guide' }).click()
  const guide = page.getByRole('dialog', { name: 'Navigation guide' })
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  await expect(guide.locator('h3')).toHaveText('Performance & Goals')
  const start = await page.evaluate(() => window.scrollY)
  expect(start).toBeGreaterThan(0)
  await guide.getByRole('button', { name: 'Next' }).click()
  await expect(guide.locator('h3')).toHaveText('Workspace')
  const groupTop = (name: string) =>
    page
      .locator('[data-guide-group="' + name + '"]')
      .evaluate((el) => el.getBoundingClientRect().top)
  await expect.poll(() => groupTop('Workspace')).toBeCloseTo(16, 0)
  expect(await page.evaluate(() => window.scrollY)).toBe(start)
  await guide.getByRole('button', { name: 'Next' }).click()
  await expect.poll(() => groupTop('Manage')).toBeCloseTo(16, 0)
  await expect
    .poll(() => guide.locator('.guide-ring').evaluate((el) => el.getBoundingClientRect().top))
    .toBeCloseTo(12, 0)
  expect(await page.evaluate(() => window.scrollY)).toBe(start)
})
