import { auth } from '@/services/auth'
import { platforms, type Publication } from '@/types/content'
import {
  ServiceError,
  type PublishedFeedback,
  type PublishResult,
  type Services,
  type SupportSubmission,
} from './contracts'

function isPublication(value: unknown): value is Publication {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<Publication>
  return (
    typeof item.id === 'string' &&
    platforms.some((platform) => platform === item.platform) &&
    typeof item.title === 'string' &&
    typeof item.date === 'string' &&
    typeof item.accountId === 'string' &&
    typeof item.engagement === 'number' &&
    ['Published', 'Scheduled', 'Failed', 'Cancelled', 'Uncertain'].some(
      (status) => status === item.status,
    )
  )
}

function normalizePublishResult(value: unknown): PublishResult {
  const result = Array.isArray(value)
    ? { publications: value, savedAsDraft: false }
    : (value as Partial<PublishResult> | null)
  if (
    !Array.isArray(result?.publications) ||
    !result.publications.every(isPublication) ||
    typeof result.savedAsDraft !== 'boolean' ||
    (!result.publications.length && !result.savedAsDraft)
  ) {
    throw new ServiceError(
      502,
      'The server returned an invalid publishing response. Check Publishing History before trying again.',
      'INVALID_PUBLISH_RESPONSE',
    )
  }
  return { publications: result.publications, savedAsDraft: result.savedAsDraft }
}

/** Supabase Edge Function gateway; the browser sends only its public anon key and user JWT. */
export function createGatewayAdapter(base: string, anonKey: string): Services {
  const url = base.replace(/\/$/, '')
  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    if (!url || !anonKey)
      throw new ServiceError(503, 'The ContentStudio gateway is not configured.')
    const session = await auth.restore().catch(() => null)
    if (!session) throw new ServiceError(401, 'Sign in again to continue.', 'UNAUTHORIZED')
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: anonKey,
        Authorization: 'Bearer ' + session.access_token,
      },
      body: JSON.stringify({ method, path, body }),
    }).catch(() => {
      throw new ServiceError(503, 'Could not reach the configured ContentStudio gateway.')
    })
    if (response.status === 401)
      throw new ServiceError(401, 'Your session has expired. Sign in again to continue.', 'UNAUTHORIZED')
    if (!response.ok) {
      const result = await response.json().catch(() => null)
      throw new ServiceError(
        response.status,
        typeof result?.error === 'string' ? result.error : 'The configured gateway could not complete the request.',
        typeof result?.code === 'string' ? result.code : 'REQUEST_FAILED',
      )
    }
    if (response.status === 204) return undefined as T
    return response.json().catch(() => {
      throw new ServiceError(502, 'The ContentStudio gateway returned an unreadable response.')
    }) as Promise<T>
  }
  const byId = (base: string, id: string) => base + '/' + encodeURIComponent(id)
  return {
    ai: {
      generate: (input) => request('POST', '/ai/generate', input),
      generateDescription: (input) => request('POST', '/ai/description', input),
    },
    help: { ask: (message, history) => request('POST', '/help', { message, history }) },
    submissions: {
      feedback: (input) => request('POST', '/feedback', {
        rating: input.rating,
        suggestion: input.suggestion,
        dashboardConsent: input.dashboardConsent,
      }),
      complaint: (input) => request('POST', '/complaints', input),
      inbox: () => request<{ canReview: boolean; submissions: SupportSubmission[] }>('GET', '/support/submissions'),
      publishFeedback: (id) => request<void>('POST', '/support/submissions/' + encodeURIComponent(id) + '/publish', { published: true }),
      unpublishFeedback: (id) => request<void>('POST', '/support/submissions/' + encodeURIComponent(id) + '/publish', { published: false }),
      published: () => request<PublishedFeedback[]>('GET', '/support/published-feedback'),
    },
    content: { update: (draft) => request('PUT', byId('/content', draft.id), draft) },
    drafts: {
      list: () => request('GET', '/drafts'),
      save: (draft) => request('POST', '/drafts', draft),
      remove: (id) => request('DELETE', byId('/drafts', id)),
      duplicate: (id) => request('POST', byId('/drafts', id) + '/duplicate'),
    },
    platforms: {
      list: () => request('GET', '/platforms'),
      connect: (id) => request('POST', byId('/platforms', id) + '/connect'),
      requestWordPressSite: (siteUrl) => request('POST', '/platforms/wordpress/site-requests', { siteUrl }),
      listWordPressReviews: () => request('GET', '/platforms/wordpress/site-reviews'),
      reviewWordPressSite: (site, status) => request('POST', '/platforms/wordpress/site-reviews', { hostname: site.hostname, expectedStatus: site.status, status }),
      connectWordPress: (input) => request('POST', '/platforms/wordpress', input),
      disconnect: (id) => request('DELETE', byId('/platforms', id) + '/connection'),
    },
    publishing: {
      approve: (input) => request('POST', '/approval', input),
      publish: async (input) =>
        normalizePublishResult(await request<unknown>('POST', '/publishing', input)),
      history: () => request('GET', '/publishing/history'),
      retry: (id) => request('POST', byId('/publishing', id) + '/retry'),
    },
    scheduling: {
      schedule: (input) => request('POST', '/scheduling', input),
      cancel: (id) => request('DELETE', byId('/scheduling', id)),
    },
    analytics: { overview: () => request('GET', '/analytics') },
    readiness: {
      evaluate: (platform, version, limit, audience) =>
        request('POST', '/readiness', { platform, version, limit, audience }),
    },
  }
}
