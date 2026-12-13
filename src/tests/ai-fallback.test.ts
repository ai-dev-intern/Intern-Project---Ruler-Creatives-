import { describe, expect, it, vi } from 'vitest'
import {
  createProviderClient,
  retryAfterSeconds,
} from '../../supabase/functions/_shared/ai-providers'
import {
  AIError,
  createAIService,
  type AIStore,
  type GroqLease,
} from '../../supabase/functions/_shared/ai'

function groq(text = 'Groq answer') {
  return Response.json({ choices: [{ message: { content: text } }], usage: { total_tokens: 42 } })
}
function gemini(text = 'Gemini answer') {
  return Response.json({
    candidates: [{ content: { parts: [{ thought: true, text: 'private reasoning' }, { text }] } }],
    usageMetadata: { totalTokenCount: 39 },
  })
}

function fixture() {
  let now = 0
  let deadline = 0
  let generation = 0
  let probe: string | null = null
  const send = vi.fn<typeof fetch>()
  const store = {
    reserveRequest: vi.fn<AIStore['reserveRequest']>(async () => '2026-12-10'),
    reconcileRequest: vi.fn<AIStore['reconcileRequest']>(async () => {}),
    reserveProvider: vi.fn<AIStore['reserveProvider']>(async (provider) => provider + '-attempt'),
    reconcileProvider: vi.fn<AIStore['reconcileProvider']>(async () => {}),
    acquireGroq: vi.fn<AIStore['acquireGroq']>(async (): Promise<GroqLease | null> => {
      if (!deadline) return { generation, probe: null }
      if (now < deadline || probe) return null
      probe = 'one-probe'
      return { generation, probe }
    }),
    finishGroq: vi.fn<AIStore['finishGroq']>(async (lease, outcome, seconds) => {
      if (lease.generation !== generation) return
      if (outcome === 'retry') deadline = Math.max(deadline, now + seconds)
      if (lease.probe && lease.probe === probe) {
        probe = null
        if (outcome === 'success') {
          deadline = 0
          generation++
        }
      }
    }),
  }
  const client = createProviderClient(
    {
      groq: { key: 'groq-test-key', model: '' },
      gemini: { key: 'gemini-test-key', model: '' },
    },
    send,
  )
  const makeService = () => createAIService(store, client, { groq: true, gemini: true })
  return {
    store,
    send,
    makeService,
    advance: (seconds: number) => {
      now += seconds
    },
  }
}

const user = 'tester'
const draft = { platform: 'linkedin', draft: { idea: 'We simplified weekly planning.' } }
const features = [
  {
    name: 'description',
    run: (service: ReturnType<typeof createAIService>) => service.generateDescription(user, draft),
  },
  {
    name: 'help',
    run: (service: ReturnType<typeof createAIService>) =>
      service.answerHelp(user, 'How do I save a draft?'),
  },
]

describe.each(features)('$name AI routing', ({ run }) => {
  it('returns Groq output and reconciles its reported usage', async () => {
    const { store, send, makeService } = fixture()
    send.mockResolvedValueOnce(groq())
    await expect(run(makeService())).resolves.toBe('Groq answer')
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0][0]).toContain('api.groq.com')
    expect(store.reserveRequest).toHaveBeenCalledTimes(1)
    expect(store.reconcileProvider).toHaveBeenCalledWith('groq-attempt', 42)
    expect(store.reconcileRequest).toHaveBeenCalledWith(user, '2026-12-10', expect.any(Number), 42)
  })

  it('falls back after a timeout and sends Gemini the same text under one user reservation', async () => {
    const { store, send, makeService } = fixture()
    send
      .mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'))
      .mockResolvedValueOnce(gemini())
    await expect(run(makeService())).resolves.toBe('Gemini answer')
    const [primary, secondary] = send.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))
    expect(secondary.systemInstruction.parts[0].text).toBe(primary.messages[0].content)
    expect(secondary.contents[0].parts[0].text).toBe(primary.messages[1].content)
    expect(store.reserveRequest).toHaveBeenCalledTimes(1)
    expect(store.reserveProvider.mock.calls.map(([provider]) => provider)).toEqual([
      'groq',
      'gemini',
    ])
    expect(store.reconcileProvider.mock.calls).toEqual([
      ['groq-attempt', null],
      ['gemini-attempt', 39],
    ])
  })

  it('uses Gemini through cooldown, tries a probe, and returns to Groq after it succeeds', async () => {
    const { store, send, advance, makeService } = fixture()
    send
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '70' } }))
      .mockResolvedValueOnce(gemini())
      .mockResolvedValueOnce(gemini())
      .mockResolvedValueOnce(groq('Probe succeeded'))
      .mockResolvedValueOnce(groq())
    await expect(run(makeService())).resolves.toBe('Gemini answer')
    advance(69)
    await expect(run(makeService())).resolves.toBe('Gemini answer')
    advance(1)
    await expect(run(makeService())).resolves.toBe('Probe succeeded')
    await expect(run(makeService())).resolves.toBe('Groq answer')
    expect(store.reserveProvider.mock.calls.map(([provider]) => provider)).toEqual([
      'groq',
      'gemini',
      'gemini',
      'groq',
      'groq',
    ])
  })

  it('returns a retryable service message if both providers fail and counts one user request', async () => {
    const { store, send, makeService } = fixture()
    send
      .mockResolvedValueOnce(new Response(null, { status: 502 }))
      .mockResolvedValueOnce(new Response(null, { status: 503, headers: { 'Retry-After': '20' } }))
    await expect(run(makeService())).rejects.toMatchObject({
      status: 503,
      message: expect.stringContaining('try again'),
      retryAfter: 20,
    })
    expect(store.reserveRequest).toHaveBeenCalledTimes(1)
    expect(store.reconcileRequest).toHaveBeenCalledTimes(1)
  })

  it('does not switch providers for rejected input or exhausted ContentStudio quota', async () => {
    const { store, send, makeService } = fixture()
    send.mockResolvedValueOnce(new Response(null, { status: 400 }))
    await expect(run(makeService())).rejects.toMatchObject({ status: 422 })
    expect(send).toHaveBeenCalledTimes(1)
    store.reserveRequest.mockRejectedValueOnce(new AIError(429, 'Daily quota reached'))
    await expect(run(makeService())).rejects.toMatchObject({ status: 429 })
    expect(send).toHaveBeenCalledTimes(1)
  })
})

it('shares cooldown across features and instances and keeps Gemini active when the single probe fails', async () => {
  const { store, send, advance, makeService } = fixture()
  const writer = makeService()
  const help = makeService()
  send.mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValueOnce(gemini())
  await writer.generateDescription(user, draft)
  advance(30)
  let finishProbe!: (response: Response) => void
  send
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishProbe = resolve
        }),
    )
    .mockResolvedValueOnce(gemini('Reply during probe'))
    .mockResolvedValueOnce(gemini('Fallback after probe'))
    .mockResolvedValueOnce(gemini('Cooldown continues'))
  const probe = help.answerHelp(user, 'Where are the draft settings?')
  await vi.waitFor(() => expect(finishProbe).toBeTypeOf('function'))
  await expect(writer.generateDescription(user, draft)).resolves.toBe('Reply during probe')
  finishProbe(new Response(null, { status: 500 }))
  await expect(probe).resolves.toBe('Fallback after probe')
  await expect(writer.generateDescription(user, draft)).resolves.toBe('Cooldown continues')
  expect(store.reserveProvider.mock.calls.map(([provider]) => provider)).toEqual([
    'groq',
    'gemini',
    'groq',
    'gemini',
    'gemini',
    'gemini',
  ])
})

it('honors HTTP-date Retry-After and rejects malformed retry values', () => {
  expect(retryAfterSeconds('Thu, 10 Dec 2026 10:00:15 GMT', Date.UTC(2026, 11, 10, 10))).toBe(15)
  expect(retryAfterSeconds('unavailable')).toBeUndefined()
})

it('validates empty refinement before quota and sends only the selected description with the Human instructions', async () => {
  const { store, send, makeService } = fixture()
  const service = makeService()
  await expect(
    service.generateDescription(user, { ...draft, action: 'refine' }),
  ).rejects.toMatchObject({ status: 400 })
  expect(store.reserveRequest).not.toHaveBeenCalled()
  send.mockResolvedValueOnce(groq('We shipped it Monday.'))
  await service.generateDescription(user, {
    platform: 'blog',
    action: 'refine',
    style: 'human',
    draft: {
      idea: 'Unrelated idea',
      versions: {
        blog: { description: 'We shipped on Monday.' },
        reddit: { body: 'Private unrelated version' },
      },
    },
  })
  const request = JSON.parse(String(send.mock.calls[0][1]?.body))
  expect(request.messages[0].content).toContain('conversational')
  expect(JSON.parse(request.messages[1].content)).toEqual({
    platform: 'blog',
    description: 'We shipped on Monday.',
  })
})

it('grounds follow-up answers in the FAQ and validates the context limit before charging quota', async () => {
  const { store, send, makeService } = fixture()
  const service = makeService()
  const context = [{ role: 'user', text: 'How can I schedule a post?' }]
  await expect(service.answerHelp(user, 'Where?', Array(5).fill(context[0]))).rejects.toMatchObject(
    { status: 400 },
  )
  expect(store.reserveRequest).not.toHaveBeenCalled()
  send.mockResolvedValueOnce(groq('Use the Calendar.'))
  await expect(service.answerHelp(user, 'Where?', context)).resolves.toBe('Use the Calendar.')
  const request = JSON.parse(String(send.mock.calls[0][1]?.body))
  expect(request.messages[0].content).toContain('ONLY using this FAQ')
  expect(JSON.parse(request.messages[1].content)).toEqual({ recent: context, question: 'Where?' })
  send.mockResolvedValueOnce(groq('Please check your account settings.'))
  await expect(service.answerHelp(user, 'Where is the account settings page?')).resolves.toBe(
    'Please check your account settings.',
  )
  expect(send).toHaveBeenCalledTimes(2)
})

it('uses the configured LLM to create platform content and preserves existing version fields', async () => {
  const { send, makeService } = fixture()
  send.mockResolvedValueOnce(groq(JSON.stringify({ linkedin: { title: 'A clearer title', body: 'A specific post.' } })))
  const service = makeService()
  const result = await service.generateContent(user, {
    idea: 'We simplified weekly planning.',
    targets: ['linkedin'],
    revision: 0,
    draft: {
      settings: { linkedin: { language: 'English', tone: 'Professional' } },
      versions: { linkedin: { title: '', body: '', accountId: 'account-1' } },
    },
  })
  expect(result).toMatchObject({ linkedin: { title: 'A clearer title', body: 'A specific post.', accountId: 'account-1' } })
  expect(send).toHaveBeenCalledTimes(1)
})
