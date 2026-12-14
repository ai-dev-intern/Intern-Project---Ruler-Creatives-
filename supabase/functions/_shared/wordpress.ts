import { admin } from './supabase.ts'
import { isApprovedWordPressHost, parseWordPressSite } from './wordpress-approvals.ts'
import { renderWordPressContent } from './wordpress-content.ts'
import { isPosterPng, posterBucket, posterPngKey } from './poster-format.ts'

export async function connectWordPress(
  userId: string,
  siteUrl: string,
  username: string,
  applicationPassword: string,
) {
  const { hostname, siteUrl: normalized } = parseWordPressSite(siteUrl)
  if (!await isApprovedWordPressHost(hostname))
    throw Object.assign(new Error('Request approval for this WordPress site before connecting.'), { status: 403 })
  if (username.length > 200 || applicationPassword.length < 8 || applicationPassword.length > 200)
    throw Object.assign(new Error('Enter a valid WordPress username and application password.'), { status: 400 })
  const response = await fetch(`${normalized}/wp-json/wp/v2/users/me?context=edit`, {
    headers: { Authorization: 'Basic ' + btoa(`${username}:${applicationPassword}`) },
    signal: AbortSignal.timeout(12000),
    redirect: 'error',
  }).catch(() => {
    throw Object.assign(new Error('Could not reach the authorized WordPress test site.'), { status: 502 })
  })
  if (!response.ok) throw Object.assign(new Error('WordPress could not verify these credentials.'), { status: 400 })
  const user = await response.json()
  if (user.capabilities?.publish_posts !== true)
    throw Object.assign(new Error('This WordPress account needs permission to publish posts.'), { status: 403 })
  const { data: account, error } = await admin
    .from('connected_accounts')
    .upsert(
      {
        user_id: userId,
        platform: 'wordpress',
        name: typeof user.name === 'string' ? user.name.slice(0, 200) : username,
      detail: hostname,
        site_url: normalized,
        connected: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,platform,site_url' },
    )
    .select('id,user_id,platform,name,detail,site_url,connected')
    .single()
  if (error || !account) throw Object.assign(new Error('Could not save the WordPress connection.'), { status: 500 })
  const { error: credentialError } = await admin.from('provider_credentials').upsert({
    account_id: account.id,
    user_id: userId,
    credentials: { username, application_password: applicationPassword },
    updated_at: new Date().toISOString(),
  })
  if (credentialError) throw Object.assign(new Error('Could not store the private WordPress credentials.'), { status: 500 })
  return account
}

export async function publishWordPress(
  accountId: string,
  userId: string,
  content: Record<string, unknown>,
  idempotencyKey: string,
) {
  const [{ data: account }, { data: vault }] = await Promise.all([
    admin.from('connected_accounts').select('site_url').eq('id', accountId).eq('user_id', userId).eq('connected', true).single(),
    admin.from('provider_credentials').select('credentials').eq('account_id', accountId).eq('user_id', userId).single(),
  ])
  if (!account?.site_url || !vault?.credentials)
    return { status: 'failed' as const, error: 'Reconnect the WordPress account.' }
  if (!await isApprovedWordPressHost(parseWordPressSite(account.site_url).hostname))
    return { status: 'failed' as const, error: 'WordPress site approval was removed.' }
  const credential = vault.credentials as { username?: string; application_password?: string }
  const version = (content.version && typeof content.version === 'object' ? content.version : content) as Record<string, unknown>
  const title = String(version.title ?? content.title ?? 'Untitled post').slice(0, 200)
  const body = renderWordPressContent(version)
  const authorization = 'Basic ' + btoa(`${credential.username}:${credential.application_password}`)
  const endpoint = account.site_url + '/wp-json/wp/v2'
  let featuredMedia: number | undefined
  if (version.posterAsset !== undefined) {
    if (version.destination !== 'WordPress' || typeof version.posterAsset !== 'string' ||
        !posterPngKey.test(version.posterAsset))
      return { status: 'failed' as const, error: 'This post has an invalid WordPress poster attachment.' }
    const { data: png, error } = await admin.storage.from(posterBucket).download(userId + '/' + version.posterAsset)
    if (error || !png || !await isPosterPng(png))
      return { status: 'failed' as const, error: 'The saved poster could not be loaded as a 1080 × 1350 PNG.' }
    const digest = await crypto.subtle.digest('SHA-256', await png.arrayBuffer())
    const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
    if (hash + '.png' !== version.posterAsset)
      return { status: 'failed' as const, error: 'The saved poster does not match the approved image.' }
    const uncertainUpload = {
      status: 'uncertain' as const,
      error: 'WordPress did not confirm the poster upload. Check the site’s Media Library before retrying.',
    }
    try {
      const upload = await fetch(endpoint + '/media', {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
        redirect: 'error',
        headers: {
          Authorization: authorization,
          'Content-Type': 'image/png',
          'Content-Disposition': 'attachment; filename="contentstudio-poster.png"',
        },
        body: png,
      })
      if (upload.status >= 500 || upload.status === 408) return uncertainUpload
      if (!upload.ok)
        return { status: 'failed' as const, error: `WordPress rejected the poster upload (HTTP ${upload.status}). Check the account’s media upload permissions and site upload limit.` }
      const media = await upload.json()
      if (!Number.isSafeInteger(media.id) || media.id <= 0) return uncertainUpload
      featuredMedia = media.id
    } catch {
      return uncertainUpload
    }
  }
  try {
    const response = await fetch(endpoint + '/posts', {
      method: 'POST',
      signal: AbortSignal.timeout(18000),
      redirect: 'error',
      headers: {
        Authorization: authorization,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        title,
        content: body,
        status: 'publish',
        featured_media: featuredMedia,
        slug: typeof version.slug === 'string' ? version.slug.slice(0, 200) : undefined,
        excerpt: typeof version.description === 'string' ? version.description.slice(0, 300) : undefined,
      }),
    })
    if (response.status >= 500 || response.status === 408)
      return { status: 'uncertain' as const, error: 'WordPress returned an ambiguous response; review the test site before retrying.' }
    if (!response.ok) {
      if (featuredMedia) {
        const cleanup = await fetch(endpoint + '/media/' + featuredMedia + '?force=true', {
          method: 'DELETE',
          signal: AbortSignal.timeout(3000),
          redirect: 'error',
          headers: { Authorization: authorization },
        }).catch(() => null)
        if (!cleanup?.ok)
          return { status: 'failed' as const, error: `WordPress rejected the post (HTTP ${response.status}). The poster upload may remain in the Media Library.` }
      }
      return { status: 'failed' as const, error: `WordPress rejected the post (HTTP ${response.status}).` }
    }
    const result = await response.json()
    if (!result.id)
      return { status: 'uncertain' as const, error: 'WordPress response did not confirm a post ID; review the test site before retrying.' }
    return { status: 'published' as const, postId: String(result.id), error: null }
  } catch {
    return { status: 'uncertain' as const, error: 'The WordPress response was ambiguous; review the test site before retrying.' }
  }
}
