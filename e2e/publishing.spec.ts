import { expect, test } from '@playwright/test'

test('saves disconnected LinkedIn to Drafts and publishes the selected Blog version', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(() => {
    const key = 'contentstudio.database.v1'
    const db = JSON.parse(localStorage.getItem(key)!)
    db.accounts.find((account: { platform: string }) => account.platform === 'linkedin').connected =
      false
    db.history.push({
      id: 'legacy-linkedin-simulation',
      platform: 'linkedin',
      status: 'Published',
      simulated: true,
      title: 'Older LinkedIn simulation',
    })
    localStorage.setItem(key, JSON.stringify(db))
  })
  await page.goto('/create')
  await page.getByLabel('Your idea').fill('Draft fallback browser check')
  await page.getByRole('checkbox', { name: 'LinkedIn' }).check()
  await page.getByLabel('Opening hook').fill('LinkedIn draft browser check')
  await page.getByLabel('Main post').fill('This post should stay editable.')
  await page.getByLabel('Attach image').setInputFiles({
    name: 'draft-image.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7i8AAAAASUVORK5CYII=',
      'base64',
    ),
  })
  await expect(page.getByText('draft-image.png')).toBeVisible()
  await page.getByRole('checkbox', { name: 'Blog' }).check()
  await page.getByLabel('Article title').fill('Blog publish browser check')
  await page.getByLabel('URL slug').fill('blog-publish-browser-check')
  await page.getByLabel('Article body').fill('This article should publish normally.')
  await page.getByRole('button', { name: 'Simulate publish' }).click()
  await page.getByRole('checkbox', { name: /I reviewed/ }).check()
  await page.getByRole('button', { name: 'Confirm simulated publish' }).click()

  await expect(
    page.getByText(
      'Saved as draft. Connect an account with publishing permission to publish this post.',
    ),
  ).toBeVisible()
  const blog = page.locator('.history-row').filter({ hasText: 'Blog publish browser check' })
  await expect(blog.getByText('Simulated published')).toBeVisible()
  await expect(page.getByText('LinkedIn draft browser check')).toHaveCount(0)
  await expect(page.getByText('Older LinkedIn simulation')).toHaveCount(0)
  await page.getByRole('link', { name: 'Drafts', exact: true }).click()
  await page.getByRole('link', { name: 'Draft fallback browser check' }).click()
  await expect(page.getByRole('checkbox', { name: 'LinkedIn' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Blog' })).not.toBeChecked()
  await expect(page.getByLabel('Main post')).toHaveValue('This post should stay editable.')
  await expect(page.getByText('draft-image.png')).toBeVisible()
  await page.getByLabel('Main post').fill('This draft was edited after reopening.')
  await page.getByRole('button', { name: 'Save draft', exact: true }).click()
  await expect(page.getByText('Draft saved.', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Main post')).toHaveValue('This draft was edited after reopening.')

  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'contentstudio.database.v1') throw new Error('Could not save the draft.')
      original.call(this, key, value)
    }
  })
  await page.getByRole('button', { name: 'Simulate publish' }).click()
  await page.getByRole('checkbox', { name: /I reviewed/ }).check()
  await page.getByRole('button', { name: 'Confirm simulated publish' }).click()
  await expect(page.getByRole('alert')).toHaveText('Could not save the draft.')
  await expect(page).toHaveURL(/\/create\?draft=/)

  await page.reload()
  await page.getByRole('button', { name: 'Simulate publish' }).click()
  await page.getByRole('checkbox', { name: /I reviewed/ }).check()
  await page.getByRole('button', { name: 'Confirm simulated publish' }).click()
  await expect(page).toHaveURL(/\/drafts$/)
  await expect(page.getByText('Simulated publishing complete.')).toHaveCount(0)
})

test('dashboard to independent versions and simulated publishing', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Publishing Activity' })).toBeVisible()
  await page.getByRole('link', { name: 'Create Post', exact: true }).first().click()
  await page
    .getByLabel('Your idea')
    .fill(
      'I simplified code review by introducing a short checklist. Our next step is documenting trade-offs.',
    )
  await page.getByRole('checkbox', { name: 'LinkedIn' }).check()
  await page.getByRole('checkbox', { name: 'Reddit' }).check()
  await page.getByRole('checkbox', { name: 'Blog' }).check()
  await page.getByRole('button', { name: 'Generate content', exact: true }).click()
  const tabs = page.getByRole('group', { name: 'Platform versions' })
  await expect(page.getByLabel('Article title')).toHaveValue(/I simplified/)
  await tabs.getByRole('button', { name: 'LinkedIn' }).click()
  await page.getByLabel('Opening hook').fill('My independently edited LinkedIn hook')
  await tabs.getByRole('button', { name: 'Reddit' }).click()
  await expect(page.getByLabel('Post title')).toHaveValue(/I simplified/)
  await page.getByLabel('Post title').fill('How do you keep code reviews focused?')
  await tabs.getByRole('button', { name: 'Blog' }).click()
  await expect(page.getByLabel('Article title')).toHaveValue(/I simplified/)
  await tabs.getByRole('button', { name: 'LinkedIn' }).click()
  await expect(page.getByLabel('Opening hook')).toHaveValue('My independently edited LinkedIn hook')
  await page.getByRole('button', { name: 'Evaluate readiness' }).click()
  await expect(page.getByRole('heading', { name: 'Deterministic validation' })).toBeVisible()
  await page.getByRole('button', { name: 'Save draft', exact: true }).click()
  await expect(page.getByText('Draft saved.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Simulate publish' }).click()
  await expect(page.getByRole('button', { name: 'Confirm simulated publish' })).toBeDisabled()
  await page.getByRole('checkbox', { name: /I reviewed/ }).check()
  await page.getByRole('button', { name: 'Confirm simulated publish' }).click()
  await expect(page).toHaveURL(/\/history$/)
  await expect(page.getByText('How do you keep code reviews focused?')).toBeVisible()
  await expect(page.getByText('Simulated published', { exact: true }).first()).toBeVisible()
  await page.reload()
  await expect(page.getByText('How do you keep code reviews focused?')).toBeVisible()
  await page.getByRole('link', { name: 'Drafts', exact: true }).click()
  await expect(page.getByRole('link', { name: /I simplified code review/ })).toBeVisible()
})

test('developer simulator reports partial publishing and supports retry', async ({ page }) => {
  await page.goto('/developer')
  await page.getByLabel('Response scenario').selectOption('Partial publishing failure')
  await page.getByRole('link', { name: 'Create Post', exact: true }).click()
  await page
    .getByLabel('Your idea')
    .fill('An experiment in testing partial results. We tracked the result per platform.')
  await page.getByRole('checkbox', { name: 'LinkedIn' }).check()
  await page.getByRole('checkbox', { name: 'Reddit' }).check()
  await page.getByRole('button', { name: 'Generate content', exact: true }).click()
  await expect(page.getByLabel('Post title')).toHaveValue(/An experiment/)
  await page.getByRole('button', { name: 'Simulate publish' }).click()
  await page.getByRole('checkbox', { name: /I reviewed/ }).check()
  await page.getByRole('button', { name: 'Confirm simulated publish' }).click()
  await expect(page.getByText('Simulated platform rejection.')).toBeVisible()
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(page.getByText('Retry published successfully.')).toBeVisible()
})

test('mobile navigation, theme switching, and keyboard search', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.getByRole('button', { name: 'Switch to dark theme' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('link', { name: 'To-do List' }).click()
  await expect(page.getByRole('heading', { name: 'To-do List', exact: true })).toBeVisible()
  await page.keyboard.press('Control+k')
  await page.getByLabel('Find a page').fill('Settings')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
})

test('interview drafts can be edited, scheduled, and cancelled', async ({ page }) => {
  await page.goto('/studio')
  const answers = [
    'I documented the team release process.',
    'I was onboarding new team members.',
    'Release steps were scattered across old documents.',
    'I used our shared documentation workspace.',
    'Different teams used different release checklists.',
    'A single example made the process easier to follow.',
  ]
  for (const answer of answers) {
    await page.getByRole('textbox').fill(answer)
    await page.getByRole('button', { name: 'Next question' }).click()
  }
  await page.getByLabel('Who is this for?').fill('New team members')
  await page.getByRole('button', { name: 'Generate from interview' }).click()
  await expect(page.getByLabel('Main post')).toHaveValue(/^I documented the team/)

  await page.getByRole('button', { name: 'Schedule post' }).click()
  const scheduled = new Date()
  scheduled.setDate(scheduled.getDate() + 2)
  scheduled.setHours(16, 0, 0, 0)
  const day = String(scheduled.getDate()).padStart(2, '0')
  const month = String(scheduled.getMonth() + 1).padStart(2, '0')
  await page
    .getByLabel('Publish date and time')
    .fill(scheduled.getFullYear() + '-' + month + '-' + day + 'T16:00')
  await page.getByRole('checkbox', { name: /I reviewed/ }).check()
  await page.getByRole('button', { name: 'Confirm schedule' }).click()
  await expect(page.getByText('Posts scheduled.', { exact: true })).toBeVisible()

  await page.getByRole('link', { name: 'Calendar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Content Calendar' })).toBeVisible()
  const labels = await page.evaluate(
    (date) => {
      const scheduled = new Date(date + 'T12:00:00')
      return {
        day: scheduled.toLocaleDateString(),
        month: scheduled.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
      }
    },
    scheduled.getFullYear() + '-' + month + '-' + day,
  )
  const expectedMonth = labels.month
  if (!(await page.getByRole('heading', { name: expectedMonth }).isVisible())) {
    await page.getByRole('button', { name: 'Next month' }).click()
  }
  await page
    .getByRole('button', {
      name: new RegExp('^' + labels.day.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ','),
    })
    .click()
  const platformEntry = page
    .locator('.calendar-entry')
    .filter({ hasText: 'I documented the team release process' })
    .first()
  await platformEntry.getByRole('button', { name: 'Cancel scheduled post' }).click()
  await page.getByRole('button', { name: 'Cancel post', exact: true }).click()
  await expect(page.getByText('Scheduled post cancelled.', { exact: true })).toBeVisible()
})
