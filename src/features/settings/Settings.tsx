import { useState, type FormEvent } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  BriefcaseBusiness,
  Check,
  Code2,
  Linkedin,
  LogOut,
  MessageCircle,
  Moon,
  Newspaper,
  Save,
  Sparkles,
  Sun,
} from 'lucide-react'
import { useNavigate, useOutletContext } from 'react-router'
import { Card, CardHead, Field, PageHeader, PlatformIcon } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { contentDefaultsSchema, useWorkspace } from '@/stores/workspace'
import { useDeveloper } from '@/stores/developer'
import { notify } from '@/stores/notifications'
import { useAuth } from '@/app/AuthContext'
import {
  accountUsername,
  auth,
  githubProfileName,
  isWorkspaceRole,
  workspaceTypes,
} from '@/services/auth'
import ChangePassword from './ChangePassword'
import { businessChannels } from '@/constants/businessChannels'
import { platformInfo } from '@/constants/platforms'
import { platforms, type Platform } from '@/types/content'

const schema = z.object({
  theme: z.enum(['light', 'dark']),
  name: z.string().trim().min(2, 'Enter a display name.').max(50),
  goal: z.number().int().min(1, 'Set a goal of at least one post.').max(100),
  linkedinLimit: z.number().int().min(300, 'Use a limit between 300 and 3,000 characters.').max(3000),
  reminder: z.string().trim().max(180),
  preferredPlatforms: z.array(z.string()).min(1, 'Choose at least one preferred platform.'),
  descriptionStyle: z.enum(['normal', 'human']),
  contentDefaults: contentDefaultsSchema,
})
export default function Settings() {
  const workspace = useWorkspace()
  const { session } = useAuth()
  const navigate = useNavigate()
  const { openSignOut } = useOutletContext<{ openSignOut: () => void }>()
  const user = session?.user
  const workspaceRole = session?.workspaceRole
  const githubName = githubProfileName(user)
  const email = user?.email
  const emailVerified = Boolean(user?.email_confirmed_at)
  const emailSignIn = !githubName || user?.identities?.some(({ provider }) => provider === 'email')
  const [accountAction, setAccountAction] = useState<'verify' | 'reset' | 'username' | 'workspace'>()
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [accountMessage, setAccountMessage] = useState<{ text: string; error?: boolean }>()
  const [workspaceError, setWorkspaceError] = useState('')
  const consistency = useDeveloper((state) => state.flags.consistency)
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: workspace })
  const defaultErrors = [
    errors.name?.message,
    errors.goal?.message,
    errors.linkedinLimit?.message,
    errors.reminder?.message,
    errors.preferredPlatforms?.message,
    errors.contentDefaults?.tone?.message,
    errors.contentDefaults?.audience?.message,
    errors.contentDefaults?.length?.message,
    errors.contentDefaults?.language?.message,
    errors.contentDefaults?.style?.message,
    errors.contentDefaults?.purpose?.message,
  ].filter((message): message is string => Boolean(message))
  const preferredPlatforms = watch('preferredPlatforms') ?? []
  const theme = watch('theme')
  const contentDefaults = watch('contentDefaults')
  const workspacePlatforms: readonly string[] = workspaceRole === 'business'
    ? businessChannels.map(({ id }) => id)
    : platforms
  const platformChoices = [
    ...platforms.map((id) => ({
        id,
        name: platformInfo[id].label,
        icon: id === 'linkedin' ? Linkedin : id === 'reddit' ? MessageCircle : Newspaper,
        business: false,
      })),
    ...businessChannels.map(({ id, name, icon }) => ({ id, name, icon, business: true })),
  ]
  async function sendAccountEmail(action: 'verify' | 'reset') {
    if (!email) return
    setAccountAction(action)
    setAccountMessage(undefined)
    try {
      if (action === 'verify') {
        await auth.resendSignupCode(email)
        setAccountMessage({ text: 'Check your inbox for a new verification code.' })
      } else {
        await auth.requestPasswordReset(email)
        setAccountMessage({ text: 'Check your inbox for a password reset link.' })
      }
    } catch (cause) {
      setAccountMessage({
        text: cause instanceof Error ? cause.message : 'Could not send the email. Try again.',
        error: true,
      })
    } finally {
      setAccountAction(undefined)
    }
  }

  async function saveUsername(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const username = String(new FormData(event.currentTarget).get('username')).trim()
    if (!username || username.length > 80) {
      setAccountMessage({ text: 'Enter a username between 1 and 80 characters.', error: true })
      return
    }
    setAccountAction('username')
    setAccountMessage(undefined)
    try {
      await auth.updateUsername(username)
      setAccountMessage({ text: 'Username updated.' })
    } catch (cause) {
      setAccountMessage({
        text: cause instanceof Error ? cause.message : 'Could not update your username.',
        error: true,
      })
    } finally {
      setAccountAction(undefined)
    }
  }

  async function saveWorkspaceType(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const role = new FormData(event.currentTarget).get('workspaceType')
    if (!isWorkspaceRole(role) || role === workspaceRole || accountAction) return
    setWorkspaceError('')
    setAccountAction('workspace')
    try {
      await auth.saveProfile({ workspaceRole: role })
      notify('Workspace type updated.')
      void navigate('/')
    } catch (cause) {
      setWorkspaceError(
        cause instanceof Error ? cause.message : 'Could not switch workspaces. Try again.',
      )
    } finally {
      setAccountAction(undefined)
    }
  }

  return (
    <div className="flow">
      <PageHeader
        title="Settings"
        description="Shape a workspace that sounds like you and fits the way you create."
      />
      <section className="settings-welcome" aria-labelledby="settings-welcome-title">
        <span className="settings-welcome-icon" aria-hidden="true"><Sparkles size={23} /></span>
        <div>
          <p className="settings-eyebrow">Your creative control center</p>
          <h2 id="settings-welcome-title">Make every draft feel more like yours.</h2>
          <p>Choose a workspace, set your go-to channels, and tune the voice for new ideas.</p>
        </div>
      </section>
      {user && (
        <Card className="settings-card">
          <CardHead title="Account & security" />
          <div className="form-stack">
            <form className="form-stack" onSubmit={saveUsername}>
              <Field label="Username" hint="Shown in this workspace.">
                <input
                  key={user.id + ':' + accountUsername(user, session?.workspaceRole)}
                  name="username"
                  defaultValue={accountUsername(user, session?.workspaceRole)}
                  maxLength={80}
                  required
                />
              </Field>
              <div>
                <Button type="submit" variant="outline" disabled={!!accountAction}>
                  {accountAction === 'username' ? 'Saving...' : 'Save username'}
                </Button>
              </div>
            </form>
            <Field label="Email address">
              <input value={email ?? 'Unavailable'} readOnly />
            </Field>
            <dl className="account-details">
              <div>
                <dt>Sign-in method</dt>
                <dd>
                  {githubName
                    ? emailSignIn
                      ? 'GitHub and email'
                      : 'GitHub'
                    : 'Email and password'}
                </dd>
              </div>
              <div>
                <dt>Email verification</dt>
                <dd>{email ? (emailVerified ? 'Verified' : 'Unverified') : 'Unavailable'}</dd>
              </div>
            </dl>
            <div className="actions">
              {emailSignIn ? (
                <Button
                  variant="outline"
                  disabled={!!accountAction}
                  onClick={() => setPasswordOpen(true)}
                >
                  Change password
                </Button>
              ) : (
                <Button variant="outline" asChild>
                  <a href="https://github.com/settings/security" target="_blank" rel="noreferrer">
                    Change password on GitHub
                  </a>
                </Button>
              )}
              {email && emailSignIn && !emailVerified && (
                <Button
                  variant="outline"
                  disabled={!!accountAction}
                  onClick={() => void sendAccountEmail('verify')}
                >
                  {accountAction === 'verify' ? 'Sending...' : 'Resend verification code'}
                </Button>
              )}
              {email && emailSignIn && (
                <Button
                  variant="outline"
                  disabled={!!accountAction}
                  onClick={() => void sendAccountEmail('reset')}
                >
                  {accountAction === 'reset' ? 'Sending...' : 'Send password reset link'}
                </Button>
              )}
            </div>
            {accountMessage && (
              <p
                className={accountMessage.error ? 'auth-error' : 'auth-notice'}
                role={accountMessage.error ? 'alert' : 'status'}
              >
                {accountMessage.text}
              </p>
            )}
          </div>
        </Card>
      )}
      {passwordOpen && <ChangePassword onClose={() => setPasswordOpen(false)} />}
      {workspaceRole && (
        <Card className="settings-card">
          <CardHead title="Choose your workspace" description={`Currently using ${workspaceTypes[workspaceRole]}. Your workspace changes which channels and tools are available.`} />
          <form className="form-stack" onSubmit={saveWorkspaceType}>
            <fieldset className="settings-mode-grid" disabled={!!accountAction}>
              <legend className="sr-only">Workspace mode</legend>
              {(['developer', 'business'] as const).map((role) => {
                const Icon = role === 'developer' ? Code2 : BriefcaseBusiness
                return (
                  <label className="settings-mode-card" key={role}>
                    <input type="radio" name="workspaceType" value={role} defaultChecked={role === workspaceRole} />
                    <span className="settings-mode-icon"><Icon size={21} /></span>
                    <span className="settings-mode-copy">
                      <strong>{workspaceTypes[role]}</strong>
                      <small>{role === 'developer' ? 'LinkedIn, Reddit, and long-form posts' : 'Facebook, Instagram, and YouTube content'}</small>
                    </span>
                    <Check className="settings-mode-check" size={17} aria-hidden="true" />
                  </label>
                )
              })}
            </fieldset>
            {workspaceError && <p className="auth-error" role="alert">{workspaceError}</p>}
            <div>
              <Button type="submit" variant="outline" disabled={!!accountAction}>
                {accountAction === 'workspace' ? 'Saving...' : 'Save workspace type'}
              </Button>
            </div>
          </form>
        </Card>
      )}
      <Card className="settings-control-card">
        <CardHead
          title="Content preferences"
          description="These saved defaults guide new drafts and description suggestions."
        />
        <form
          className="form-stack"
          onSubmit={handleSubmit((values) => {
            workspace.update(values)
            notify('Settings saved.')
          })}
        >
          <fieldset className="settings-preference-group">
            <legend>Workspace appearance</legend>
            <p className="muted">Choose the look you want across the whole workspace.</p>
            <div className="settings-theme-grid">
              {([
                ['light', 'Daylight', 'Bright, crisp surfaces', Sun],
                ['dark', 'Evening', 'Soft contrast for low light', Moon],
              ] as const).map(([value, title, detail, Icon]) => (
                <label className={'settings-theme-card' + (theme === value ? ' selected' : '')} key={value}>
                  <input type="radio" value={value} {...register('theme')} />
                  <span className={'settings-theme-preview theme-preview-' + value} aria-hidden="true">
                    <i /><i /><i />
                    <b><Icon size={17} /></b>
                  </span>
                  <span className="settings-theme-copy"><strong>{title}</strong><small>{detail}</small></span>
                  <Check size={16} aria-hidden="true" />
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="settings-preference-group">
            <legend>Preferred platforms</legend>
            <p className="muted">Choose your preferred platforms. Your workspace’s platforms are used by default; other channels stay optional unless selected.</p>
            <div className="settings-platform-grid">
              {platformChoices.map(({ id, name, icon: Icon, business: isBusinessPlatform }) => {
                const selected = preferredPlatforms.includes(id)
                const availableInWorkspace = workspacePlatforms.includes(id)
                return (
                  <label className={'settings-platform-tile' + (selected ? ' selected' : '')} key={id}>
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={(event) => {
                        const next = event.target.checked
                          ? [...preferredPlatforms, id]
                          : preferredPlatforms.filter((item) => item !== id)
                        setValue('preferredPlatforms', next, { shouldDirty: true, shouldValidate: true })
                      }}
                    />
                    {isBusinessPlatform ? <span className="settings-platform-mark"><Icon size={20} /></span> : <PlatformIcon platform={id as Platform} />}
                    <span><strong>{name}</strong><small>{availableInWorkspace ? (selected ? 'Preferred for this workspace' : 'Workspace platform') : (selected ? 'Optional preference selected' : 'Optional channel')}</small></span>
                    <Check size={16} aria-hidden="true" />
                  </label>
                )
              })}
            </div>
            {preferredPlatforms.length === 0 && <small className="text-danger" role="alert">Choose at least one preferred platform.</small>}
          </fieldset>

          <fieldset className="settings-preference-group">
            <legend>Description voice</legend>
            <p className="muted">Choose the starting point for generated and refined descriptions.</p>
            <div className="settings-style-grid">
              {([
                ['normal', 'Clear & polished', 'A direct, natural description that keeps the meaning up front.', 'A practical lesson from this project: small improvements add up.'],
                ['human', 'Warm & personal', 'A more relaxed, personable voice with a little extra warmth.', 'I learned a lot from this project, especially how small improvements add up.'],
              ] as const).map(([value, title, preview, example]) => (
                <label className="settings-style-card" key={value}>
                  <input type="radio" value={value} {...register('descriptionStyle')} />
                  <span className="settings-style-icon"><Sparkles size={17} /></span>
                  <strong>{title}</strong>
                  <small>{preview}</small>
                  <em aria-label={`${title} example`}>{example}</em>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="settings-preference-group">
            <legend>Writing defaults</legend>
            <p className="muted">These choices prefill the generation controls for each new draft.</p>
            <div className="settings-defaults-grid">
              <Field label="Tone">
                <select {...register('contentDefaults.tone')}>
                  <option>Professional</option><option>Conversational</option><option>Educational</option>
                </select>
              </Field>
              <Field label="Length">
                <select {...register('contentDefaults.length')}>
                  <option>Short</option><option>Medium</option><option>Long</option>
                </select>
              </Field>
              <Field label="Language">
                <select {...register('contentDefaults.language')}>
                  <option>English</option><option>Spanish</option><option>French</option>
                </select>
              </Field>
              <Field label="Structure">
                <select {...register('contentDefaults.style')}>
                  <option>Storytelling</option><option>Concise</option><option>Structured</option>
                </select>
              </Field>
              <Field label="Post goal">
                <select {...register('contentDefaults.purpose')}>
                  <option>Share a lesson</option><option>Start a discussion</option><option>Explain a topic</option>
                </select>
              </Field>
              <Field label="Audience" hint="Optional; used as a starting point in new drafts.">
                <input maxLength={120} {...register('contentDefaults.audience')} placeholder="e.g. Small business owners" />
              </Field>
              {workspaceRole !== 'business' && <Field label="LinkedIn character limit" hint="Used by the post readiness check.">
                <input type="number" min={300} max={3000} {...register('linkedinLimit', { valueAsNumber: true })} />
              </Field>}
            </div>
            {contentDefaults && <div className="settings-live-example" aria-live="polite">
              <span className="settings-live-icon" aria-hidden="true"><Sparkles size={17} /></span>
              <div><strong>Live example</strong><p>{contentDefaults.tone} / {contentDefaults.length.toLowerCase()} / {contentDefaults.language} / {contentDefaults.purpose.toLowerCase()}{contentDefaults.audience.trim() ? ` for ${contentDefaults.audience.trim()}` : ''}</p></div>
            </div>}
          </fieldset>

          {(consistency || !user) && (
            <div className="settings-secondary-preferences">
            {!user && (
              <Field label="Display name">
                <input {...register('name')} aria-invalid={!!errors.name} />
              </Field>
            )}
            {consistency && (
              <>
                <h3>Publishing rhythm</h3>
                <Field label="Weekly publishing goal">
                  <input
                    type="number"
                    {...register('goal', { valueAsNumber: true })}
                    aria-invalid={!!errors.goal}
                  />
                </Field>
                <Field
                  label="Content reminder"
                  hint="Shown with your publishing goal on the dashboard."
                >
                  <input {...register('reminder')} placeholder="e.g. Revisit drafts every Friday" />
                </Field>
              </>
            )}
            </div>
          )}
            {defaultErrors.map((message, index) => (
              <small className="text-danger" role="alert" key={index}>
                {message}
              </small>
            ))}
            <div>
              <Button type="submit">
                <Save size={16} /> Save preferences
              </Button>
            </div>
        </form>
      </Card>
      <Card className="settings-card">
        <CardHead title="Keyboard shortcuts" />
        <div className="data-row">
          <span className="row-main">Search workspace</span>
          <kbd>Ctrl / Cmd + K</kbd>
        </div>
        <div className="data-row">
          <span className="row-main">Create a post</span>
          <kbd>Alt / Option + Shift + N</kbd>
        </div>
      </Card>
      <Card className="settings-card">
        <CardHead
          title="Sign out"
          description={session ? undefined : 'This workspace has no signed-in account.'}
        />
        <Button type="button" variant="outline" disabled={!session} onClick={openSignOut}>
          <LogOut size={16} /> Sign out
        </Button>
      </Card>
    </div>
  )
}
