import { expect, test, type Page } from '@playwright/test'

const greeting =
  'Hi! I can help you create descriptions, save drafts, or schedule a post. What would you like to do?'

async function setSession(page: Page, id: string) {
  await page.evaluate(
    (userId) =>
      localStorage.setItem(
        'contentstudio.auth.session',
        JSON.stringify({
          user: { id: userId, user_metadata: { workspace_role: 'developer' } },
          access_token: 'mock-' + userId,
          refresh_token: 'mock-refresh',
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        }),
      ),
    id,
  )
}

test('visitor greeting, keyboard controls, typing, and account-scoped history', async ({
  page,
}) => {
  let resolveReply!: () => void
  const waitForReply = new Promise<void>((resolve) => {
    resolveReply = resolve
  })
  await page.route('**/mock-api', async (route) => {
    const request = route.request().postDataJSON()
    if (request.path !== '/help') return route.fulfill({ json: [] })
    expect(route.request().headers().authorization).toBe('Bearer mock-first')
    expect(request.body).toEqual({ message: 'How do I save a draft?', history: [] })
    await waitForReply
    return route.fulfill({ json: { answer: 'Use Save draft to save explicitly.' } })
  })
  await page.goto('/sign-in')
  const launcher = page.getByRole('button', { name: 'Open help' })
  await launcher.focus()
  await page.keyboard.press('Enter')
  const panel = page.getByRole('dialog', { name: 'ContentStudio help' })
  await expect(panel.getByText(greeting)).toBeVisible()
  await expect(panel.getByRole('link', { name: 'Sign in to ask a question' })).toBeVisible()
  await expect(panel.getByLabel('Ask a question')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(launcher).toBeFocused()

  await setSession(page, 'first')
  await page.goto('/create')
  await launcher.click()
  const input = panel.getByLabel('Ask a question')
  await expect(input).toBeFocused()
  await input.fill('How do I save a draft?')
  await input.press('Enter')
  await expect(panel.getByRole('status')).toHaveText('Help is typing')
  await expect(page.locator('.help-mascot')).toHaveAttribute('data-state', 'thinking')
  await panel.getByRole('button', { name: 'Close help' }).click()
  await expect(launcher).toBeFocused()
  await launcher.click()
  await expect(panel.getByRole('status')).toHaveText('Help is typing')
  resolveReply()
  await expect(panel.getByText('Use Save draft to save explicitly.')).toBeVisible()
  await page.getByRole('button', { name: 'Minimize help' }).click()
  await launcher.click()
  await expect(panel.getByText('Use Save draft to save explicitly.')).toBeVisible()

  await page.reload()
  await launcher.click()
  await expect(panel.getByText('Use Save draft to save explicitly.')).toBeVisible()
  await setSession(page, 'second')
  await page.reload()
  await launcher.click()
  await expect(panel.getByText(greeting)).toBeVisible()
  await expect(panel.getByText('Use Save draft to save explicitly.')).toHaveCount(0)

  await setSession(page, 'first')
  await page.reload()
  await launcher.click()
  await expect(panel.getByText('Use Save draft to save explicitly.')).toBeVisible()
  await panel.getByRole('button', { name: 'Clear chat' }).click()
  await page.reload()
  await launcher.click()
  await expect(panel.getByText('Use Save draft to save explicitly.')).toHaveCount(0)
})

test('keeps descriptions and chat input when hosted AI is unavailable', async ({ page }) => {
  const message = 'AI is temporarily unavailable. Please try again shortly.'
  await page.route('**/mock-api', async (route) => {
    const request = route.request().postDataJSON()
    if (request.path === '/help') return route.fulfill({ status: 503, json: { error: message } })
    if (request.path === '/ai/description') {
      expect(request.body).toMatchObject({
        action: 'generate',
        style: 'normal',
        platform: 'linkedin',
      })
      return route.fulfill({ status: 503, json: { error: message } })
    }
    return route.fulfill({ json: request.body ?? [] })
  })
  await page.goto('/sign-in')
  await setSession(page, 'writer')
  await page.goto('/create')
  await page.getByLabel('Paste your content or idea').fill('We have started weekly planning.')
  await page.getByRole('checkbox', { name: 'LinkedIn' }).check()
  await page.getByLabel('Main post').fill('Keep this description.')
  await page.getByRole('button', { name: 'Generate Description', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible()
  await expect(page.getByLabel('Main post')).toHaveValue('Keep this description.')
  await page.getByRole('button', { name: 'Use template' }).click()
  await expect(page.getByLabel('Description suggestion')).toHaveValue(
    'We have started weekly planning.',
  )
  await expect(page.getByLabel('Main post')).toHaveValue('Keep this description.')

  await page.getByRole('button', { name: 'Open help' }).click()
  const panel = page.getByRole('dialog', { name: 'ContentStudio help' })
  const input = panel.getByLabel('Ask a question')
  await input.fill('How do I save my draft?')
  await input.press('Enter')
  await expect(panel.getByRole('alert')).toHaveText(message)
  await expect(input).toHaveValue('How do I save my draft?')
  await expect(panel.getByRole('button', { name: 'Send question' })).toBeEnabled()
})
