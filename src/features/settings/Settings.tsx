import { useState, type FormEvent } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { LogOut, Save } from 'lucide-react'
import { useNavigate, useOutletContext } from 'react-router'
import { Card, CardHead, Field, PageHeader } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { useWorkspace } from '@/stores/workspace'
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

const schema = z.object({
  name: z.string().trim().min(2, 'Enter a display name.').max(50),
  goal: z.number().int().min(1, 'Set a goal of at least one post.').max(100),
  reminder: z.string().trim().max(180),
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
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: workspace })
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
        description="Manage your account, workspace preferences, and publishing defaults."
      />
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
          <CardHead
            title="Workspace type"
            description={`Current workspace: ${workspaceTypes[workspaceRole]}.`}
          />
          <form className="form-stack" onSubmit={saveWorkspaceType}>
            <Field label="Workspace type">
              <select name="workspaceType" defaultValue={workspaceRole} disabled={!!accountAction}>
                <option value="developer">{workspaceTypes.developer}</option>
                <option value="business">{workspaceTypes.business}</option>
              </select>
            </Field>
            {workspaceError && <p className="auth-error" role="alert">{workspaceError}</p>}
            <div>
              <Button type="submit" variant="outline" disabled={!!accountAction}>
                {accountAction === 'workspace' ? 'Saving...' : 'Save workspace type'}
              </Button>
            </div>
          </form>
        </Card>
      )}
      {(consistency || !user) && (
        <Card className="settings-card">
          <CardHead
            title="Workspace preferences"
            description="Settings are saved in this browser."
          />
          <form
            className="form-stack"
            onSubmit={handleSubmit((values) => {
              workspace.update(values)
              notify('Settings saved.')
            })}
          >
            {!user && (
              <Field label="Display name">
                <input {...register('name')} aria-invalid={!!errors.name} />
              </Field>
            )}
            {consistency && (
              <>
                <CardHead title="Publishing preferences" />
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
            {Object.values(errors).map((error, index) => (
              <small className="text-danger" role="alert" key={index}>
                {error.message}
              </small>
            ))}
            <div>
              <Button type="submit">
                <Save size={16} /> Save preferences
              </Button>
            </div>
          </form>
        </Card>
      )}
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
