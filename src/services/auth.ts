import { config } from '@/app/config'

type ProfileMetadata = {
  preferred_username?: string
  user_name?: string
}

export const guideKey = (id: string) => 'contentstudio:guide:' + id

export type AuthUser = {
  id: string
  email?: string
  email_confirmed_at?: string
  app_metadata?: { provider?: string }
  user_metadata?: ProfileMetadata & {
    full_name?: string
    display_name?: string
    workspace_role?: string
    username?: string
    developer_username?: string
    business_username?: string
  }
  identities?: { provider: string; identity_data?: ProfileMetadata }[]
}
export type WorkspaceRole = 'developer' | 'business'
export const workspaceTypes: Record<WorkspaceRole, string> = {
  developer: 'Developer',
  business: 'Business Owner',
}

export function isWorkspaceRole(value: unknown): value is WorkspaceRole {
  return value === 'developer' || value === 'business'
}

export type AuthSession = {
  access_token: string
  refresh_token: string
  expires_at: number
  user: AuthUser
  recovery?: boolean
  workspaceRole?: WorkspaceRole
  workspaceRoleHint?: WorkspaceRole
}

export function githubProfileName(user?: AuthUser, fallback = 'GitHub user'): string | undefined {
  const identity = user?.identities?.find(({ provider }) => provider === 'github')
  if (!identity && user?.app_metadata?.provider !== 'github') return undefined

  const profile = identity?.identity_data
  const metadata = user?.user_metadata
  const username = [
    profile?.preferred_username,
    profile?.user_name,
    metadata?.preferred_username,
    metadata?.user_name,
  ].find((value) => typeof value === 'string' && value.trim())
  return username?.trim() ?? fallback
}

const workspaceUsernameKey = {
  developer: 'developer_username',
  business: 'business_username',
} as const

function savedWorkspaceRole(user: AuthUser): WorkspaceRole | undefined {
  const role = user.user_metadata?.workspace_role
  return isWorkspaceRole(role) ? role : undefined
}

export function profileDisplayName(user: AuthUser): string {
  const metadata = user.user_metadata
  return (
    [metadata?.display_name, metadata?.full_name, metadata?.username, githubProfileName(user, '')]
      .find((name) => typeof name === 'string' && name.trim())
      ?.trim() ?? ''
  )
}

export function workspaceDisplayName(
  user?: AuthUser,
  role: WorkspaceRole = 'developer',
): string | undefined {
  const metadata = user?.user_metadata
  const name = [metadata?.[workspaceUsernameKey[role]], metadata?.display_name].find(
    (value) => typeof value === 'string' && value.trim(),
  )
  return name?.trim() ?? accountUsername(user, role)
}

export function accountUsername(
  user?: AuthUser,
  role: WorkspaceRole = 'developer',
): string | undefined {
  const metadata = user?.user_metadata
  const username = metadata?.[workspaceUsernameKey[role]]
  if (typeof username === 'string' && username.trim()) return username.trim()
  const original = metadata?.username
  const loginUsername = typeof original === 'string' ? original.trim() : ''
  if (role === 'business') {
    return githubProfileName(user, '') || loginUsername || user?.email?.split('@')[0]?.trim()
  }
  return loginUsername || githubProfileName(user)
}

export function accountStorageScope(session: AuthSession) {
  return encodeURIComponent(session.user.id) + '.' + (session.workspaceRole ?? 'developer')
}

const storageKey = 'contentstudio.auth.session'
const emailKey = 'contentstudio.auth.lastEmail'
const listeners = new Set<(session: AuthSession | null) => void>()
let current: AuthSession | null = null
let restoration: Promise<AuthSession | null> | undefined

function emit(session: AuthSession | null) {
  current = session
  if (typeof localStorage !== 'undefined') {
    if (session) {
      localStorage.setItem(storageKey, JSON.stringify(session))
      if (session.user.email) localStorage.setItem(emailKey, session.user.email)
    } else localStorage.removeItem(storageKey)
  }
  listeners.forEach((listener) => listener(session))
}

function authUrl(path: string) {
  if (!config.supabaseUrl || !config.supabaseAnonKey)
    throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable hosted sign-in.')
  return config.supabaseUrl.replace(/\/$/, '') + '/auth/v1/' + path
}

class AuthResponseError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

async function decode(response: Response) {
  const data = (await response.json().catch(() => null)) ?? {}
  if (!response.ok) {
    const code = data.error_code ?? data.code
    if (code === 'invalid_credentials' || data.msg === 'Invalid login credentials') {
      throw new Error('Invalid email or password. If you’re new here, create an account.')
    }
    if (code === 'email_not_confirmed') {
      throw new Error('Confirm your email address before logging in.')
    }
    if (code === 'otp_expired') {
      throw new Error('That code is invalid or has expired. Check the code or request a new one.')
    }
    throw new AuthResponseError(
      response.status,
      typeof data.msg === 'string'
        ? data.msg
        : typeof data.message === 'string'
          ? data.message
          : 'Supabase authentication failed.',
    )
  }
  return data
}

type PasswordCredentials = { email: string; password: string }
type SessionResponse = Omit<
  AuthSession,
  'expires_at' | 'recovery' | 'workspaceRole' | 'workspaceRoleHint'
> & {
  expires_at?: number
  expires_in?: number
}

function saveSession(data: SessionResponse, previous?: AuthSession) {
  const workspaceRole = savedWorkspaceRole(data.user)
  const session = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at ?? Math.floor(Date.now() / 1000) + Number(data.expires_in ?? 3600),
    user: data.user,
    recovery: previous?.recovery,
    workspaceRole,
    workspaceRoleHint: workspaceRole ? undefined : previous?.workspaceRoleHint,
  }
  emit(session)
  return session
}

async function postAuth(path: string, body: object) {
  const response = await fetch(authUrl(path), {
    method: 'POST',
    headers: { apikey: config.supabaseAnonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return decode(response)
}

async function updateUser(session: AuthSession, attributes: object) {
  const response = await fetch(authUrl('user'), {
    method: 'PUT',
    headers: {
      apikey: config.supabaseAnonKey,
      Authorization: 'Bearer ' + session.access_token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(attributes),
  })
  return (await decode(response)) as AuthUser
}

function callbackUrl() {
  return window.location.origin + '/auth/callback'
}

async function restoreSession(): Promise<AuthSession | null> {
  if (current && current.expires_at > Math.floor(Date.now() / 1000) + 60) return current
  const hash = new URLSearchParams(window.location.hash.slice(1))
  const access = hash.get('access_token')
  if (access) {
    const expiresIn = Number(hash.get('expires_in') || 3600)
    const response = await fetch(authUrl('user'), {
      headers: { apikey: config.supabaseAnonKey, Authorization: 'Bearer ' + access },
    })
    const user = (await decode(response)) as AuthUser
    const session = {
      access_token: access,
      refresh_token: hash.get('refresh_token') || '',
      expires_at: Math.floor(Date.now() / 1000) + expiresIn,
      user,
      recovery: hash.get('type') === 'recovery',
      workspaceRole: savedWorkspaceRole(user),
    }
    emit(session)
    window.history.replaceState(
      {},
      document.title,
      window.location.pathname + window.location.search,
    )
    return session
  }
  if (typeof localStorage === 'undefined') return null
  const stored = localStorage.getItem(storageKey)
  if (!stored) return null
  let session: AuthSession
  try {
    const cached = JSON.parse(stored) as AuthSession
    const workspaceRole = savedWorkspaceRole(cached.user)
    const previousRole = cached.workspaceRole ?? cached.workspaceRoleHint
    session = {
      ...cached,
      workspaceRole,
      workspaceRoleHint: !workspaceRole && isWorkspaceRole(previousRole) ? previousRole : undefined,
    }
  } catch {
    emit(null)
    return null
  }
  if (session.expires_at > Math.floor(Date.now() / 1000) + 60) {
    emit(session)
    return session
  }
  if (!session.refresh_token) {
    emit(null)
    return null
  }
  try {
    const refreshed = await postAuth('token?grant_type=refresh_token', {
      refresh_token: session.refresh_token,
    })
    return saveSession(refreshed, session)
  } catch (error) {
    if (error instanceof AuthResponseError && [400, 401, 403].includes(error.status)) {
      if (localStorage.getItem(storageKey) === stored) emit(null)
      return current
    }
    throw error
  }
}

export const auth = {
  restore() {
    restoration ??= restoreSession().finally(() => {
      restoration = undefined
    })
    return restoration
  },
  get lastEmail() {
    return typeof localStorage === 'undefined' ? '' : (localStorage.getItem(emailKey) ?? '')
  },
  async saveProfile({
    displayName,
    workspaceRole,
  }: {
    displayName?: string
    workspaceRole: WorkspaceRole
  }) {
    const session = await this.restore()
    if (!session || session.recovery) throw new Error('Log in before saving your profile.')
    const name = displayName?.trim()
    if (displayName !== undefined && (!name || name.length > 80))
      throw new Error('Enter a display name between 1 and 80 characters.')
    if (!isWorkspaceRole(workspaceRole)) throw new Error('Choose a workspace type.')
    // User metadata stores preferences. It is never used to authorize server actions.
    const user = await updateUser(session, {
      data: { workspace_role: workspaceRole, ...(name ? { display_name: name } : {}) },
    })
    if (
      savedWorkspaceRole(user) !== workspaceRole ||
      (name && user.user_metadata?.display_name !== name)
    )
      throw new Error('The server did not confirm the profile change. Try again.')
    if (current !== session) throw new Error('Your sign-in changed while saving. Try again.')
    emit({ ...session, user, workspaceRole, workspaceRoleHint: undefined })
  },
  async signUp({ email, password, username }: PasswordCredentials & { username: string }) {
    const data = await postAuth('signup?redirect_to=' + encodeURIComponent(callbackUrl()), {
      email,
      password,
      data: { username, full_name: username },
    })
    const id = data.user?.id ?? data.id
    if (id && typeof localStorage !== 'undefined') localStorage.setItem(guideKey(id), 'pending')
    if (data.access_token) return saveSession(data)
    if (typeof localStorage !== 'undefined') localStorage.setItem(emailKey, email)
    return null
  },
  async signIn(credentials: PasswordCredentials) {
    const data = await postAuth('token?grant_type=password', credentials)
    return saveSession(data)
  },
  async verifyEmail(email: string, token: string) {
    const data = await postAuth('verify', { email, token, type: 'email' })
    return saveSession(data)
  },
  async resendSignupCode(email: string) {
    await postAuth('resend', { email, type: 'signup' })
  },
  async requestPasswordReset(email: string) {
    await postAuth('recover?redirect_to=' + encodeURIComponent(callbackUrl()), { email })
  },
  async resetPassword(password: string) {
    const session = await this.restore()
    if (!session?.recovery) throw new Error('Open a password reset link to continue.')
    const user = await updateUser(session, { password })
    emit({ ...session, user, recovery: false })
  },
  async updateUsername(username: string) {
    const session = await this.restore()
    if (!session || session.recovery) throw new Error('Log in before editing your username.')
    const field = workspaceUsernameKey[session.workspaceRole ?? 'developer']
    const user = await updateUser(session, { data: { [field]: username } })
    if (current === session) emit({ ...session, user })
  },
  async changePassword(currentPassword: string, password: string) {
    const session = await this.restore()
    if (!session?.user.email || session.recovery) {
      throw new Error('Log in with an email account before changing your password.')
    }
    const proof = await postAuth('token?grant_type=password', {
      email: session.user.email,
      password: currentPassword,
    })
    if (proof.user?.id !== session.user.id || current !== session) {
      throw new Error('Log in again before changing your password.')
    }
    const user = await updateUser(session, { current_password: currentPassword, password })
    if (current === session) emit({ ...session, user })
  },
  async signInWithGitHub() {
    window.location.assign(
      authUrl(
        'authorize?provider=github&redirect_to=' +
          encodeURIComponent(callbackUrl()) +
          '&apikey=' +
          encodeURIComponent(config.supabaseAnonKey),
      ),
    )
  },
  async signOut() {
    const session = current ?? (await this.restore())
    if (session) {
      const response = await fetch(authUrl('logout'), {
        method: 'POST',
        headers: {
          apikey: config.supabaseAnonKey,
          Authorization: 'Bearer ' + session.access_token,
        },
      })
      if (!response.ok) await decode(response)
    }
    emit(null)
  },
  subscribe(listener: (session: AuthSession | null) => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
  get current() {
    return current
  },
}
