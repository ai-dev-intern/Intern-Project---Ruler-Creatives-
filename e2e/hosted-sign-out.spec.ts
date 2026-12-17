import { expect, test } from '@playwright/test'

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
]) {
  test.describe(`Signed-in workspace at ${viewport.width}px`, () => {
    const mobile = viewport.width < 661
    test.use({ hasTouch: mobile })
    for (const source of ['Dashboard', 'Settings']) {
      test('Confirm sign out from ' + source, async ({ page }) => {
        let logoutRequests = 0
        await page.setViewportSize(viewport)
        await page.route('**/mock-api', (route) => route.fulfill({ json: [] }))
        await page.route('**/auth/v1/logout', (route) => {
          logoutRequests++
          return route.fulfill({ status: 204 })
        })
        await page.goto('/sign-in')
        await page.evaluate(() => {
          localStorage.setItem('contentstudio.auth.lastEmail', 'dashboard@example.com')
          localStorage.setItem(
            'contentstudio.auth.session',
            JSON.stringify({
              user: { id: 'sign-out-test', user_metadata: { workspace_role: 'developer' } },
              access_token: 'stub-token',
              refresh_token: 'stub-refresh',
              expires_at: Math.floor(Date.now() / 1000) + 3600,
            }),
          )
        })
        await page.goto('/')
        const dashboard = page.getByRole('heading', { name: 'Home', exact: true })
        await expect(dashboard).toBeVisible()
        const help = page.getByRole('button', { name: 'Open help' })
        await expect(page.locator('.sign-out-button')).toHaveCount(0)
        await expect(help).toBeInViewport()
        if (mobile) {
          await help.click()
          await expect(page.getByRole('dialog', { name: 'ContentStudio help' })).toBeVisible()
          await page.getByRole('button', { name: 'Close help' }).click()
        }

        const footerLinks = page.getByRole('contentinfo').getByRole('link')
        await footerLinks.last().scrollIntoViewIfNeeded()
        for (const link of await footerLinks.all()) await link.click({ trial: true })

        const confirmation = page.getByRole('dialog', { name: 'Sign out?' })
        const navigation = page.getByRole('navigation', { name: 'Main navigation' })
        const openNavigation = page.getByRole('button', { name: 'Open navigation' })
        if (mobile) await openNavigation.click()
        await navigation.getByRole('link', { name: 'Settings', exact: true }).click()
        const settings = page.getByRole('main')
        const account = settings.locator('section').last()
        await expect(account.getByRole('heading', { name: 'Account', exact: true })).toBeVisible()
        const settingsSignOut = settings.getByRole('button', { name: 'Sign out', exact: true })
        await expect(settingsSignOut).toBeInViewport()
        await settingsSignOut.click()
        await expect(confirmation.getByText('Are you sure you want to sign out?')).toBeVisible()
        await confirmation.getByRole('button', { name: 'Cancel' }).click()
        await expect(settingsSignOut).toBeVisible()
        expect(logoutRequests).toBe(0)

        await settingsSignOut.click()
        await confirmation.getByRole('button', { name: 'Sign out', exact: true }).click()
        await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible()
        await expect(page.getByRole('textbox', { name: 'Email address' })).toBeVisible()
        expect(await page.evaluate(() => localStorage.getItem('contentstudio.auth.session'))).toBeNull()
        await expect(page.locator('.sign-out-button')).toHaveCount(0)
        expect(logoutRequests).toBe(1)
      })
    }
  })
}
