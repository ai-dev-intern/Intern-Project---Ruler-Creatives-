import { expect, test } from '@playwright/test'

test('starts empty and turns a user-created post task into a draft', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 })
  await page.clock.setFixedTime(new Date('2026-12-11T12:00:00'))
  await page.goto('/to-do')
  await expect(page.getByText('No ideas here yet')).toBeVisible()
  await page.getByRole('button', { name: 'Save an idea' }).click()
  const form = page.getByRole('dialog', { name: 'Save an idea' })
  await form.getByLabel('Post topic').fill('Write a launch recap')
  await form.getByLabel('Notes (optional)').fill('Include the rollout timeline.')
  const dueDate = form.getByLabel('Due date (optional)')
  await expect(dueDate).toHaveAttribute('min', '2026-12-11')
  await dueDate.fill('2026-12-10')
  await form.getByRole('button', { name: 'Save idea' }).click()
  await expect(form).toBeVisible()
  await dueDate.fill('2026-12-11')
  await form.getByRole('button', { name: 'Save idea' }).click()
  const task = page.getByRole('listitem').filter({ hasText: 'Write a launch recap' })
  await expect(task.locator('time')).toHaveAttribute('datetime', '2026-12-11')
  await task.getByRole('checkbox').click()
  await expect(task).toHaveCount(0)
  await page.reload()
  await page.getByRole('button', { name: 'Completed', exact: true }).click()
  await expect(task.getByRole('checkbox')).toBeChecked()
  await expect(task.getByRole('button', { name: 'Edit Write a launch recap' })).toHaveCount(0)
  await task.getByRole('checkbox').click()
  await page.getByRole('button', { name: 'Open', exact: true }).click()

  await task.getByRole('button', { name: 'Edit Write a launch recap' }).click()
  await page.getByLabel('Post topic').fill('Publish a launch recap')
  const editForm = page.getByRole('dialog', { name: 'Edit idea' })
  await editForm.getByLabel('Due date (optional)').fill('2026-12-10')
  await editForm.getByRole('button', { name: 'Save changes' }).click()
  await expect(editForm).toBeVisible()
  await editForm.getByLabel('Due date (optional)').fill('2026-12-20')
  await editForm.getByRole('button', { name: 'Save changes' }).click()
  const updated = page.getByRole('listitem').filter({ hasText: 'Publish a launch recap' })
  await expect(updated.locator('time')).toHaveAttribute('datetime', '2026-12-20')
  await updated.getByRole('link', { name: 'Start a draft' }).click()
  await expect(page.getByLabel('Paste your content or idea')).toHaveValue(
    'Publish a launch recap\n\nInclude the rollout timeline.',
  )
})

const olderSnapshots = [
  { label: 'legacy ideas', ideas: [{ id: 'old-idea', text: 'Share a release lesson' }] },
  {
    label: 'sample tasks',
    postTasks: [
      { id: 'idea-0', text: 'Explain one decision', completed: false },
      { id: 'idea-1', text: 'Share a trade-off', completed: true },
    ],
  },
]

for (const { label, ...snapshot } of olderSnapshots) {
  test(`opens empty with ${label} in browser storage`, async ({ page }) => {
    await page.addInitScript((data) => {
      localStorage.setItem(
        'contentstudio.database.v1',
        JSON.stringify({ accounts: [], drafts: [], history: [], ...data }),
      )
    }, snapshot)
    await page.goto('/ideas')
    await expect(page).toHaveURL(/\/to-do$/)
    await page.getByRole('button', { name: 'All', exact: true }).click()
    const board = page.getByRole('region', { name: 'A little spark goes a long way' })
    await expect(board).toBeVisible()
    await expect(board.getByRole('listitem')).toHaveCount(0)
  })
}
