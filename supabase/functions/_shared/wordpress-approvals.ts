import { admin } from './supabase.ts'

type SiteStatus = 'pending' | 'approved' | 'rejected' | 'revoked'
type SiteApproval = { hostname: string; status: SiteStatus }
const transitions: Record<SiteStatus, SiteStatus[]> = {
  pending: ['approved', 'rejected'],
  approved: ['revoked'],
  rejected: ['approved'],
  revoked: ['approved'],
}

function siteError(message: string, status: number) {
  return Object.assign(new Error(message), { status })
}

function envList(name: string) {
  return (Deno.env.get(name) ?? '').split(',').map((value) => value.trim().toLowerCase()).filter(Boolean)
}

function validHostname(hostname: string) {
  return hostname.length <= 253 &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(hostname) &&
    !/\.(?:localhost|local|internal|lan|home|arpa|invalid|test|example|onion)$/.test(hostname)
}

export function parseWordPressSite(siteUrl: string) {
  let url: URL
  try {
    if (siteUrl.length > 1000) throw new Error('URL too long')
    url = new URL(siteUrl.trim())
  } catch {
    throw siteError('Enter a valid HTTPS WordPress site URL.', 400)
  }
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.search ||
      url.hash || !validHostname(url.hostname)) {
    throw siteError('Enter a public HTTPS WordPress URL without credentials, a custom port, or query parameters.', 400)
  }
  return { hostname: url.hostname, siteUrl: url.href.replace(/\/+$/, '') }
}

function legacyHosts() {
  return envList('WORDPRESS_ALLOWED_HOSTS').filter(validHostname)
}

async function loadSite(hostname: string): Promise<SiteApproval | null> {
  const { data, error } = await admin.from('wordpress_site_approvals')
    .select('hostname,status').eq('hostname', hostname).maybeSingle()
  if (error) throw siteError('Could not check WordPress site approval.', 503)
  return data as SiteApproval | null
}

export async function isApprovedWordPressHost(hostname: string) {
  const approval = await loadSite(hostname)
  return approval ? approval.status === 'approved' : legacyHosts().includes(hostname)
}

export async function requestWordPressSite(userId: string, input: string) {
  const { hostname, siteUrl } = parseWordPressSite(input)
  const { error } = await admin.from('wordpress_site_approvals').upsert({
    hostname,
    status: legacyHosts().includes(hostname) ? 'approved' : 'pending',
    requested_by: userId,
  }, { onConflict: 'hostname', ignoreDuplicates: true })
  if (error) throw siteError('Could not request WordPress site approval.', 503)
  const approval = await loadSite(hostname)
  if (!approval) throw siteError('Could not load the WordPress site request.', 503)
  return { ...approval, siteUrl }
}

export function isWorkspaceReviewer(userId: string) {
  return envList('WORDPRESS_APPROVAL_ADMIN_IDS').includes(userId.toLowerCase())
}

export async function listWordPressReviews(userId: string) {
  if (!isWorkspaceReviewer(userId)) return { canReview: false, sites: [] }
  const { data, error } = await admin.from('wordpress_site_approvals')
    .select('hostname,status').order('hostname')
  if (error) throw siteError('Could not load WordPress site approvals.', 503)
  const sites = new Map<string, SiteApproval>(legacyHosts().map((hostname) => [hostname, { hostname, status: 'approved' }]))
  for (const site of (data ?? []) as SiteApproval[]) sites.set(site.hostname, site)
  return { canReview: true, sites: [...sites.values()] }
}

export async function reviewWordPressSite(userId: string, hostname: string, expectedStatus: string, status: SiteStatus) {
  if (!isWorkspaceReviewer(userId)) throw siteError('Only a WordPress site reviewer can change approvals.', 403)
  if (!validHostname(hostname)) throw siteError('Invalid WordPress hostname.', 400)
  if (legacyHosts().includes(hostname)) {
    const { error } = await admin.from('wordpress_site_approvals')
      .upsert({ hostname, status: 'approved' }, { onConflict: 'hostname', ignoreDuplicates: true })
    if (error) throw siteError('Could not load the existing WordPress approval.', 503)
  }
  const current = await loadSite(hostname)
  if (!current) throw siteError('WordPress site request not found.', 404)
  if (current.status === status) return current
  if (current.status !== expectedStatus || !transitions[current.status].includes(status))
    throw siteError('This approval has changed. Refresh and try again.', 409)
  const { data, error } = await admin.from('wordpress_site_approvals')
    .update({ status, reviewed_by: userId, updated_at: new Date().toISOString() })
    .eq('hostname', hostname).eq('status', current.status).select('hostname,status').maybeSingle()
  if (error) throw siteError('Could not save the WordPress approval.', 503)
  if (!data) throw siteError('This approval has changed. Refresh and try again.', 409)
  return data
}
