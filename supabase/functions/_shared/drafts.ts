import { admin } from './supabase.ts'

function draftId(value: unknown) {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value))
    throw Object.assign(new Error('Invalid draft ID.'), { status: 400 })
  return value.toLowerCase()
}

function draftRow(userId: string, draft: Record<string, unknown>) {
  return {
    id: draftId(draft.id),
    user_id: userId,
    payload: draft,
    updated_at: typeof draft.updatedAt === 'string' ? draft.updatedAt : new Date().toISOString(),
  }
}

function missingDraft() {
  return Object.assign(new Error('Draft not found.'), { status: 404 })
}

function storageError(message: string) {
  return Object.assign(new Error(message), { status: 503 })
}

async function updateOwnedDraft(row: ReturnType<typeof draftRow>) {
  const { id, user_id: userId, payload, updated_at: updatedAt } = row
  const { data, error } = await admin.from('drafts')
    .update({ payload, updated_at: updatedAt })
    .eq('id', id).eq('user_id', userId)
    .select('payload').maybeSingle()
  if (error) throw storageError('Could not save the draft.')
  return data
}

export async function listDrafts(userId: string) {
  const { data, error } = await admin.from('drafts').select('payload')
    .eq('user_id', userId).order('updated_at', { ascending: false })
  if (error) throw storageError('Could not load drafts.')
  return (data ?? []).map((row) => row.payload)
}

export async function saveDraft(userId: string, draft: Record<string, unknown>) {
  const row = draftRow(userId, draft)
  const updated = await updateOwnedDraft(row)
  if (updated) return updated.payload

  // Never overwrite an existing row through the insert path, even if two saves arrive together.
  const { data: inserted, error } = await admin.from('drafts')
    .upsert(row, { onConflict: 'id', ignoreDuplicates: true })
    .select('payload').maybeSingle()
  if (error) throw storageError('Could not save the draft.')
  if (inserted) return inserted.payload

  const concurrent = await updateOwnedDraft(row)
  if (!concurrent) throw missingDraft()
  return concurrent.payload
}

export async function updateDraft(userId: string, id: string, draft: Record<string, unknown>) {
  const row = draftRow(userId, draft)
  if (draftId(id) !== row.id)
    throw Object.assign(new Error('Draft ID does not match the requested draft.'), { status: 400 })
  const updated = await updateOwnedDraft(row)
  if (!updated) throw missingDraft()
  return updated.payload
}

export async function removeDraft(userId: string, id: string) {
  const { data, error } = await admin.from('drafts').delete()
    .eq('id', draftId(id)).eq('user_id', userId).select('id').maybeSingle()
  if (error) throw storageError('Could not delete the draft.')
  if (!data) throw missingDraft()
  return null
}

export async function duplicateDraft(userId: string, id: string) {
  const { data, error } = await admin.from('drafts').select('payload')
    .eq('id', draftId(id)).eq('user_id', userId).maybeSingle()
  if (error) throw storageError('Could not load the draft.')
  if (!data) throw missingDraft()
  return saveDraft(userId, {
    ...data.payload,
    id: crypto.randomUUID(),
    updatedAt: new Date().toISOString(),
  })
}
