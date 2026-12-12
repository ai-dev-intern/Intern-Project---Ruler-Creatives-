import { expect, test } from '@playwright/test'

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
]) {
  test(`demo Settings ends with disabled Sign out at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('/settings')
    const main = page.getByRole('main')
    const signOutSection = main.locator('section').last()
    await expect(main.getByRole('heading', { name: 'Sign out', exact: true })).toHaveCount(1)
    await expect(signOutSection.getByRole('heading', { name: 'Sign out' })).toBeVisible()
    await signOutSection.scrollIntoViewIfNeeded()
    await expect(
      signOutSection.getByText('This workspace has no signed-in account.', { exact: true }),
    ).toBeInViewport()
    const signOut = signOutSection.getByRole('button', { name: 'Sign out', exact: true })
    await expect(signOut).toBeInViewport()
    await expect(signOut).toBeDisabled()
  })
}
