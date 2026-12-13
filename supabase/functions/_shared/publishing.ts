import { admin } from './supabase.ts'
import { publishWordPress } from './wordpress.ts'

type PublicationJob = {
  job_id: string
  history_id: string
  user_id: string
  idempotency_key: string
}

type PublicationResult = {
  status: 'published' | 'failed' | 'uncertain'
  error: string | null
  postId?: string
}

async function prepareAndPublish(job: PublicationJob): Promise<PublicationResult> {
  const { data: record, error } = await admin
    .from('publishing_history')
    .select('user_id,account_id,platform,content,simulated')
    .eq('id', job.history_id)
    .eq('user_id', job.user_id)
    .single()
  if (error || !record)
    return { status: 'failed', error: 'Publication data could not be loaded.' }
  if (record.simulated) return { status: 'published', error: null }
  if (record.platform !== 'wordpress' || !record.account_id)
    return { status: 'failed', error: 'No live publisher is configured for this destination.' }
  return publishWordPress(record.account_id, record.user_id, record.content, job.idempotency_key)
}

export async function processDueJobs(startBudgetMs = 45_000) {
  const deadline = performance.now() + startBudgetMs
  let processed = 0
  // Lease each job right before execution so an interrupted worker leaves later jobs queued.
  while (processed < 20 && performance.now() < deadline) {
    const { data: jobs, error } = await admin.rpc('claim_due_publication_jobs', { p_limit: 1 })
    if (error) throw new Error('Could not claim a due publication job: ' + error.message)
    const job: PublicationJob | undefined = jobs?.[0]
    if (!job) break

    let result: PublicationResult
    try {
      result = await prepareAndPublish(job)
    } catch (error) {
      // The publisher returns uncertain outcomes itself once it has started an external request.
      console.error('Could not prepare publication:', error)
      result = { status: 'failed', error: 'Could not prepare the publication. Please try again.' }
    }
    await finishJob(job.job_id, result.status, result.error, result.postId)
    processed += 1
  }
  return processed
}

async function finishJob(
  jobId: string,
  status: 'published' | 'failed' | 'uncertain',
  error: string | null,
  postId?: string,
) {
  const { error: rpcError } = await admin.rpc('finish_publication_job', {
    p_job_id: jobId,
    p_status: status,
    p_error: error,
    p_provider_post_id: postId ?? null,
  })
  if (rpcError) throw new Error('Could not finalize publication job: ' + rpcError.message)
}

export function toPublication(row: Record<string, unknown>) {
  const platform = row.platform === 'wordpress' ? 'blog' : row.platform
  const content = row.content && typeof row.content === 'object'
    ? row.content as Record<string, unknown>
    : {}
  const status = row.status === 'published'
    ? 'Published'
    : row.status === 'uncertain'
      ? 'Uncertain'
    : row.status === 'scheduled' || row.status === 'queued' || row.status === 'processing'
      ? 'Scheduled'
      : row.status === 'cancelled'
        ? 'Cancelled'
        : 'Failed'
  return {
    id: row.id,
    platform,
    title: row.title,
    status,
    date: row.published_at ?? row.created_at,
    accountId: row.account_id ?? '',
    version: content.version,
    linkedinLimit: content.linkedinLimit,
    scheduledFor: row.scheduled_for ?? undefined,
    error: row.error ?? undefined,
    engagement: 0,
    simulated: Boolean(row.simulated),
  }
}
