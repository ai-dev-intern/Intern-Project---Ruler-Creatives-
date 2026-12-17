import { expect, test, type Page } from '@playwright/test'
import type { Draft, Publication } from '../src/types/content'

const userId = '00000000-0000-4000-8000-000000000101'
test.setTimeout(60_000)

async function hostPosterDrafts(page: Page, role: 'developer' | 'business') {
  const blobs = new Map<string, Buffer>()
  const drafts = new Map<string, Draft>()
  const history: Publication[] = []
  const approvals: Draft[] = []
  let failNextDraftSave = false
  await page.addInitScript(
    ({ role, userId }) => {
      localStorage.setItem(
        'contentstudio.auth.session',
        JSON.stringify({
          user: { id: userId, user_metadata: { workspace_role: role } },
          access_token: 'poster-user-jwt',
          refresh_token: 'stub-refresh',
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        }),
      )
    },
    { role, userId },
  )
  await page.route('**/storage/v1/object/**', async (route) => {
    const request = route.request()
    const headers = request.headers()
    expect(headers.authorization).toBe('Bearer poster-user-jwt')
    expect(headers.apikey).toBe('test-public-key')
    const path = new URL(request.url()).pathname
    expect(path).toMatch(new RegExp('/poster-assets/' + userId + '/[0-9a-f]{64}[.]png$'))
    const key = path.split('/').at(-1)!
    if (request.method() === 'POST') {
      expect(headers['x-upsert']).toBe('false')
      blobs.set(key, request.postDataBuffer()!)
      return route.fulfill({ json: { Key: key } })
    }
    expect(path).toContain('/object/authenticated/')
    return route.fulfill({ contentType: 'image/png', body: blobs.get(key)! })
  })
  await page.route('**/mock-api', async (route) => {
    const { method, path, body } = route.request().postDataJSON()
    if (path === '/platforms') {
      return route.fulfill({
        json: [
          {
            id: 'wp',
            platform: 'blog',
            name: 'WordPress test site',
            detail: 'WordPress',
            connected: true,
          },
        ],
      })
    }
    if (path === '/drafts' && method === 'GET') return route.fulfill({ json: [...drafts.values()] })
    if (path === '/drafts' || path.startsWith('/content/')) {
      if (path === '/drafts' && failNextDraftSave) {
        failNextDraftSave = false
        return route.fulfill({ status: 503, json: { error: 'Could not save the draft.' } })
      }
      drafts.set(body.id, body)
      return route.fulfill({ json: body })
    }
    if (path === '/approval') {
      approvals.push(body.draft)
      return route.fulfill({ json: { approved: true } })
    }
    if (path === '/publishing') {
      const draft: Draft = body.draft
      expect(draft.selected).toEqual(['blog'])
      expect(draft.versions.blog.posterAsset).toBe(approvals.at(-1)?.versions.blog.posterAsset)
      const png = blobs.get(draft.versions.blog.posterAsset!)!
      expect(png.readUInt32BE(16)).toBe(1080)
      expect(png.readUInt32BE(20)).toBe(1350)
      history.push({
        id: 'wp-result',
        platform: 'blog',
        status: 'Published',
        title: draft.versions.blog.title,
        date: new Date().toISOString(),
        accountId: 'wp',
        engagement: 0,
      })
      return route.fulfill({ json: { publications: history, savedAsDraft: false } })
    }
    if (path === '/publishing/history') return route.fulfill({ json: history })
    return route.fulfill({ json: [] })
  })
  return {
    blobs,
    drafts,
    failNextDraftSave: () => {
      failNextDraftSave = true
    },
  }
}

test('shows a clear error when an attached poster cannot be saved to the post', async ({
  page,
}) => {
  const { failNextDraftSave } = await hostPosterDrafts(page, 'developer')
  await page.goto('/create')
  await page.getByRole('checkbox', { name: 'LinkedIn' }).check()
  await page.getByRole('button', { name: 'Create poster' }).click()
  await page.getByLabel('Headline').fill('Attachment error test')
  failNextDraftSave()
  await page.getByRole('button', { name: 'Save and attach' }).click()
  await expect(page.getByRole('alert')).toContainText(
    'Could not attach the poster to this post. Could not save the draft.',
  )
  await expect(page.getByRole('dialog', { name: 'Create poster' })).toBeVisible()
})

test('uses private hosted storage and sends the approved WordPress poster reference', async ({
  page,
}) => {
  await hostPosterDrafts(page, 'developer')
  await page.goto('/create')
  await page.getByRole('checkbox', { name: 'Blog' }).check()
  await page.getByRole('checkbox', { name: 'Reddit' }).uncheck()
  await page.getByRole('checkbox', { name: 'LinkedIn' }).uncheck()
  await page.getByLabel('Article title', { exact: true }).fill('A WordPress article')
  await page.getByLabel('Article body').fill('This article has a separate body.')
  await page.getByRole('button', { name: 'Create poster' }).click()
  await page.getByLabel('Headline').fill('A featured image')
  await page.getByRole('button', { name: 'Save and attach' }).click()
  await expect(page.getByRole('img', { name: 'Attached poster' }).first()).toBeVisible()
  await expect(page.getByRole('img', { name: /contentstudio-poster\.(png|jpg)/ })).toBeVisible()
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await page.getByRole('checkbox', { name: /I reviewed/ }).check()
  await page.getByRole('button', { name: 'Confirm publish' }).click()
  await expect(page).toHaveURL(/\/history$/)
  await expect(page.getByText('A WordPress article')).toBeVisible()
})

test('Business drafts attach posters to Facebook and Instagram and save separately for Shorts', async ({
  page,
}) => {
  const { drafts } = await hostPosterDrafts(page, 'business')
  await page.goto('/create')
  await page.getByRole('checkbox', { name: 'Facebook' }).check()
  await page.getByRole('tab', { name: 'Facebook' }).click()
  await page.getByLabel('Post text').fill('Facebook caption')
  await page.getByRole('button', { name: 'Create poster' }).click()
  await page.getByLabel('Headline').fill('A business poster')
  await page.getByRole('button', { name: 'Save and attach' }).click()
  await expect(page.getByText('Poster attached to this post')).toBeVisible()
  await page.getByRole('checkbox', { name: 'Instagram' }).check()
  await page.getByRole('tab', { name: 'Instagram' }).click()
  await page.getByRole('button', { name: 'Edit poster' }).click()
  await page.getByLabel('Attach poster to this post').check()
  await page.getByRole('button', { name: 'Save and attach' }).click()
  await expect(page.getByText('Poster attached to this post')).toBeVisible()
  await page.getByRole('checkbox', { name: 'YouTube Shorts' }).check()
  await page.getByRole('tab', { name: 'YouTube Shorts' }).click()
  await page.getByRole('button', { name: 'Edit poster' }).click()
  await expect(
    page.getByRole('dialog').getByText('YouTube Shorts requires video.', { exact: false }),
  ).toBeVisible()
  await expect(page.getByLabel('Attach poster to this post')).toHaveCount(0)
  await page.getByRole('button', { name: 'Save poster to draft' }).click()
  await expect(page.getByText('Poster saved with the draft', { exact: true })).toBeVisible()
  const draft = [...drafts.values()][0]
  expect(draft.business?.posts.facebook?.body).toBe('Facebook caption')
  expect(draft.business?.posts.facebook?.posterAsset).toBe(draft.poster?.asset)
  expect(draft.business?.posts.facebook?.media).toMatch(/^data:image\/(png|jpeg);base64,/)
  expect(draft.business?.posts.facebook?.mediaName).toMatch(/^contentstudio-poster\.(png|jpg)$/)
  expect(draft.business?.posts.instagram?.posterAsset).toBe(draft.poster?.asset)
  expect(draft.business?.posts.instagram?.media).toMatch(/^data:image\/(png|jpeg);base64,/)
  expect(draft.business?.posts['youtube-shorts']?.posterAsset).toBeUndefined()
})
