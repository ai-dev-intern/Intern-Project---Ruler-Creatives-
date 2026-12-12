import { expect, test } from '@playwright/test'
import type { Draft } from '../src/types/content'

test('creates an account, guides invalid logins, and remembers a successful session', async ({
  page,
}) => {
  const email = 'creator@example.com'
  const password = 'example-password'
  const session = {
    access_token: 'test-access',
    refresh_token: 'test-refresh',
    expires_in: 3600,
    user: { id: 'creator-id', email, user_metadata: { username: 'creator' } },
  }
  const savedDrafts: Draft[] = []
  await page.route('**/mock-api', (route) => {
    const { path, method, body } = route.request().postDataJSON()
    if (path === '/drafts' && method === 'POST') {
      savedDrafts.push(body)
      return route.fulfill({ json: body })
    }
    if (path === '/analytics') {
      return route.fulfill({
        json: {
          draftCount: savedDrafts.length,
          connectedCount: 0,
          history: [
            {
              id: 'old-post',
              platform: 'linkedin',
              status: 'Published',
              engagement: 1,
              date: '2026-12-11T00:00:00Z',
            },
          ],
        },
      })
    }
    return route.fulfill({ json: path === '/drafts' ? savedDrafts : [] })
  })
  await page.route('**/auth/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname.endsWith('/signup')) {
      expect(url.searchParams.get('redirect_to')).toMatch(/\/auth\/callback$/)
      expect(request.postDataJSON()).toEqual({
        email,
        password,
        data: { username: 'creator', full_name: 'creator' },
      })
      return route.fulfill({ json: session.user })
    }
    if (url.pathname.endsWith('/resend')) {
      expect(request.postDataJSON()).toEqual({ email, type: 'signup' })
      return route.fulfill({ json: {} })
    }
    if (url.pathname.endsWith('/verify')) {
      const data = request.postDataJSON()
      expect(data).toMatchObject({ email, type: 'email' })
      if (data.token !== '012345') {
        return route.fulfill({ status: 403, json: { error_code: 'otp_expired' } })
      }
      return route.fulfill({ json: session })
    }
    if (url.pathname.endsWith('/logout')) return route.fulfill({ status: 204 })
    if (url.pathname.endsWith('/user') && request.method() === 'PUT') {
      const { data } = request.postDataJSON()
      session.user.user_metadata = { ...session.user.user_metadata, ...data }
      return route.fulfill({ json: session.user })
    }
    expect(url.searchParams.get('grant_type')).toBe('password')
    if (request.postDataJSON().password !== password) {
      return route.fulfill({ status: 400, json: { error_code: 'invalid_credentials' } })
    }
    return route.fulfill({ json: session })
  })

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('incorrect-password')
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Invalid email or password.')
  await page.getByRole('button', { name: 'Create a new account' }).click()

  await page.getByLabel('Username', { exact: true }).fill('creator')
  await expect(page.getByLabel('Email address')).toHaveValue(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeVisible()
  await expect(page.getByLabel('Email address')).toHaveValue(email)
  const code = page.getByLabel('Verification code')
  await code.fill('111111')
  await page.getByRole('button', { name: 'Verify email' }).click()
  await expect(page.getByRole('alert')).toContainText('invalid or has expired')
  await code.clear()
  await page.getByRole('button', { name: 'Resend code' }).click()
  await expect(
    page.getByRole('status').filter({ hasText: 'a new code is on its way' }),
  ).toBeVisible()
  await code.fill('012345')
  await page.getByRole('button', { name: 'Verify email' }).click()
  const rolePrompt = page.getByRole('heading', { name: 'How will you use ContentStudio?' })
  await expect(rolePrompt).toBeVisible()
  await expect(page.getByRole('button', { name: 'Business owner', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Developer', exact: true }).click()
  const dashboard = page.getByRole('heading', { name: 'Dashboard', exact: true })
  const navigation = page.getByRole('navigation', { name: 'Main navigation' })
  await expect(dashboard).toBeVisible()
  await page.reload()
  await expect(dashboard).toBeVisible()
  const developerLinks = await navigation.getByRole('link').allTextContents()
  expect(developerLinks).toContain('Create Post')
  await navigation.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByLabel('LinkedIn character limit')).toHaveCount(0)
  await expect(page.getByLabel('Username')).toHaveValue('creator')
  await page.getByLabel('Username').fill('Dev creator')
  await page.getByRole('button', { name: 'Save username' }).click()
  await expect(page.getByText('Username updated.')).toBeVisible()
  await navigation.getByRole('link', { name: 'To-do List', exact: true }).click()
  await page.getByRole('button', { name: 'Add task' }).click()
  const taskForm = page.getByRole('dialog', { name: 'Add a post task' })
  await taskForm.getByLabel('Post topic').fill('Developer-only task')
  await taskForm.getByRole('button', { name: 'Add task' }).click()
  await expect(page.getByText('Developer-only task', { exact: true })).toBeVisible()
  await navigation.getByRole('link', { name: 'Dashboard', exact: true }).click()
  await expect(dashboard).toBeVisible()

  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Sign out?' })
    .getByRole('button', { name: 'Sign out' })
    .click()
  await expect(page.getByRole('heading', { name: 'Log in', exact: true })).toBeVisible()
  await expect(page.getByLabel('Email address')).toHaveValue(email)
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('')
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(rolePrompt).toBeVisible()
  await page.getByRole('button', { name: 'Business owner', exact: true }).click()
  await expect(dashboard).toBeVisible()
  expect(await navigation.getByRole('link').allTextContents()).toEqual(developerLinks)
  await expect(page.getByRole('heading', { name: 'Welcome back, creator.' })).toBeVisible()
  await navigation.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByLabel('LinkedIn character limit')).toHaveCount(0)
  await expect(page.getByLabel('Username')).toHaveValue('creator')
  await page.getByLabel('Username').fill('Business creator')
  await page.getByRole('button', { name: 'Save username' }).click()
  await expect(page.getByText('Username updated.')).toBeVisible()
  expect(session.user.user_metadata).toMatchObject({
    developer_username: 'Dev creator',
    business_username: 'Business creator',
  })
  await navigation.getByRole('link', { name: 'To-do List', exact: true }).click()
  await expect(page.getByText('No open tasks')).toBeVisible()
  await expect(page.getByText('Developer-only task', { exact: true })).toHaveCount(0)
  await navigation.getByRole('link', { name: 'Dashboard', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Welcome back, Business creator.' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Social channels' })).toHaveCount(0)
  await navigation.getByRole('link', { name: 'Connected Platforms', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Connected Platforms' })).toBeVisible()
  const channels = page.getByRole('region', { name: 'Social channels' })
  for (const name of ['Facebook', 'Instagram', 'YouTube Shorts']) {
    await expect(channels.getByRole('heading', { name, exact: true })).toBeVisible()
    await expect(channels.getByRole('link', { name: name + ' setup guide' })).toBeVisible()
  }
  await expect(channels.getByText('Setup required')).toHaveCount(3)
  await expect(page.getByText(/reddit|wordpress|\bblog\b/i)).toHaveCount(0)
  await navigation.getByRole('link', { name: 'Create Post', exact: true }).click()
  await expect(page).toHaveURL(/\/create$/)
  await expect(page.getByRole('heading', { name: 'Create Post', exact: true })).toBeVisible()
  for (const name of ['LinkedIn', 'Reddit', 'Blog']) {
    await expect(page.getByRole('checkbox', { name, exact: true })).toHaveCount(0)
  }
  await page.getByLabel('Your idea').fill('Launch campaign')
  await page.getByRole('checkbox', { name: 'Facebook', exact: true }).check()
  await page.getByLabel('Post text').fill('Meet our new product.')
  await page.getByRole('checkbox', { name: 'Instagram', exact: true }).check()
  await page.getByLabel('Caption').fill('Something new is here.')
  await page.getByRole('checkbox', { name: 'YouTube Shorts', exact: true }).check()
  await page.getByLabel('Video title').fill('A quick product tour')
  await page.getByLabel('Description', { exact: true }).fill('See the new product in action.')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByText('Draft saved.')).toBeVisible()
  expect(savedDrafts[0].business?.selected).toEqual(['facebook', 'instagram', 'youtube-shorts'])
  await navigation.getByRole('link', { name: 'Drafts', exact: true }).click()
  await page.getByRole('link', { name: 'Launch campaign' }).click()
  await expect(page.getByLabel('Post text')).toHaveValue('Meet our new product.')
  await page.getByRole('button', { name: 'Instagram', exact: true }).click()
  await expect(page.getByLabel('Caption')).toHaveValue('Something new is here.')
  await page.getByRole('button', { name: 'YouTube Shorts', exact: true }).click()
  await expect(page.getByLabel('Video title')).toHaveValue('A quick product tour')

  await navigation.getByRole('link', { name: 'Smart Studio', exact: true }).click()
  for (const name of ['Facebook', 'Instagram', 'YouTube Shorts']) {
    await expect(page.getByRole('checkbox', { name, exact: true })).toBeChecked()
  }
  await expect(page.getByRole('checkbox', { name: 'LinkedIn', exact: true })).toHaveCount(0)
  await page.getByRole('checkbox', { name: 'Instagram', exact: true }).uncheck()
  await expect(page.getByRole('heading', { name: 'Interview-to-Post' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Continue to Create Post' }).click()
  await expect(page.getByRole('heading', { name: 'Create Post', exact: true })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Facebook', exact: true })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Instagram', exact: true })).not.toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'YouTube Shorts', exact: true })).toBeChecked()

  await navigation.getByRole('link', { name: 'Analytics', exact: true }).click()
  const distribution = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Platform Distribution' }) })
  for (const name of ['Facebook', 'Instagram', 'YouTube Shorts']) {
    await expect(distribution.getByText(name)).toBeVisible()
  }
  await expect(distribution.getByText(/LinkedIn|Reddit|Blog/)).toHaveCount(0)
  await expect(distribution.getByLabel('0 published posts')).toBeVisible()
})

test('shows the GitHub login in the dashboard, sidebar, and settings', async ({ page }) => {
  await page.route('**/mock-api', (route) => route.fulfill({ json: [] }))
  const user = {
    id: 'github-creator',
    app_metadata: { provider: 'github' },
    user_metadata: {
      full_name: 'Sample Full Name',
      user_name: 'github-creator',
      developer_username: '',
    },
  }
  await page.route('**/auth/v1/user', (route) => {
    if (route.request().method() === 'PUT') {
      expect(route.request().postDataJSON()).toEqual({
        data: { developer_username: 'studio-creator' },
      })
      user.user_metadata.developer_username = 'studio-creator'
    }
    return route.fulfill({ json: user })
  })

  await page.goto(
    '/auth/callback#access_token=test-github&refresh_token=test-refresh&expires_in=3600',
  )
  await page.getByRole('button', { name: 'Developer', exact: true }).click()
  const greeting = page.getByRole('heading', { name: 'Welcome back, github-creator.' })
  await expect(greeting).toBeVisible()
  await expect(page.getByRole('link', { name: /github-creator.*Developer/i })).toBeVisible()
  await page.reload()
  await expect(greeting).toBeVisible()
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  const username = page.getByLabel('Username')
  await expect(username).toHaveValue('github-creator')
  await username.fill('studio-creator')
  await page.getByRole('button', { name: 'Save username' }).click()
  await expect(page.getByText('Username updated.')).toBeVisible()
  await expect(page.getByRole('link', { name: /studio-creator.*Developer/i })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Change password on GitHub' })).toBeVisible()
  await page.reload()
  await expect(username).toHaveValue('studio-creator')
  let logoutRequests = 0
  await page.route('**/auth/v1/logout', (route) => {
    logoutRequests++
    return route.fulfill({ status: 204 })
  })
  const desktopViewport = page.viewportSize()!
  const main = page.getByRole('main')
  const signOutSection = main.locator('section').last()
  const settingsSignOut = signOutSection.getByRole('button', { name: 'Sign out', exact: true })
  const confirmation = page.getByRole('dialog', { name: 'Sign out?' })
  await expect(page.locator('.sign-out-button')).toBeVisible()
  for (const viewport of [desktopViewport, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport)
    await expect(main.getByRole('heading', { name: 'Sign out', exact: true })).toHaveCount(1)
    await expect(signOutSection.getByRole('heading', { name: 'Sign out' })).toBeVisible()
    await settingsSignOut.scrollIntoViewIfNeeded()
    await expect(settingsSignOut).toBeInViewport()
    await settingsSignOut.click()
    await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(confirmation).toBeHidden()
    await expect(page).toHaveURL(/\/settings$/)
    await expect(username).toHaveValue('studio-creator')
    expect(logoutRequests).toBe(0)
  }
  await settingsSignOut.click()
  await page
    .getByRole('dialog', { name: 'Sign out?' })
    .getByRole('button', { name: 'Sign out' })
    .click()
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
  await expect(settingsSignOut).toHaveCount(0)
  expect(logoutRequests).toBe(1)
  await page.setViewportSize(desktopViewport)
  await page.goto(
    '/auth/callback#access_token=test-github&refresh_token=test-refresh&expires_in=3600',
  )
  await page.getByRole('button', { name: 'Business owner', exact: true }).click()
  await expect(greeting).toBeVisible()
  await expect(page.getByRole('link', { name: /github-creator.*Business owner/i })).toBeVisible()
})

test('shows email account settings and completes password recovery', async ({ page }) => {
  const email = 'creator@example.com'
  const user = {
    id: 'creator',
    email,
    email_confirmed_at: '2026-12-11T00:00:00Z',
    app_metadata: { provider: 'email' },
    user_metadata: { username: 'creator' },
  }
  await page.route('**/mock-api', (route) => route.fulfill({ json: [] }))
  await page.route('**/auth/v1/recover?*', async (route) => {
    expect(route.request().postDataJSON()).toEqual({ email })
    expect(new URL(route.request().url()).searchParams.get('redirect_to')).toMatch(
      /\/auth\/callback$/,
    )
    await route.fulfill({ json: {} })
  })
  await page.route('**/auth/v1/token?grant_type=password', async (route) => {
    const credentials = route.request().postDataJSON()
    expect(credentials.email).toBe(email)
    if (credentials.password !== 'new-contentstudio-password') {
      return route.fulfill({ status: 400, json: { error_code: 'invalid_credentials' } })
    }
    return route.fulfill({ json: { user } })
  })
  await page.route('**/auth/v1/user', async (route) => {
    if (route.request().method() === 'PUT') {
      expect(route.request().headers().authorization).toBe('Bearer recovery-token')
      const attributes = route.request().postDataJSON()
      if (attributes.current_password) {
        expect(attributes).toEqual({
          current_password: 'new-contentstudio-password',
          password: 'changed-contentstudio-password',
        })
      } else {
        expect(attributes).toEqual({ password: 'new-contentstudio-password' })
      }
    }
    await route.fulfill({ json: user })
  })
  await page.goto('/sign-in')
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await page.getByLabel('Email address').fill(email)
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(page.getByRole('status')).toContainText('If an account exists')
  await page.goto(
    '/auth/callback#access_token=recovery-token&refresh_token=test-refresh&type=recovery',
  )
  await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible()
  await page.reload()
  await page.getByLabel('New password', { exact: true }).fill('new-contentstudio-password')
  await page.getByLabel('Confirm new password').fill('wrong-password')
  await page.getByRole('button', { name: 'Save new password' }).click()
  await expect(page.getByRole('alert')).toContainText('The passwords must match')
  await page.getByLabel('Confirm new password').fill('new-contentstudio-password')
  await page.getByRole('button', { name: 'Save new password' }).click()
  await page.getByRole('button', { name: 'Business owner', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible()

  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'Account & security' })).toBeVisible()
  await expect(page.getByLabel('Email address')).toHaveValue(email)
  await expect(page.getByLabel('Username')).toHaveValue('creator')
  await expect(page.getByText('Verified', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Send password reset link' }).click()
  await expect(page.getByText('Check your inbox for a password reset link.')).toBeVisible()
  await page.getByRole('button', { name: 'Change password', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Change password' })
  await dialog.getByLabel('Current password').fill('incorrect-password')
  await dialog.getByLabel('New password', { exact: true }).fill('changed-contentstudio-password')
  await dialog.getByLabel('Confirm new password').fill('changed-contentstudio-password')
  await dialog.getByRole('button', { name: 'Save new password' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Invalid email or password')
  await dialog.getByLabel('Current password').fill('new-contentstudio-password')
  await dialog.getByRole('button', { name: 'Save new password' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Password changed.')).toBeVisible()
})
