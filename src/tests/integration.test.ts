import { describe, expect, it } from 'vitest'
import { createDraft, platforms, type Draft } from '@/types/content'
import { createMockAdapter } from '@/services/mock/adapter'
import { createRepository, memoryStorage } from '@/services/mock/repository'
import type { RequestLog, Scenario } from '@/stores/developer'

function setup() {
  const repository = createRepository(memoryStorage())
  let scenario: Scenario = 'Success'
  const logs: RequestLog[] = []
  const services = createMockAdapter(repository, {
    delay: 0,
    scenario: () => scenario,
    record: (entry) => logs.push(entry),
  })
  const select = (value: Scenario) => {
    scenario = value
  }
  async function generate(draft: Draft) {
    const output = await services.ai.generate({
      draft,
      idea: draft.idea,
      targets: draft.selected,
      revision: 0,
    })
    return { ...draft, versions: { ...draft.versions, ...output } }
  }
  return { services, select, generate, logs, repository }
}

describe('mock service workflow', () => {
  it('generates selected platforms and stores an independently edited draft', async () => {
    const { services, generate } = setup()
    const draft = await generate({
      ...createDraft('Plan editorial work in batches. Share the trade-offs.'),
      selected: ['linkedin', 'blog'],
    })
    expect(draft.versions.reddit.body).toBe('')
    const blogBefore = draft.versions.blog
    draft.versions.linkedin.body = 'A LinkedIn-only revision'
    await services.drafts.save(draft)
    expect(
      (await services.drafts.list()).find((item) => item.id === draft.id)?.versions.blog,
    ).toEqual(blogBefore)
    const duplicate = await services.drafts.duplicate(draft.id)
    expect(duplicate.id).not.toBe(draft.id)
    await services.drafts.remove(draft.id)
    expect((await services.drafts.list()).find((item) => item.id === draft.id)).toBeUndefined()
  })
  it('persists partial publishing results and lets the failed platform retry', async () => {
    const { services, select, generate } = setup()
    const draft = await generate({
      ...createDraft('We shipped a small update. It simplified our review process.'),
      selected: [...platforms],
    })
    select('Partial publishing failure')
    const { publications: results } = await services.publishing.publish({
      draft,
      approved: true,
      linkedinLimit: 3000,
    })
    expect(results.map((post) => post.status)).toEqual(['Published', 'Failed', 'Published'])
    select('Success')
    expect((await services.publishing.history()).slice(0, 3)).toEqual(results)
    expect((await services.publishing.retry(results[1].id)).status).toBe('Published')
  })
  it('enforces approval and records sanitized errors', async () => {
    const { services, select, logs } = setup()
    const draft = {
      ...createDraft('Confidential draft text'),
      selected: ['linkedin'] as Draft['selected'],
    }
    await expect(
      services.publishing.publish({ draft, approved: false, linkedinLimit: 3000 }),
    ).rejects.toMatchObject({ status: 400 })
    select('Expired access')
    await expect(
      services.ai.generate({ draft, idea: draft.idea, targets: draft.selected, revision: 0 }),
    ).rejects.toMatchObject({ status: 401 })
    expect(logs.at(-1)?.status).toBe(401)
    expect(JSON.stringify(logs)).not.toContain(draft.idea)
  })
  it('runs due schedules once and allows cancellation of future posts', async () => {
    const { services, repository, generate } = setup()
    const draft = await generate({ ...createDraft('Editorial planning.'), selected: ['linkedin'] })
    const input = {
      draft,
      approved: true,
      linkedinLimit: 3000,
      scheduledFor: new Date(Date.now() + 60000).toISOString(),
    }
    const [first] = await services.scheduling.schedule(input)
    const [second] = await services.scheduling.schedule(input)
    expect((await services.scheduling.cancel(second.id)).status).toBe('Cancelled')
    const db = repository.read()
    repository.save({
      ...db,
      history: db.history.map((item) =>
        item.id === first.id ? { ...item, scheduledFor: new Date(0).toISOString() } : item,
      ),
    })
    await services.scheduling.processDue()
    await services.scheduling.processDue()
    const history = await services.publishing.history()
    expect(history.filter((item) => item.id === first.id)).toHaveLength(1)
    expect(history.find((item) => item.id === first.id)?.status).toBe('Published')
  })
})
