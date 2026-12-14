import { corsHeaders, jsonResponse } from '../_shared/cors.ts'
import { requireUser, admin } from '../_shared/supabase.ts'
import { ai } from '../_shared/ai-service.ts'
import { duplicateDraft, listDrafts, removeDraft, saveDraft, updateDraft } from '../_shared/drafts.ts'
import { connectWordPress } from '../_shared/wordpress.ts'
import { isWorkspaceReviewer, listWordPressReviews, requestWordPressSite, reviewWordPressSite } from '../_shared/wordpress-approvals.ts'
import { processDueJobs, toPublication } from '../_shared/publishing.ts'
import { hasLivePublisher } from '../_shared/live-publishers.ts'
import { posterPngKey } from '../_shared/poster-format.ts'

function assert(ok: unknown, message: string, status = 400): asserts ok {
  if (!ok) throw Object.assign(new Error(message), { status })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function routeId(path: string, prefix: string, suffix = '') {
  if (!path.startsWith(prefix) || (suffix && !path.endsWith(suffix))) return null
  const part = path.slice(prefix.length, suffix ? -suffix.length : undefined)
  try {
    return decodeURIComponent(part)
  } catch {
    return null
  }
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return '{' + Object.keys(record).sort().map((key) => JSON.stringify(key) + ':' + canonical(record[key])).join(',') + '}'
  }
  return JSON.stringify(value)
}

async function contentHash(value: unknown) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(value)))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function validatePublicationPoster(platform: string, version: Record<string, unknown>) {
  if (version.posterAsset === undefined) return
  assert(typeof version.posterAsset === 'string' && posterPngKey.test(version.posterAsset),
    'The poster attachment is invalid. Reopen the Poster Designer and save again.')
  assert(platform === 'linkedin' || (platform === 'blog' && version.destination === 'WordPress'),
    'This destination saves and exports posters from the draft.')
}

async function recordApproval(userId: string, body: Record<string, unknown>) {
  const draft = body.draft as Record<string, unknown> | undefined
  assert(body.approved === true && draft && typeof draft.id === 'string', 'Explicit approval is required.')
  assert(Array.isArray(draft.selected) && draft.selected.length > 0, 'Select at least one destination.')
  const versions = draft.versions as Record<string, unknown>
  const entries = []
  for (const platform of draft.selected as string[]) {
    assert(['linkedin', 'reddit', 'blog'].includes(platform), 'Unsupported publishing destination.')
    const version = versions?.[platform]
    assert(isRecord(version), 'Platform version is missing.')
    validatePublicationPoster(platform, version)
    entries.push({
      platform: platform === 'blog' ? 'wordpress' : platform,
      content_hash: await contentHash(version),
    })
  }
  const { error } = await admin.rpc('record_publication_approval', {
    p_user_id: userId,
    p_draft_id: draft.id,
    p_entries: entries,
  })
  if (error) throw Object.assign(new Error(error.message), { status: 400 })
  return { approved: true, expiresInSeconds: 600 }
}

async function listAccounts(userId: string) {
  const { data, error } = await admin
    .from('connected_accounts')
    .select('id,platform,name,detail,connected')
    .eq('user_id', userId)
    .order('created_at')
  if (error) throw Object.assign(new Error('Could not load connected accounts.'), { status: 500 })
  const accounts = (data ?? []).map((item) => ({
    id: item.id,
    platform: item.platform === 'wordpress' ? 'blog' : item.platform,
    name: item.name,
    detail: item.platform === 'wordpress' ? 'WordPress' : item.detail,
    connected: item.connected,
  }))
  for (const platform of ['linkedin', 'reddit']) {
    if (!accounts.some((item) => item.platform === platform)) {
      accounts.push({
        id: 'preview-' + platform,
        platform,
        name: platform === 'linkedin' ? 'LinkedIn preview' : 'Reddit preview',
        detail: 'Preview only — live app access is not configured',
        connected: false,
      })
    }
  }
  if (!accounts.some((item) => item.platform === 'blog')) {
    accounts.push({
      id: 'preview-wordpress',
      platform: 'blog',
      name: 'WordPress test site',
      detail: 'Connect an authorized WordPress test site',
      connected: false,
    })
  }
  return accounts
}

async function accountFor(userId: string, platform: string, requestedId: string) {
  if (platform !== 'blog') return null
  const query = admin.from('connected_accounts')
    .select('id').eq('user_id', userId).eq('platform', 'wordpress').eq('connected', true)
  const { data, error } = requestedId && !requestedId.startsWith('preview-')
    ? await query.eq('id', requestedId).maybeSingle()
    : await query.limit(1).maybeSingle()
  if (error) throw Object.assign(new Error('Could not verify the publishing account.'), { status: 500 })
  assert(data?.id, 'Connect an authorized WordPress test site before publishing.', 400)
  return data.id as string
}

async function processQueuedPublications() {
  try {
    await processDueJobs(20_000)
  } catch (error) {
    // The queued request still exists and the scheduled worker will process unclaimed jobs.
    console.error('Immediate publication processing failed:', error)
  }
}

async function createBatch(userId: string, body: Record<string, unknown>, scheduled: boolean) {
  const draft = body.draft as Record<string, unknown> | undefined
  assert(draft && Array.isArray(draft.selected) && draft.selected.length > 0, 'Select at least one destination.')
  assert(body.approved === true, 'Approve the selected platform versions before publishing.')
  const publishAt = scheduled ? new Date(String(body.scheduledFor ?? '')) : new Date(Date.now() - 5000)
  assert(Number.isFinite(publishAt.getTime()) && (!scheduled || publishAt.getTime() > Date.now()), 'Choose a future publication time.')
  assert(publishAt.getTime() < Date.now() + 366 * 24 * 60 * 60 * 1000, 'Schedule posts less than a year ahead.')
  const versions = draft.versions as Record<string, Record<string, unknown>>
  const entries = []
  const draftDestinations = []
  for (const platform of draft.selected as string[]) {
    assert(['linkedin', 'reddit', 'blog'].includes(platform), 'Unsupported publishing destination.')
    const version = versions?.[platform]
    const posterDraftOnly = platform === 'blog' && version?.posterAsset && version.destination !== 'WordPress'
    if (!scheduled && (!hasLivePublisher(platform) || posterDraftOnly)) {
      draftDestinations.push(platform)
      continue
    }
    assert(version && Object.values(version).some((value) => typeof value === 'string' && value.trim()), 'Add content before publishing.')
    validatePublicationPoster(platform, version)
    const accountId = await accountFor(
      userId,
      platform,
      typeof version.accountId === 'string' ? version.accountId : '',
    )
    const draftId = String(draft.id ?? '')
    assert(/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(draftId), 'Invalid draft ID.')
    const approvalHash = await contentHash(version)
    entries.push({
      platform: platform === 'blog' ? 'wordpress' : platform,
      account_id: accountId,
      title: String(version.title || version.hook || draft.idea || 'Untitled post').slice(0, 200),
      content: {
        version,
        linkedinLimit: body.linkedinLimit ?? 3000,
        draft_id: draftId,
        content_hash: approvalHash,
      },
      simulated: scheduled && platform !== 'blog',
    })
  }
  if (draftDestinations.length) await saveDraft(userId, { ...draft, selected: draftDestinations })
  const savedAsDraft = draftDestinations.length > 0
  if (!entries.length) return { publications: [], savedAsDraft }
  const { data, error } = await admin.rpc('create_publication_batch', {
    p_user_id: userId,
    p_entries: entries,
    p_publish_at: publishAt.toISOString(),
  })
  if (error) {
    const isQuota = error.code === 'P0001'
    throw Object.assign(new Error(error.message), { status: isQuota ? 429 : 400 })
  }
  if (!scheduled) await processQueuedPublications()
  const ids = (data ?? []).map((item: { id: string }) => item.id)
  const { data: updated, error: readError } = await admin
    .from('publishing_history').select('*').eq('user_id', userId).in('id', ids)
  if (readError) throw Object.assign(new Error('Publication was queued but its status could not be loaded.'), { status: 503 })
  return { publications: (updated ?? []).map((item) => toPublication(item)), savedAsDraft }
}

async function createUserSubmission(userId: string, kind: 'feedback' | 'complaint', body: Record<string, unknown>) {
  const row: Record<string, unknown> = { user_id: userId, kind }
  if (kind === 'feedback') {
    assert(Number.isInteger(body.rating) && Number(body.rating) >= 1 && Number(body.rating) <= 5, 'Choose a rating from 1 to 5.')
    assert(typeof body.suggestion === 'string' && body.suggestion.trim().length >= 5 && body.suggestion.length <= 2000, 'Add a suggestion between 5 and 2000 characters.')
    assert(typeof body.dashboardConsent === 'boolean', 'Choose whether you agree to dashboard display.')
    row.rating = body.rating
    row.description = body.suggestion.trim()
    row.dashboard_consent = body.dashboardConsent
    row.published_display_name_consent = body.dashboardConsent
    row.published_at = body.dashboardConsent ? new Date().toISOString() : null
    row.published_by = body.dashboardConsent ? userId : null
  } else {
    assert(['Publishing', 'Account access', 'Content', 'Other'].includes(String(body.issue)), 'Choose an issue type.')
    assert(typeof body.description === 'string' && body.description.trim().length >= 10 && body.description.length <= 5000, 'Describe the issue in 10 to 5000 characters.')
    row.issue = body.issue
    row.description = body.description.trim()
    if (body.contactName !== undefined && body.contactName !== '') {
      assert(typeof body.contactName === 'string' && body.contactName.trim().length <= 100, 'Keep your name to 100 characters or fewer.')
      row.contact_name = body.contactName.trim()
    }
    if (body.contactEmail !== undefined && body.contactEmail !== '') {
      assert(typeof body.contactEmail === 'string' && body.contactEmail.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.contactEmail.trim()), 'Enter a valid email address or leave it blank.')
      row.contact_email = body.contactEmail.trim()
    }
  }
  const { data, error } = await admin.from('user_submissions').insert(row).select('id').single()
  if (error || !data) throw Object.assign(new Error('Could not save your submission. Please try again.'), { status: 500 })
  return { id: data.id as string }
}

async function listUserSubmissions(userId: string) {
  if (!isWorkspaceReviewer(userId)) return { canReview: false, submissions: [] }
  const { data, error } = await admin.from('user_submissions')
    .select('id,kind,rating,issue,description,contact_name,contact_email,dashboard_consent,published_at,created_at')
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) throw Object.assign(new Error('Could not load submissions.'), { status: 503 })
  return {
    canReview: true,
    submissions: (data ?? []).map((item) => ({
      id: item.id,
      kind: item.kind,
      rating: item.rating ?? undefined,
      issue: item.issue ?? undefined,
      description: item.description,
      contactName: item.contact_name ?? undefined,
      contactEmail: item.contact_email ?? undefined,
      dashboardConsent: item.dashboard_consent,
      publishedAt: item.published_at ?? undefined,
      createdAt: item.created_at,
    })),
  }
}

async function publishUserFeedback(userId: string, id: string, published: unknown) {
  assert(isWorkspaceReviewer(userId), 'This action is available to workspace reviewers.', 403)
  assert(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id), 'Invalid feedback reference.')
  assert(typeof published === 'boolean', 'Choose whether to publish this feedback.')
  const { data, error } = await admin.from('user_submissions')
    .update({
      published_at: published ? new Date().toISOString() : null,
      published_by: published ? userId : null,
    })
    .eq('id', id)
    .eq('kind', 'feedback')
    .eq('dashboard_consent', true)
    .select('id')
    .maybeSingle()
  if (error) throw Object.assign(new Error('Could not update the published feedback.'), { status: 503 })
  if (!data) throw Object.assign(new Error('This feedback was not shared for dashboard display.'), { status: 404 })
  return { id: data.id, published }
}

async function listPublishedFeedback() {
  const { data, error } = await admin.from('user_submissions')
    .select('id,user_id,rating,description,published_at,published_display_name_consent')
    .eq('kind', 'feedback')
    .eq('dashboard_consent', true)
    .not('published_at', 'is', null)
    .order('published_at', { ascending: false })
    .limit(30)
  if (error) throw Object.assign(new Error('Could not load published feedback.'), { status: 503 })
  const displayNameConsentIds = [...new Set((data ?? [])
    .filter((item) => item.published_display_name_consent)
    .map((item) => item.user_id))]
  const usernames = new Map<string, string>()
  if (displayNameConsentIds.length) {
    const { data: profiles, error: profileError } = await admin
      .from('profiles')
      .select('id,display_name')
      .in('id', displayNameConsentIds)
    if (!profileError) {
      for (const profile of profiles ?? []) {
        if (typeof profile.display_name === 'string' && profile.display_name.trim())
          usernames.set(profile.id, profile.display_name.trim())
      }
    }
  }
  return (data ?? []).map((item) => ({
    id: item.id,
    rating: item.rating,
    description: item.description,
    username: item.published_display_name_consent ? usernames.get(item.user_id) ?? 'Community member' : 'Community member',
    publishedAt: item.published_at,
  }))
}

async function handle(userId: string, method: string, path: string, body: Record<string, unknown> = {}) {
  if (method === 'GET' && path === '/drafts') return listDrafts(userId)
  if (method === 'POST' && path === '/drafts') return saveDraft(userId, body)
  const contentId = routeId(path, '/content/')
  if (method === 'PUT' && contentId) return updateDraft(userId, contentId, body)
  const draftId = routeId(path, '/drafts/')
  if (method === 'DELETE' && draftId) return removeDraft(userId, draftId)
  const duplicateId = routeId(path, '/drafts/', '/duplicate')
  if (method === 'POST' && duplicateId) return duplicateDraft(userId, duplicateId)
  if (method === 'GET' && path === '/platforms') return listAccounts(userId)
  if (method === 'POST' && path === '/platforms/wordpress/site-requests') {
    assert(typeof body.siteUrl === 'string', 'Enter a WordPress site URL.')
    return requestWordPressSite(userId, body.siteUrl)
  }
  if (method === 'GET' && path === '/platforms/wordpress/site-reviews') return listWordPressReviews(userId)
  if (method === 'POST' && path === '/platforms/wordpress/site-reviews') {
    const { hostname, expectedStatus, status } = body
    assert(typeof hostname === 'string' && typeof expectedStatus === 'string' && (status === 'approved' || status === 'rejected' || status === 'revoked'), 'Enter a valid review decision.')
    return reviewWordPressSite(userId, hostname, expectedStatus, status)
  }
  if (method === 'POST' && path === '/platforms/wordpress') {
    assert(typeof body.siteUrl === 'string' && typeof body.username === 'string' && typeof body.applicationPassword === 'string', 'Enter WordPress connection details.')
    return connectWordPress(userId, body.siteUrl, body.username, body.applicationPassword)
  }
  const disconnectId = routeId(path, '/platforms/', '/connection')
  if (method === 'DELETE' && disconnectId) {
    const { data, error } = await admin.from('connected_accounts').update({ connected: false }).eq('id', disconnectId).eq('user_id', userId).select('id').maybeSingle()
    if (error || !data) throw Object.assign(new Error('Connected account not found.'), { status: 404 })
    const { error: credentialError } = await admin.from('provider_credentials')
      .delete().eq('account_id', disconnectId).eq('user_id', userId)
    if (credentialError) throw Object.assign(new Error('Account disconnected, but its saved credentials could not be removed.'), { status: 500 })
    return { id: data.id, connected: false }
  }
  if (method === 'POST' && path === '/ai/description') {
    return { description: await ai.generateDescription(userId, body) }
  }
  if (method === 'POST' && path === '/ai/generate') {
    return await ai.generateContent(userId, body)
  }
  if (method === 'POST' && path === '/help') {
    assert(typeof body.message === 'string', 'Enter a question.')
    return { answer: await ai.answerHelp(userId, body.message, body.history) }
  }
  if (method === 'POST' && path === '/feedback') return createUserSubmission(userId, 'feedback', body)
  if (method === 'POST' && path === '/complaints') return createUserSubmission(userId, 'complaint', body)
  if (method === 'GET' && path === '/support/submissions') return listUserSubmissions(userId)
  if (method === 'GET' && path === '/support/published-feedback') return listPublishedFeedback()
  const publishFeedbackId = routeId(path, '/support/submissions/', '/publish')
  if (method === 'POST' && publishFeedbackId)
    return publishUserFeedback(userId, publishFeedbackId, body.published)
  if (method === 'POST' && path === '/approval') return recordApproval(userId, body)
  if (method === 'POST' && path === '/publishing') return createBatch(userId, body, false)
  if (method === 'POST' && path === '/scheduling')
    return (await createBatch(userId, body, true)).publications
  if (method === 'GET' && path === '/publishing/history') {
    const { data, error } = await admin.from('publishing_history').select('*').eq('user_id', userId).order('created_at', { ascending: false })
    if (error) throw Object.assign(new Error('Could not load publishing history.'), { status: 500 })
    return (data ?? []).map((item) => toPublication(item))
  }
  const cancelId = routeId(path, '/scheduling/')
  if (method === 'DELETE' && cancelId) {
    const { data, error } = await admin.rpc('cancel_publication_job', { p_user_id: userId, p_history_id: cancelId })
    if (error) throw Object.assign(new Error(error.message), { status: error.code === 'P0001' ? 409 : 404 })
    return toPublication(data)
  }
  const retryId = routeId(path, '/publishing/', '/retry')
  if (method === 'POST' && retryId) {
    const { error } = await admin.rpc('retry_publication_job', { p_user_id: userId, p_history_id: retryId })
    if (error) throw Object.assign(new Error(error.message), { status: error.code === 'P0001' ? 409 : 400 })
    await processQueuedPublications()
    const { data: updated, error: readError } = await admin.from('publishing_history')
      .select('*').eq('id', retryId).eq('user_id', userId).single()
    if (readError || !updated)
      throw Object.assign(new Error('Publication retry was queued but its status could not be loaded.'), { status: 503 })
    return toPublication(updated)
  }
  if (method === 'GET' && path === '/analytics') {
    const [{ data: history }, { count: draftCount }, { count: connectedCount }] = await Promise.all([
      admin.from('publishing_history').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
      admin.from('drafts').select('id', { count: 'exact', head: true }).eq('user_id', userId),
      admin.from('connected_accounts').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('connected', true),
    ])
    return {
      history: (history ?? []).map((item) => toPublication(item)),
      draftCount: draftCount ?? 0,
      connectedCount: connectedCount ?? 0,
    }
  }
  if (method === 'POST' && path === '/readiness') {
    const hasText = Object.values((body.version ?? {}) as Record<string, unknown>)
      .some((value) => typeof value === 'string' && value.trim())
    return {
      score: hasText ? 100 : 0,
      checks: [{ label: 'Content available', detail: 'Add content to your version.', ok: hasText, blocking: true }],
      assessment: [],
    }
  }
  throw Object.assign(new Error('Unknown ContentStudio API route.'), { status: 404 })
}

async function readJsonBody(request: Request) {
  const reader = request.body?.getReader()
  assert(reader, 'A JSON request body is required.')
  const chunks: Uint8Array[] = []
  let length = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    length += value.length
    if (length > 2_000_000) {
      await reader.cancel()
      throw Object.assign(new Error('Request body is too large.'), { status: 413 })
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    throw Object.assign(new Error('Invalid JSON request body.'), { status: 400 })
  }
}

Deno.serve(async (request) => {
  const origin = request.headers.get('Origin')
  if (request.method === 'OPTIONS')
    return new Response('ok', { headers: corsHeaders(origin) })
  if (origin && corsHeaders(origin)['Access-Control-Allow-Origin'] === 'null')
    return jsonResponse({ error: 'Origin not allowed.' }, 403, origin)
  try {
    const bodyLength = Number(request.headers.get('Content-Length') ?? '0')
    assert(!Number.isFinite(bodyLength) || bodyLength <= 2_000_000, 'Request body is too large.', 413)
    assert(request.method === 'POST', 'Use POST for the Edge Function API.', 405)
    const user = await requireUser(request)
    const input = await readJsonBody(request)
    assert(isRecord(input) && typeof input.method === 'string' && typeof input.path === 'string', 'Invalid API request.')
    const body = input.body ?? {}
    assert(isRecord(body), 'The API request body must be a JSON object.')
    const result = await handle(user.id, input.method, input.path, body)
    return jsonResponse(result, 200, origin)
  } catch (error) {
    const status = Number((error as { status?: number }).status) || 500
    const message = status !== 500 && error instanceof Error ? error.message : 'Request failed.'
    const retryAfter = (error as { retryAfter?: number }).retryAfter
    const headers: Record<string, string> = typeof retryAfter === 'number' && Number.isFinite(retryAfter)
      ? { 'Retry-After': String(retryAfter) }
      : {}
    if (status >= 500) console.error('ContentStudio API error:', status)
    return jsonResponse({ error: message }, status, origin, headers)
  }
})
