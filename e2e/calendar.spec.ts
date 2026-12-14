import { expect, test } from '@playwright/test'

test.use({ timezoneId: 'Asia/Kolkata', locale: 'en-US' })

test('calendar history uses local dates and refreshes scheduled posts', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-14T05:00:00Z') })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible()
  await page.evaluate(() => {
    const key = 'contentstudio.database.v1'
    const db = JSON.parse(localStorage.getItem(key)!)
    const past = {
      id: 'past',
      platform: 'linkedin',
      title: 'November update',
      date: '2026-10-31T19:00:00Z',
      scheduledFor: '2026-10-31T17:00:00Z',
      status: 'Published',
      version: { body: 'Saved November text', mediaName: 'update.png' },
    }
    db.history = [
      {
        ...past,
        id: 'queue',
        status: 'Scheduled',
        title: 'Next update',
        scheduledFor: '2026-12-14T05:00:30Z',
      },
      past,
      { ...past, id: 'simulation', simulated: true },
      { ...past, id: 'business', platform: 'facebook' },
      { ...past, id: 'cancelled', status: 'Cancelled' },
    ]
    localStorage.setItem(key, JSON.stringify(db))
  })
  await page.goto('/calendar')
  const entry = page.locator('.calendar-entry')
  await expect(entry).toContainText('Scheduled')
  await page.getByRole('button', { name: 'Previous month' }).click()
  await page.getByRole('button', { name: '11/1/2026, 1 post', exact: true }).click()
  await expect(entry).toContainText('November update')
  await expect(entry).toContainText('LinkedIn')
  await expect(entry).toContainText('12:30 AM')
  await entry.getByText('View post details').click()
  await expect(entry.getByText('Saved November text')).toBeVisible()
  await expect(entry.getByText('Attachment: update.png')).toBeVisible()
  await expect(entry.getByRole('button')).toHaveCount(0)
  await page.getByRole('button', { name: 'Next month' }).click()
  await page.getByRole('button', { name: '12/14/2026, 1 post' }).click()
  await entry.getByText('Cancel scheduled post').click()
  await page.evaluate(() => {
    const key = 'contentstudio.database.v1'
    const db = JSON.parse(localStorage.getItem(key)!)
    Object.assign(db.history[0], {
      status: 'Published',
      date: '2026-12-14T05:01:00Z',
      version: null,
    })
    localStorage.setItem(key, JSON.stringify(db))
  })
  await page.clock.fastForward(60000)
  await expect(entry).toContainText(/published/i)
  await expect(entry).toContainText('10:31 AM')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(entry.getByRole('button')).toHaveCount(0)
  await entry.getByText('View post details').click()
  await expect(entry.getByText('No saved post text.')).toBeVisible()
})
