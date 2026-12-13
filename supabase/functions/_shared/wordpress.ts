import { admin } from './supabase.ts'
import { isApprovedWordPressHost, parseWordPressSite } from './wordpress-approvals.ts'
import { renderWordPressContent } from './wordpress-content.ts'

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
  try {
    const response = await fetch(`${account.site_url}/wp-json/wp/v2/posts`, {
      method: 'POST',
      signal: AbortSignal.timeout(18000),
      redirect: 'error',
      headers: {
        Authorization: 'Basic ' + btoa(`${credential.username}:${credential.application_password}`),
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        title,
        content: body,
        status: 'publish',
        slug: typeof version.slug === 'string' ? version.slug.slice(0, 200) : undefined,
        excerpt: typeof version.description === 'string' ? version.description.slice(0, 300) : undefined,
      }),
    })
    if (response.status >= 500 || response.status === 408)
      return { status: 'uncertain' as const, error: 'WordPress returned an ambiguous response; review the test site before retrying.' }
    if (!response.ok)
      return { status: 'failed' as const, error: `WordPress rejected the post (HTTP ${response.status}).` }
    const result = await response.json()
    if (!result.id)
      return { status: 'uncertain' as const, error: 'WordPress response did not confirm a post ID; review the test site before retrying.' }
    return { status: 'published' as const, postId: String(result.id), error: null }
  } catch {
    return { status: 'uncertain' as const, error: 'The WordPress response was ambiguous; review the test site before retrying.' }
  }
}
