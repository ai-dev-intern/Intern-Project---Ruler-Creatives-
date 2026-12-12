import { createDraft, platforms, type Account, type Publication } from '@/types/content'

export const sampleAccounts: Account[] = [
  {
    id: 'li-alex',
    platform: 'linkedin',
    name: 'Alex Morgan',
    detail: 'Personal profile',
    connected: true,
  },
  {
    id: 'rd-alex',
    platform: 'reddit',
    name: 'u/alexbuilds',
    detail: 'Reddit account',
    connected: true,
  },
  {
    id: 'blog-wp',
    platform: 'blog',
    name: 'The Build Journal',
    detail: 'WordPress',
    connected: true,
  },
  { id: 'blog-dev', platform: 'blog', name: 'alexbuilds', detail: 'Dev.to', connected: false },
  { id: 'blog-hash', platform: 'blog', name: 'Build Notes', detail: 'Hashnode', connected: false },
]
export function relativeDay(days: number, hour = 10) {
  const value = new Date()
  value.setDate(value.getDate() + days)
  value.setHours(hour, 0, 0, 0)
  return value.toISOString()
}
export function sampleData() {
  const titles = [
    'What we learned shipping our first MVP',
    'A simpler way to plan content',
    'How I organize my weekly build notes',
    'Lessons from building in public',
    'An honest look at our design process',
    'The underestimated power of small releases',
  ]
  const counts = [4, 1, 2, 4, 0, 3, 3, 1, 2, 3, 1, 3, 0, 2, 2, 1, 0, 1, 2, 1, 2, 2, 0, 1, 1]
  const publicationDays = counts.flatMap((count, day) => Array.from({ length: count }, () => -day))
  const history: Publication[] = publicationDays.map((day, index) => {
    const platform = (
      ['linkedin', 'reddit', 'linkedin', 'blog', 'linkedin', 'reddit', 'linkedin'] as const
    )[index % 7]
    const date = relativeDay(day)
    return {
      id: 'published-' + index,
      platform,
      title: titles[index % titles.length],
      status: 'Published',
      date,
      accountId: sampleAccounts.find((account) => account.platform === platform)!.id,
      engagement: 25 + ((index * 13) % 80),
    }
  })
  const queue = [
    'What I learned building in public',
    'How do you plan your content workflow?',
    'A practical guide to shipping faster',
    'Weekly build notes',
    'What we changed after launch',
    'Writing for different audiences',
    'Designing an editorial calendar',
    'A better review checklist',
  ]
  const scheduled: Publication[] = queue.map((title, index) => ({
    id: 'scheduled-' + index,
    platform: platforms[index % 3],
    title,
    status: 'Scheduled',
    date: new Date().toISOString(),
    scheduledFor: relativeDay(index + 1, index % 2 ? 14 : 10),
    accountId: sampleAccounts[index % 3].id,
    engagement: 0,
  }))
  const drafts = Array.from({ length: 12 }, (_, index) => ({
    ...createDraft(titles[index % titles.length]),
    id: 'sample-draft-' + index,
    selected: [platforms[index % 3]],
    updatedAt: relativeDay(-index),
  }))
  return {
    history: [...scheduled, ...history],
    drafts,
    accounts: sampleAccounts.map((item) => ({ ...item })),
    postTasks: [],
    submissions: [],
  }
}
