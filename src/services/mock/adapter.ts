import { ServiceError, type PublishRequest, type Services } from '@/services/api/contracts'
import { generateVersions } from '@/services/ai/generate'
import { descriptionTemplate } from '@/services/ai/description'
import { assess } from '@/services/publishing/readiness'
import { transition } from '@/services/publishing/transitions'
import { getHelpAnswer } from '@/features/help/faq'
import type { createRepository } from '@/services/mock/repository'
import type { RequestLog, Scenario } from '@/stores/developer'
import type { Draft, Publication } from '@/types/content'

type MockServices = Services & {
  scheduling: Services['scheduling'] & { processDue(): Promise<void> }
}

const errors: Partial<Record<Scenario, [number, string]>> = {
  'Invalid request': [400, 'Check the request and try again.'],
  Unauthorized: [401, 'This operation requires authorization.'],
  'Expired access': [401, 'This simulated connection has expired. Reconnect and retry.'],
  'Rate limited': [429, 'Too many requests. Try again shortly.'],
  'Network timeout': [408, 'The simulated request timed out.'],
  'Server error': [500, 'The mock service encountered an error.'],
}
function safeShape(value: unknown): unknown {
  if (Array.isArray(value)) return { count: value.length }
  if (!value || typeof value !== 'object')
    return typeof value === 'string' ? { length: value.length } : value
  return Object.fromEntries(
    Object.entries(value)
      .filter(
        ([key]) =>
          !/token|password|secret|authorization|credential|api.?key|email|contact.?name|suggestion|description|media|version|account|idea|interview/i.test(
            key,
          ),
      )
      .map(([key, item]) => [key, safeShape(item)]),
  )
}
export function createMockAdapter(
  repo: ReturnType<typeof createRepository>,
  options: {
    delay?: number
    scenario?: () => Scenario
    record?: (log: RequestLog) => void
  } = {},
): MockServices {
  async function request<T>(
    method: string,
    endpoint: string,
    payload: unknown,
    run: (scenario: Scenario) => T,
  ) {
    const started = performance.now()
    const scenario = options.scenario?.() ?? 'Success'
    const record = (status: number, response: unknown) =>
      options.record?.({
        id: crypto.randomUUID(),
        method,
        endpoint,
        payload: safeShape(payload),
        status,
        response: safeShape(response),
        duration: Math.round(performance.now() - started),
      })
    try {
      const delay = options.delay ?? 240
      if (delay)
        await new Promise((resolve) =>
          setTimeout(resolve, scenario === 'Network timeout' ? delay * 5 : delay),
        )
      const error = errors[scenario]
      if (error) throw new ServiceError(...error, scenario)
      const response = run(scenario)
      record(method === 'POST' ? 201 : method === 'DELETE' ? 204 : 200, response)
      return response
    } catch (error) {
      record(error instanceof ServiceError ? error.status : 500, { message: 'Request failed.' })
      throw error
    }
  }
  function saveDraft(draft: Draft) {
    const db = repo.read()
    const existing = db.drafts.find((item) => item.id === draft.id)
    if (existing && existing.updatedAt > draft.updatedAt) return existing
    repo.save({ ...db, drafts: [draft, ...db.drafts.filter((item) => item.id !== draft.id)] })
    return draft
  }
  function setAccount(id: string, connected: boolean) {
    const db = repo.read()
    const existing = db.accounts.find((item) => item.id === id)
    if (!existing) throw new ServiceError(404, 'Account not found.')
    const account = { ...existing, connected }
    repo.save({ ...db, accounts: db.accounts.map((item) => (item.id === id ? account : item)) })
    return account
  }
  function publishingAccount(
    draft: Draft,
    platform: Draft['selected'][number],
    db: ReturnType<typeof repo.read>,
  ) {
    const version = draft.versions[platform]
    return db.accounts.find(
      (item) =>
        item.platform === platform &&
        (platform !== 'blog' || item.detail === version.destination) &&
        (version.accountId ? item.id === version.accountId : item.connected),
    )
  }
  function submit(input: PublishRequest, scenario: Scenario, scheduled: boolean) {
    if (!input.approved || !input.draft.selected.length)
      throw new ServiceError(400, 'Approve at least one platform to continue.')
    if (scheduled && !(Date.parse(input.scheduledFor || '') > Date.now()))
      throw new ServiceError(400, 'Choose a date and time in the future.')
    const db = repo.read()
    const history: Publication[] = input.draft.selected.map((platform) => {
      const version = input.draft.versions[platform]
      const account = publishingAccount(input.draft, platform, db)
      const validation = assess(platform, version, input.linkedinLimit).checks.find(
        (item) => item.blocking && !item.ok,
      )
      const partialTarget = input.draft.selected.length > 1 ? input.draft.selected[1] : undefined
      const error =
        validation?.detail ||
        (!account?.connected ? 'Connect the selected account.' : '') ||
        (!scheduled && scenario === 'Partial publishing failure' && platform === partialTarget
          ? 'Simulated platform rejection.'
          : '')
      return {
        id: crypto.randomUUID(),
        platform,
        version,
        linkedinLimit: input.linkedinLimit,
        accountId: account?.id ?? version.accountId,
        title: version.title || version.hook || input.draft.idea.slice(0, 100) || 'Untitled post',
        date: new Date().toISOString(),
        scheduledFor: scheduled && !error ? input.scheduledFor : undefined,
        status: error ? 'Failed' : scheduled ? 'Scheduled' : 'Published',
        error: error || undefined,
        engagement: 0,
      }
    })
    repo.save({ ...db, history: [...history, ...db.history] })
    return history
  }
  function revise(
    id: string,
    action: (
      previous: Publication,
      accounts: ReturnType<typeof repo.read>['accounts'],
    ) => Publication,
  ) {
    const db = repo.read()
    const previous = db.history.find((item) => item.id === id)
    if (!previous) throw new ServiceError(404, 'Publication not found.')
    const result = action(previous, db.accounts)
    repo.save({ ...db, history: db.history.map((item) => (item.id === id ? result : item)) })
    return result
  }
  return {
    submissions: {
      inbox: () => request('GET', '/support/submissions', null, () => ({ canReview: true, submissions: repo.read().submissions })),
      publishFeedback: (id) =>
        request('POST', '/support/submissions/:id/publish', { id }, () => {
          const db = repo.read()
          const submission = db.submissions.find((item) => item.id === id)
          if (!submission || submission.kind !== 'feedback') throw new ServiceError(404, 'Feedback not found.')
          if (!submission.dashboardConsent) throw new ServiceError(403, 'This user did not approve dashboard sharing.')
          repo.save({
            ...db,
            submissions: db.submissions.map((item) => item.id === id ? { ...item, publishedAt: new Date().toISOString() } : item),
          })
        }),
      unpublishFeedback: (id) =>
        request('POST', '/support/submissions/:id/publish', { id }, () => {
          const db = repo.read()
          if (!db.submissions.some((item) => item.id === id && item.kind === 'feedback'))
            throw new ServiceError(404, 'Feedback not found.')
          repo.save({
            ...db,
            submissions: db.submissions.map((item) => item.id === id ? { ...item, publishedAt: undefined } : item),
          })
        }),
      published: () => request('GET', '/support/published-feedback', null, () =>
        repo.read().submissions
          .filter((item) => item.kind === 'feedback' && item.dashboardConsent && item.publishedAt && item.rating)
          .map((item) => ({ id: item.id, rating: item.rating!, description: item.description, username: item.username || 'Community member', publishedAt: item.publishedAt! })),
      ),
      feedback: (input) =>
        request('POST', '/feedback', input, () => {
          if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5)
            throw new ServiceError(400, 'Choose a rating from 1 to 5.')
          if (input.suggestion.trim().length < 5 || input.suggestion.length > 2000)
            throw new ServiceError(400, 'Add a suggestion between 5 and 2000 characters.')
          const db = repo.read()
          const id = crypto.randomUUID()
          repo.save({
            ...db,
            submissions: [
              { id, kind: 'feedback', rating: input.rating, description: input.suggestion.trim(), username: input.dashboardConsent ? input.username || 'Community member' : undefined, dashboardConsent: input.dashboardConsent, publishedAt: input.dashboardConsent ? new Date().toISOString() : undefined, createdAt: new Date().toISOString() },
              ...db.submissions,
            ],
          })
          return { id }
        }),
      complaint: (input) =>
        request('POST', '/complaints', input, () => {
          if (!['Publishing', 'Account access', 'Content', 'Other'].includes(input.issue))
            throw new ServiceError(400, 'Choose an issue type.')
          if (input.description.trim().length < 10 || input.description.length > 5000)
            throw new ServiceError(400, 'Describe the issue in 10 to 5000 characters.')
          if (input.contactEmail && (input.contactEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.contactEmail.trim())))
            throw new ServiceError(400, 'Enter a valid email address or leave it blank.')
          if (input.contactName && input.contactName.trim().length > 100)
            throw new ServiceError(400, 'Keep your name to 100 characters or fewer.')
          const db = repo.read()
          const id = crypto.randomUUID()
          repo.save({
            ...db,
            submissions: [
              { id, kind: 'complaint', issue: input.issue, description: input.description.trim(), contactName: input.contactName?.trim() || undefined, contactEmail: input.contactEmail?.trim() || undefined, createdAt: new Date().toISOString() },
              ...db.submissions,
            ],
          })
          return { id }
        }),
    },
    content: { update: (draft) => request('PUT', '/content/:id', draft, () => saveDraft(draft)) },
    ai: {
      generate: (input) =>
        request('POST', '/ai/generate', input, () => {
          if (!input.idea.trim() || !input.targets.length)
            throw new ServiceError(400, 'Enter an idea and select a platform.')
          return generateVersions(input)
        }),
      generateDescription: (input) =>
        request('POST', '/ai/description', { platform: input.platform, action: input.action }, () => ({
          description: descriptionTemplate(input),
        })),
    },
    help: {
      ask: (message, history) =>
        request('POST', '/help', undefined, () => ({
          answer: getHelpAnswer(message, history),
        })),
    },
    platforms: {
      list: () => request('GET', '/platforms', null, () => repo.read().accounts),
      connect: (id) =>
        request('POST', '/platforms/:id/connect', { id }, () => setAccount(id, true)),
      listWordPressReviews: async () => ({ canReview: false, sites: [] }),
      requestWordPressSite: async () => {
        throw new ServiceError(400, 'Site approvals are available in the hosted workspace.')
      },
      reviewWordPressSite: async () => {
        throw new ServiceError(400, 'Site approvals are available in the hosted workspace.')
      },
      connectWordPress: () =>
        request('POST', '/platforms/wordpress', null, () => {
          const account = repo.read().accounts.find((item) => item.platform === 'blog')
          if (!account) throw new ServiceError(404, 'WordPress demo account not found.')
          return setAccount(account.id, true)
        }),
      disconnect: (id) =>
        request('DELETE', '/platforms/:id/connection', { id }, () => setAccount(id, false)),
    },
    drafts: {
      list: () => request('GET', '/drafts', null, () => repo.read().drafts),
      save: (draft) => request('POST', '/drafts', draft, () => saveDraft(draft)),
      remove: (id) =>
        request('DELETE', '/drafts/:id', { id }, () => {
          const db = repo.read()
          repo.save({ ...db, drafts: db.drafts.filter((item) => item.id !== id) })
        }),
      duplicate: (id) =>
        request('POST', '/drafts/:id/duplicate', { id }, () => {
          const original = repo.read().drafts.find((item) => item.id === id)
          if (!original) throw new ServiceError(404, 'Draft not found.')
          return saveDraft({
            ...original,
            id: crypto.randomUUID(),
            updatedAt: new Date().toISOString(),
          })
        }),
    },
    publishing: {
      approve: (input) =>
        request('POST', '/approval', input, () => {
          if (!input.approved || !input.draft.selected.length)
            throw new ServiceError(400, 'Approve at least one platform to continue.')
        }),
      history: () => request('GET', '/publishing/history', null, () => repo.read().history),
      publish: (input) =>
        request('POST', '/publishing', input, (scenario) => {
          const { draft } = input
          if (!input.approved || !draft.selected.length)
            throw new ServiceError(400, 'Approve at least one platform to continue.')
          const db = repo.read()
          const draftDestinations = draft.selected.filter(
            (platform) => platform !== 'blog' && !publishingAccount(draft, platform, db)?.connected,
          )
          if (draftDestinations.length) saveDraft({ ...draft, selected: draftDestinations })
          const selected = draft.selected.filter(
            (platform) => !draftDestinations.includes(platform),
          )
          const publications = selected.length
            ? submit({ ...input, draft: { ...draft, selected } }, scenario, false)
            : []
          return { publications, savedAsDraft: draftDestinations.length > 0 }
        }),
      retry: (id) =>
        request('POST', '/publishing/:id/retry', { id }, () =>
          revise(id, (item, accounts) => {
            if (item.status !== 'Failed')
              throw new ServiceError(409, 'Only failed posts can be retried.')
            const account = accounts.find(
              (account) =>
                account.id === item.accountId ||
                (!item.accountId &&
                  account.platform === item.platform &&
                  (item.platform !== 'blog' || account.detail === item.version?.destination) &&
                  account.connected),
            )
            const valid =
              !item.version ||
              !assess(item.platform, item.version, item.linkedinLimit ?? 3000).checks.some(
                (check) => check.blocking && !check.ok,
              )
            if (!valid)
              throw new ServiceError(
                400,
                'Edit the invalid content and submit it again from the composer.',
              )
            const status = transition(item.status, account?.connected ? 'Published' : 'Failed')
            return {
              ...item,
              status,
              accountId: account?.id || item.accountId,
              date: new Date().toISOString(),
              error: account?.connected ? undefined : 'Connect the selected account.',
            }
          }),
        ),
    },
    scheduling: {
      schedule: (input) =>
        request('POST', '/scheduling', input, (scenario) => submit(input, scenario, true)),
      cancel: (id) =>
        request('DELETE', '/scheduling/:id', { id }, () =>
          revise(id, (item) => ({ ...item, status: transition(item.status, 'Cancelled') })),
        ),
      async processDue() {
        const db = repo.read()
        let changed = false
        const history = db.history.map((item) => {
          if (
            item.status !== 'Scheduled' ||
            !item.scheduledFor ||
            Date.parse(item.scheduledFor) > Date.now()
          )
            return item
          changed = true
          const connected = db.accounts.some(
            (account) => account.id === item.accountId && account.connected,
          )
          return {
            ...item,
            status: transition(item.status, connected ? 'Published' : 'Failed'),
            date: new Date().toISOString(),
            error: connected ? undefined : 'Connect the selected account.',
          }
        })
        if (changed) repo.save({ ...db, history })
      },
    },
    analytics: {
      overview: () =>
        request('GET', '/analytics', null, () => {
          const db = repo.read()
          return {
            history: db.history,
            draftCount: db.drafts.length,
            connectedCount: db.accounts.filter((item) => item.connected).length,
          }
        }),
    },
    readiness: {
      evaluate: (platform, version, limit, audience) =>
        request('POST', '/readiness', { platform, version, limit, audience }, () =>
          assess(platform, version, limit, audience),
        ),
    },
  }
}
