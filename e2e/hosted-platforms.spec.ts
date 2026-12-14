import { expect, test } from '@playwright/test'

for (const role of ['business', 'developer']) {
  for (const width of [390, 1440]) {
    test(role + ' connected platforms at ' + width, async ({ page, context }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.addInitScript((workspace_role) => {
        localStorage.setItem(
          'contentstudio.auth.session',
          JSON.stringify({
            user: { id: 'tester', user_metadata: { workspace_role } },
            access_token: 'test-token',
            refresh_token: 'test-refresh',
            expires_at: Date.now() / 1000 + 3600,
          }),
        )
      }, role)
      const business = role === 'business'
      const label = business ? 'Instagram' : width === 390 ? 'Reddit' : 'LinkedIn'
      const accounts = [1, 2, 3].map((i) => ({
        id: String(i),
        platform: label.toLowerCase(),
        name: label + ' Account ' + i,
        detail: '',
        connected: i !== 2,
      }))
      const writes: string[] = []
      await page.route('**/mock-api', (route) => {
        const { method, path } = route.request().postDataJSON()
        if (method !== 'GET') writes.push(path)
        return route.fulfill({
          json:
            path === '/platforms'
              ? [...accounts, { id: 'preview-reddit', platform: 'reddit' }]
              : [],
        })
      })
      await context.route(/^https:\/\//, (route) =>
        route.fulfill({ body: 'Guide', contentType: 'text/html' }),
      )
      await page.goto('/integrations')
      const cards = page.locator('.integration-card')
      await expect(cards).toHaveCount(3)
      const populated = cards.filter({
        has: page.getByRole('heading', { name: label, exact: true }),
      })
      await expect(populated).toHaveCount(1)
      const rows = populated.locator('.integration-row')
      await expect(rows).toHaveCount(3)
      for (const [index, account] of accounts.entries()) {
        await expect(rows.nth(index)).toContainText(account.name)
        await expect(
          rows
            .nth(index)
            .getByText(account.connected ? 'Connected' : 'Disconnected', { exact: true }),
        ).toBeVisible()
      }
      await expect(cards.getByText('No accounts added yet')).toHaveCount(2)
      const social = cards.filter({ hasText: 'In development' })
      await expect(social).toHaveCount(business ? 3 : 2)
      for (const card of await social.all()) {
        await expect(card.getByText('In development')).toBeVisible()
        await expect(card.getByRole('heading', { name: 'Accounts' })).toBeVisible()
        const button = card.getByRole('button', {
          name: (await card.locator('.integration-row').count())
            ? 'Connect another account'
            : 'Connect',
          exact: true,
        })
        await expect(button).toBeVisible()
        await expect(button).toBeDisabled()
        await button.click({ force: true })
        const guide = card.getByRole('link', { name: /setup guide/ })
        if (!business) {
          await expect(card.getByRole('link')).toHaveCount(0)
          continue
        }
        const popup = page.waitForEvent('popup')
        await guide.click()
        const tab = await popup
        await expect(tab).toHaveURL((await guide.getAttribute('href'))!)
        await tab.close()
      }
      expect(writes).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
      if (width === 390) {
        const preferred = page.getByRole('region', { name: 'Preferred platforms' })
        await expect(preferred.getByText(business ? 'Facebook' : 'LinkedIn', { exact: true })).toBeVisible()
        await expect(preferred.getByText(label, { exact: true })).toHaveCount(0)
        await preferred.getByRole('link', { name: 'Edit preferences' }).click()
        const platforms = page.getByRole('group', { name: 'Preferred platforms' })
        await platforms.getByText(label, { exact: true }).click()
        const otherPlatform = business ? 'Reddit' : 'YouTube Shorts'
        await platforms.getByText(otherPlatform, { exact: true }).click()

        const appearance = page.getByRole('group', { name: 'Workspace appearance' })
        const defaultTheme = business ? 'light' : 'dark'
        const chosenTheme = business ? 'dark' : 'light'
        await expect(page.locator('html')).toHaveAttribute('data-theme', defaultTheme)
        await appearance.getByText(business ? 'Evening' : 'Daylight', { exact: true }).click()
        await page.getByRole('button', { name: 'Save preferences' }).click()
        await expect(page.locator('html')).toHaveAttribute('data-theme', chosenTheme)

        await page.goto('/integrations')
        await expect(page.locator('html')).toHaveAttribute('data-theme', chosenTheme)
        await expect(preferred.getByText(label, { exact: true })).toBeVisible()
        await expect(preferred.getByText(otherPlatform, { exact: true })).toBeVisible()
        await expect(populated.getByText('Preferred for new posts')).toBeVisible()
        await expect(cards.getByRole('heading', { name: otherPlatform, exact: true })).toHaveCount(0)
      }
    })
  }
}
