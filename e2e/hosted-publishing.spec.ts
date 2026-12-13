import { expect, test, type Page } from '@playwright/test'
import type { Draft, Publication } from '../src/types/content'

const draftMessage =
  'Saved as draft. Connect an account with publishing permission to publish this post.'
const legacySimulation: Publication = {
  id: 'old-simulation',
  title: 'Older LinkedIn simulation',
  platform: 'linkedin',
  status: 'Published',
  date: '2026-12-10T10:00:00Z',
  accountId: '',
  engagement: 0,
  simulated: true,
}

async function stubGateway(page: Page) {
  const drafts = new Map<string, Draft>()
  const history = [legacySimulation]
  const approvals: Draft['selected'][] = []
  const publishing: Draft['selected'][] = []
  const gateway = {
    approvals,
    publishing,
    history,
    saveError: '',
    publishFormat: 'legacy',
  }
  await page.addInitScript(() => {
    localStorage.setItem(
      'contentstudio.auth.session',
      JSON.stringify({
        user: { id: 'publisher-test', user_metadata: { workspace_role: 'developer' } },
        access_token: 'stub-token',
        refresh_token: 'stub-refresh',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      }),
    )
  })
  await page.route('**/mock-api', async (route) => {
    const { method, path, body } = route.request().postDataJSON()
    if (path === '/platforms') {
      return route.fulfill({
        json: [
          { id: 'preview-linkedin', platform: 'linkedin', name: 'LinkedIn preview', connected: false },
          { id: 'wordpress-test', platform: 'blog', name: 'WordPress stub', detail: 'WordPress', connected: true },
        ],
      })
    }
    if (path === '/drafts' && method === 'GET')
      return route.fulfill({ json: [...drafts.values()] })
    if (path === '/drafts' || path.startsWith('/content/')) {
      if (gateway.saveError)
        return route.fulfill({ status: 503, json: { error: gateway.saveError } })
      drafts.set(body.id, body)
      return route.fulfill({ json: body })
    }
    if (path === '/approval') {
      approvals.push(body.draft.selected)
      return route.fulfill({ json: { approved: true } })
    }
    if (path === '/publishing') {
      const draft: Draft = body.draft
      publishing.push(draft.selected)
      if (draft.selected.some((platform) => platform !== 'blog'))
        return route.fulfill({
          status: 429,
          json: { error: 'Daily publication limit reached (3 destinations)' },
        })
      if (gateway.publishFormat === 'malformed')
        return route.fulfill({ json: { publications: [{}], savedAsDraft: false } })
      const post: Publication = {
        id: 'wordpress-result',
        title: draft.versions.blog.title,
        platform: 'blog',
        status: 'Published',
        date: '2026-12-12T10:00:00Z',
        accountId: 'wordpress-test',
        engagement: 0,
      }
      history.push(post)
      return route.fulfill({
        json: gateway.publishFormat === 'legacy' ? [post] : { publications: [post], savedAsDraft: false },
      })
    }
    if (path === '/publishing/history') return route.fulfill({ json: history })
    return route.fulfill({ status: 404, json: { error: 'Unexpected test route: ' + path } })
  })
  return gateway
}

async function fillLinkedIn(page: Page) {
  await page.getByLabel('Paste your content or idea').fill('Hosted draft fallback test')
  await page.getByRole('checkbox', { name: 'LinkedIn' }).check()
  await page.getByRole('checkbox', { name: 'Reddit' }).uncheck()
  await page.getByRole('checkbox', { name: 'Blog' }).uncheck()
  await page.getByLabel('Opening hook').fill('LinkedIn draft from test')
  await page.getByLabel('Main post').fill('The original draft text.')
  await page.getByLabel('Attach image').setInputFiles({
    name: 'test-image.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7i8AAAAASUVORK5CYII=',
      'base64',
    ),
  })
  await expect(page.getByText('test-image.png', { exact: true })).toBeVisible()
}

async function fillBlog(page: Page) {
  await page.getByRole('checkbox', { name: 'Blog' }).check()
  await page.getByRole('group', { name: 'Platform versions' }).getByRole('button', { name: 'Blog' }).click()
  await page.getByLabel('Article title').fill('WordPress publishing test')
  await page.getByLabel('URL slug').fill('wordpress-publishing-test')
  await page.getByLabel('Article body').fill('This article goes to the stub.')
}

async function publish(page: Page) {
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await page.getByRole('checkbox', { name: /I reviewed/ }).check()
  await page.getByRole('button', { name: 'Confirm publish', exact: true }).click()
}

test('disconnected LinkedIn is editable in Drafts and bypasses the legacy quota endpoint', async ({
  page,
}) => {
  const gateway = await stubGateway(page)
  await page.goto('/create')
  await fillLinkedIn(page)
  await publish(page)
  await expect(page).toHaveURL(/\/drafts$/)
  await expect(page.getByText(draftMessage, { exact: true })).toBeVisible()
  expect(gateway.approvals).toEqual([])
  expect(gateway.publishing).toEqual([])

  await page.getByRole('link', { name: 'Hosted draft fallback test' }).click()
  await expect(page.getByRole('checkbox', { name: 'LinkedIn' })).toBeChecked()
  await expect(page.getByLabel('Main post')).toHaveValue('The original draft text.')
  await expect(page.getByText('test-image.png', { exact: true })).toBeVisible()
  await page.getByLabel('Main post').fill('Edited after reopening.')
  await page.getByRole('button', { name: 'Save draft', exact: true }).click()
  await expect(page.getByText('Draft saved.', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Main post')).toHaveValue('Edited after reopening.')

  await page.getByRole('link', { name: 'Publishing History', exact: true }).click()
  await expect(page.getByText('No matching activity')).toBeVisible()
  expect(gateway.history).toEqual([legacySimulation])
})

test('mixed submission saves LinkedIn separately and accepts a legacy Blog publication array', async ({
  page,
}) => {
  const gateway = await stubGateway(page)
  await page.goto('/create')
  await fillLinkedIn(page)
  await fillBlog(page)
  await publish(page)
  await expect(page).toHaveURL(/\/history$/)
  await expect(page.getByText(draftMessage, { exact: true })).toBeVisible()
  await expect(page.getByText('Publishing complete.', { exact: true })).toBeVisible()
  await expect(
    page.locator('.history-row').getByText('WordPress publishing test', { exact: true }),
  ).toBeVisible()
  expect(gateway.approvals).toEqual([['blog']])
  expect(gateway.publishing).toEqual([['blog']])

  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Drafts', exact: true })
    .click()
  await page.getByRole('link', { name: 'Hosted draft fallback test' }).click()
  await expect(page.getByRole('checkbox', { name: 'LinkedIn' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Blog' })).not.toBeChecked()
  await expect(page.getByLabel('Main post')).toHaveValue('The original draft text.')
})

test('failed draft save keeps the mixed post in the composer and sends no publication', async ({
  page,
}) => {
  const gateway = await stubGateway(page)
  gateway.saveError = 'Could not save the draft.'
  await page.goto('/create')
  await fillLinkedIn(page)
  await fillBlog(page)
  await publish(page)
  await expect(page.getByRole('alert')).toHaveText(gateway.saveError)
  await expect(page).toHaveURL(/\/create$/)
  expect(gateway.publishing).toEqual([])
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByLabel('Article body')).toHaveValue('This article goes to the stub.')
  await expect(page.getByRole('checkbox', { name: 'LinkedIn' })).toBeChecked()
  await expect(page.getByText(draftMessage, { exact: true })).toHaveCount(0)
})

test('Blog reports malformed responses and accepts the current result envelope', async ({ page }) => {
  const gateway = await stubGateway(page)
  gateway.publishFormat = 'malformed'
  await page.goto('/create')
  await page.getByRole('checkbox', { name: 'LinkedIn' }).uncheck()
  await page.getByRole('checkbox', { name: 'Reddit' }).uncheck()
  await fillBlog(page)
  await publish(page)
  await expect(page.getByRole('alert')).toHaveText(
    'The server returned an invalid publishing response. Check Publishing History before trying again.',
  )
  await expect(page).toHaveURL(/\/create$/)
  await expect(page.getByText('Publishing complete.', { exact: true })).toHaveCount(0)
  gateway.publishFormat = 'current'
  await page.getByRole('button', { name: 'Confirm publish', exact: true }).click()
  await expect(page).toHaveURL(/\/history$/)
  await expect(
    page.locator('.history-row').getByText('WordPress publishing test', { exact: true }),
  ).toBeVisible()
})
