import { config } from '@/app/config'
import { auth } from '@/services/auth'
import { posterBucket, posterImageKey } from '../../../supabase/functions/_shared/poster-format'

async function localAsset(key: string, blob?: Blob): Promise<Blob | undefined> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('contentstudio.poster-assets', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('images')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(new Error('Could not open local poster storage.'))
  })
  try {
    return await new Promise<Blob | undefined>((resolve, reject) => {
      const transaction = database.transaction('images', blob ? 'readwrite' : 'readonly')
      const store = transaction.objectStore('images')
      const request = blob ? store.put(blob, key) : store.get(key)
      transaction.oncomplete = () => resolve(blob ?? request.result)
      transaction.onabort = () =>
        reject(new Error('Could not access local poster storage. Check available space and retry.'))
    })
  } finally {
    database.close()
  }
}

async function hostedAsset(key: string, blob?: Blob, signal?: AbortSignal) {
  const session = await auth.restore()
  if (!session) throw new Error('Sign in again to access poster images.')
  if (!config.supabaseUrl || !config.supabaseAnonKey)
    throw new Error('Poster storage is unavailable. Configure the hosted Supabase project.')
  const base = config.supabaseUrl.replace(/\/$/, '') + '/storage/v1/object/'
  const path = posterBucket + '/' + session.user.id + '/' + key
  const response = await fetch(base + (blob ? '' : 'authenticated/') + path, {
    method: blob ? 'POST' : 'GET',
    headers: {
      apikey: config.supabaseAnonKey,
      Authorization: 'Bearer ' + session.access_token,
      ...(blob ? { 'Content-Type': blob.type, 'x-upsert': 'false' } : {}),
    },
    body: blob,
    signal: signal ?? AbortSignal.timeout(25_000),
  })
  if (!response.ok) {
    if (blob && (response.status === 400 || response.status === 409)) {
      const error = await response.json().catch(() => null)
      if (error?.error === 'Duplicate' || Number(error?.statusCode) === 409) return blob
    }
    throw new Error(
      blob
        ? 'Could not store the poster image. Check your connection and try again.'
        : 'The saved poster image could not be loaded.',
    )
  }
  return blob ?? response.blob()
}

export async function posterAssetKey(blob: Blob) {
  if (blob.size === 0 || blob.size > 8 * 1024 * 1024)
    throw new Error('The processed image must be under 8 MB.')
  if (blob.type !== 'image/png' && blob.type !== 'image/webp')
    throw new Error('The browser returned an unsupported image format.')
  const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  const extension = blob.type === 'image/png' ? 'png' : 'webp'
  return (
    Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('') +
    '.' +
    extension
  )
}

export async function storePosterAsset(blob: Blob, key?: string) {
  key ??= await posterAssetKey(blob)
  await (config.mock ? localAsset(key, blob) : hostedAsset(key, blob))
  return key
}

export async function loadPosterAsset(key: string, signal?: AbortSignal) {
  if (!posterImageKey.test(key)) throw new Error('Invalid poster image reference.')
  const blob = await (config.mock ? localAsset(key) : hostedAsset(key, undefined, signal))
  if (!blob) throw new Error('The saved poster image could not be loaded.')
  return blob
}
