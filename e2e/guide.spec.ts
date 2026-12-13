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
        dashboard: window.scrollY + document.querySelector('.application-content')!.scrollTop,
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

for (const width of [390, 1280]) {
  test('dashboard stays still throughout steps 5 to 8 at width ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/')
    await expect(page.locator('.metrics-grid')).toBeVisible()
    await page.getByRole('button', { name: 'Navigation guide' }).click()
    const guide = page.getByRole('dialog', { name: 'Navigation guide' })
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
    await expect(guide.locator('h3')).toHaveText('Performance & Goals')
    const start = await page.evaluate(
      () => window.scrollY + document.querySelector('.application-content')!.scrollTop,
    )
    expect(start).toBeGreaterThan(0)
    const samples = await guide.evaluate(async (modal) => {
      const bounds = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
      const dashboard = () => {
        const r = bounds('[data-guide="performance"]')
        return [r.x, r.y, window.scrollY, document.querySelector('.application-content')!.scrollTop]
      }
      const initial = dashboard()
      const controls = () => {
        const card = bounds('.guide-card')
        const next = bounds('.guide-controls button:last-child')
        return [card.x, card.y, card.width, card.height, next.x, next.y]
      }
      const initialPanel = controls()
      const frames = []
      for (const heading of ['Workspace', 'Manage', 'Settings']) {
        modal.querySelector<HTMLButtonElement>('.guide-controls button:last-child')!.click()
        const end = performance.now() + 750
        do {
          await new Promise(requestAnimationFrame)
          const ring = bounds('.guide-ring')
          frames.push({
            heading: modal.querySelector('h3')!.textContent,
            expected: heading,
            dashboard: dashboard(),
            panel: controls(),
            outside: ring.right - bounds('.sidebar').right,
          })
        } while (performance.now() < end)
      }
      return { initial, frames, initialPanel }
    })
    const { frames, initial } = samples
    expect(frames.find((f) => f.heading !== f.expected)).toBeUndefined()
    expect(frames.find((f) => f.dashboard.some((v, i) => v !== initial[i]))).toBeUndefined()
    expect(
      frames.find((f) => f.panel.some((v, i) => v !== samples.initialPanel[i])),
    ).toBeUndefined()
    expect(Math.max(...frames.map((f) => f.outside))).toBeLessThanOrEqual(0)
    await expect(page.locator('.sidebar-nav a[aria-label="Settings"]')).toBeInViewport()
    await expect(page.locator('.mascot-body')).toHaveCSS('animation-play-state', 'paused')
    await page.keyboard.press('Escape')
    await expect(page.locator('.application-content')).toHaveJSProperty('scrollTop', 0)
  })
}

test('dashboard pixels stay unchanged while the sidebar advances', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/')
  await expect(page.locator('.metrics-grid')).toBeVisible()
  await page.getByRole('button', { name: 'Navigation guide' }).click()
  const guide = page.getByRole('dialog', { name: 'Navigation guide' })
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight')
  await expect(guide.locator('h3')).toHaveText('Workspace')
  const capture = () =>
    page.screenshot({ clip: { x: 620, y: 0, width: 746, height: 768 }, animations: 'allow' })
  const baseline = await capture()
  for (const title of ['Manage', 'Settings']) {
    await guide.getByRole('button', { name: 'Next' }).click()
    await expect(guide.locator('h3')).toHaveText(title)
    for (let i = 0; i < 5; i++) expect((await capture()).equals(baseline)).toBe(true)
  }
})
