import { expect, test, type Page } from '@playwright/test'

async function startTour(page: Page) {
  await page.getByRole('button', { name: 'Navigation guide' }).click()
  const guide = page.getByRole('dialog', { name: 'Navigation guide' })
  await expect(guide.locator('h3')).toHaveText('Welcome to ContentStudio!')
  await expect(guide.locator('progress')).toHaveCount(0)
  await expect(guide.locator('.guide-controls span')).toHaveCount(0)
  await expect(guide.locator('.brand-mark svg.lucide-sparkles')).toBeVisible()
  await expect(guide).not.toContainText('??')
  const card = (await guide.locator('.guide-card').boundingBox())!
  const viewport = page.viewportSize()!
  expect(Math.abs(card.x + card.width / 2 - viewport.width / 2)).toBeLessThan(1)
  expect(Math.abs(card.y + card.height / 2 - viewport.height / 2)).toBeLessThan(1)
  await guide.getByRole('button', { name: 'Start tour' }).click()
  await expect(guide.locator('progress')).toHaveAttribute('value', '1')
  return guide
}

for (const width of [390, 1280]) {
  test('spotlight follows navigation at width ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(page.locator('.metrics-grid')).toBeVisible()
    const guide = await startTour(page)
    const titles = []
    const positions = () =>
      page.locator('.sidebar').evaluate((sidebar) => ({
        dashboard: window.scrollY + document.querySelector('.application-content')!.scrollTop,
        sidebar: sidebar.scrollTop,
      }))
    let actionsY = 0
    let workspacePosition = await positions()
    for (let i = 0; i < 45; i++) {
      const title = await guide.locator('h3').innerText()
      titles.push(title)
      await expect(guide.locator('.guide-card')).toBeInViewport({ ratio: 0.99 })
      await expect(guide.locator('.guide-ring')).toBeInViewport()
      if (title === 'Quick actions') actionsY = (await positions()).dashboard
      if (title === 'ContentStudio Help') {
        expect(titles.length).toBe(4)
        expect((await positions()).dashboard).toBe(actionsY)
        const icon = await page.locator('.help-toggle').boundingBox()
        const ring = await guide.locator('.guide-ring').boundingBox()
        expect(ring!.x).toBeCloseTo(icon!.x - 4, 0)
        expect(ring!.y).toBeCloseTo(icon!.y - 4, 0)
        await expect(page.locator('.help-toggle')).toHaveAttribute('aria-expanded', 'false')
      }
      if (title === 'Workspace') {
        workspacePosition = await positions()
        expect(workspacePosition.dashboard).toBe(actionsY)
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
        expect(current.sidebar).toBe(workspacePosition.sidebar)
        await expect(page.locator('[data-guide-group="Manage"]')).toBeInViewport({ ratio: 1 })
      }
      if (title === 'Settings') expect(await positions()).toEqual(workspacePosition)
      if (title === 'Information') {
        await expect(page.locator('[data-guide-group="Information"]')).toBeInViewport({ ratio: 1 })
        const end = await page
          .locator('.sidebar')
          .evaluate((el) => el.scrollHeight - el.clientHeight)
        expect(await positions()).toEqual({ dashboard: workspacePosition.dashboard, sidebar: end })
        await expect(page.locator('.sidebar .profile')).toBeInViewport({ ratio: 1 })
      }
      if (await guide.getByText('Finish', { exact: true }).count()) break
      await page.keyboard.press('ArrowRight')
    }
    expect(titles).toEqual([
      'Search workspace',
      'Workspace overview',
      'Quick actions',
      'ContentStudio Help',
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

for (const width of [390, 1250, 1280]) {
  test('dashboard stays still from quick actions through sidebar steps at width ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1250 ? 660 : 720 })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/')
    await expect(page.locator('.metrics-grid')).toBeVisible()
    const guide = await startTour(page)
    for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowRight')
    await expect(guide.locator('h3')).toHaveText('Quick actions')
    const start = await page.evaluate(
      () => window.scrollY + document.querySelector('.application-content')!.scrollTop,
    )
    expect(start).toBeGreaterThan(0)
    await page.keyboard.press('ArrowRight')
    await expect(guide.locator('h3')).toHaveText('ContentStudio Help')
    await expect(guide.locator('.guide-card')).toBeInViewport({ ratio: 1 })
    expect(
      await page.evaluate(
        () => window.scrollY + document.querySelector('.application-content')!.scrollTop,
      ),
    ).toBe(start)
    const samples = await guide.evaluate(async (modal) => {
      const bounds = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
      const dashboard = () => {
        const r = bounds('.home-actions')
        return [r.x, r.y, window.scrollY, document.querySelector('.application-content')!.scrollTop]
      }
      const initial = dashboard()
      const frames = []
      const stops = []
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
            menuTop: bounds('[data-guide-group="Workspace"]').top,
            outside: ring.right - bounds('.sidebar').right,
          })
        } while (performance.now() < end)
        const panel = modal.querySelector<HTMLElement>('.guide-card')!
        const rect = panel.getBoundingClientRect()
        const ring = bounds('.guide-ring')
        const arrow = getComputedStyle(panel, '::before')
        const side = panel.dataset.side
        const tip =
          side === 'right' ? rect.top + parseFloat(arrow.top) : rect.left + parseFloat(arrow.left)
        stops.push({
          x: rect.x,
          y: rect.y,
          side,
          visible: arrow.display !== 'none',
          aligned:
            side === 'right'
              ? tip >= ring.top && tip <= ring.bottom
              : tip >= ring.left && tip <= ring.right,
        })
      }
      return { initial, frames, stops }
    })
    const { frames, initial } = samples
    expect(frames.find((f) => f.heading !== f.expected)).toBeUndefined()
    expect(frames.find((f) => f.dashboard.some((v, i) => v !== initial[i]))).toBeUndefined()
    expect(new Set(frames.map((f) => f.menuTop)).size).toBe(1)
    if (width >= 1250) {
      expect(samples.stops[1].y).toBeGreaterThan(samples.stops[0].y)
      expect(samples.stops[2].y).toBeGreaterThan(samples.stops[1].y)
    }
    for (const stop of samples.stops) {
      expect(stop.visible).toBe(true)
      expect(stop.aligned).toBe(true)
      expect(width === 390 ? ['above', 'below'] : ['right']).toContain(stop.side)
    }
    expect(new Set(samples.stops.map((s) => s.y)).size).toBeGreaterThan(1)
    expect(Math.max(...frames.map((f) => f.outside))).toBeLessThanOrEqual(0)
    await expect(page.locator('.sidebar-nav a[aria-label="Settings"]')).toBeInViewport()
    await expect(page.locator('.help-mascot')).toHaveCSS('animation-play-state', 'paused')
    // Development builds also show Developer Tools between Settings and Information.
    await page.keyboard.press('ArrowRight')
    if ((await guide.locator('h3').innerText()) === 'Developer Tools')
      await page.keyboard.press('ArrowRight')
    await expect(guide.locator('h3')).toHaveText('Information')
    await expect
      .poll(() =>
        page
          .locator('.sidebar')
          .evaluate((el) => Math.abs(el.scrollHeight - el.clientHeight - el.scrollTop)),
      )
      .toBeLessThan(1)
    expect(
      await page.evaluate(
        () => window.scrollY + document.querySelector('.application-content')!.scrollTop,
      ),
    ).toBe(start)
    await page.keyboard.press('Escape')
    await expect(page.locator('.application-content')).toHaveJSProperty('scrollTop', 0)
  })
}

test('dashboard sections keep their position while the sidebar advances', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/')
  await expect(page.locator('.metrics-grid')).toBeVisible()
  const guide = await startTour(page)
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  await expect(guide.locator('h3')).toHaveText('Workspace')
  await expect
    .poll(() => guide.locator('.guide-card').evaluate((el) => el.getAnimations().length))
    .toBe(0)
  const sections = page.locator('.dashboard > section, .dashboard > .metrics-grid')
  const capture = () =>
    sections.evaluateAll((elements) =>
      elements.map((element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        return { x, y, width, height }
      }),
    )
  const baseline = await capture()
  expect(baseline.length).toBeGreaterThan(1)
  for (const title of ['Manage', 'Settings']) {
    await guide.getByRole('button', { name: 'Next' }).click()
    await expect(guide.locator('h3')).toHaveText(title)
    for (let i = 0; i < 5; i++) {
      await page.evaluate(() => new Promise(requestAnimationFrame))
      expect(await capture()).toEqual(baseline)
    }
  }
})
