import { expect, test } from '@playwright/test'

for (const width of [390, 1440])
  test(
    width + ' requests WordPress approval, reviews it, and hides credentials after revocation',
    async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      let status: 'pending' | 'approved' | 'revoked' = 'pending'
      let connected = false
      const hostname = 'blog.example.org'
      const siteUrl = `https://${hostname}`
      await page.addInitScript(() => {
        localStorage.setItem(
          'contentstudio.auth.session',
          JSON.stringify({
            user: { id: 'reviewer', user_metadata: { workspace_role: 'developer' } },
            access_token: 'mock-reviewer',
            refresh_token: 'mock-refresh',
            expires_at: Math.floor(Date.now() / 1000) + 3600,
          }),
        )
      })
      await page.route('**/mock-api', async (route) => {
        const request = route.request().postDataJSON()
        if (request.path === '/platforms/wordpress/site-requests') {
          expect(request.body).toEqual({ siteUrl })
          return route.fulfill({ json: { hostname, siteUrl, status } })
        }
        if (request.path === '/platforms/wordpress/site-reviews') {
          if (request.method === 'GET')
            return route.fulfill({ json: { canReview: true, sites: [{ hostname, status }] } })
          expect(request.body).toMatchObject({ hostname, expectedStatus: status })
          status = request.body.status
          return route.fulfill({ json: { hostname, status } })
        }
        if (request.path === '/platforms/wordpress') {
          expect(status).toBe('approved')
          expect(request.body).toEqual({
            siteUrl,
            username: 'wordpress-author',
            applicationPassword: 'test-password',
          })
          connected = true
          return route.fulfill({ json: { id: 'connected-site' } })
        }
        return route.fulfill({
          json: connected
            ? [
                {
                  id: 'connected-site',
                  platform: 'blog',
                  detail: 'WordPress',
                  name: hostname,
                  connected,
                },
              ]
            : [],
        })
      })

      await page.goto('/integrations')
      await page.getByLabel('WordPress site URL').fill(siteUrl)
      await page.getByRole('button', { name: 'Check site or request approval' }).click()
      await expect(page.getByText(/Approval requested/)).toBeVisible()
      await expect(page.getByLabel('Application password')).toHaveCount(0)

      await page.getByRole('button', { name: 'Approve', exact: true }).click()
      await expect(page.getByText(/Site approved/)).toBeVisible()
      await page.getByLabel('WordPress username').fill('wordpress-author')
      await page.getByLabel('Application password').fill('test-password')
      await page.getByRole('button', { name: 'Connect WordPress site' }).click()
      await expect(page.getByText('WordPress site connected.')).toBeVisible()

      await expect(page.locator('.integration-row').getByText(hostname)).toBeVisible()
      await page.getByRole('button', { name: 'Revoke', exact: true }).click()
      await expect(page.getByText(/Approval was revoked/)).toBeVisible()
      await expect(page.getByLabel('Application password')).toHaveCount(0)
    },
  )
